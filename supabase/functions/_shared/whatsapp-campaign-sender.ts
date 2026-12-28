// Lógica de envio de um lote de uma campanha de WhatsApp em massa —
// compartilhada entre o envio manual (whatsapp-bulk-send, chamado pelo
// frontend) e o disparo automático (whatsapp-campaign-dispatcher, via cron).
//
// Regra de segurança: uma falha isolada num destinatário (número inválido,
// timeout, etc.) NUNCA para a campanha — só marca aquele destinatário como
// "failed" e segue pro próximo. Só paramos o lote inteiro quando a resposta
// indica um problema sistêmico (instância desconectada/bloqueada/rate
// limited — HTTP 401, 403 ou 429), que é sinal real de risco de bloqueio,
// não um erro de contato.

// Erros do Postgres/PostgREST (ex.: { message, details, hint, code } vindo
// de supabase.rpc()/.from()) não são instâncias de Error — String(error)
// neles produz literalmente "[object Object]" em vez da mensagem real.
// Isso extrai uma string legível de qualquer formato de erro.
export function toErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object") {
    const e = error as Record<string, unknown>;
    if (typeof e.message === "string" && e.message) return e.message;
    try {
      return JSON.stringify(error);
    } catch {
      return String(error);
    }
  }
  return String(error);
}

export interface SendableCampaign {
  id: string;
  mensagem: string;
  image_url?: string | null;
  delay_seconds: number;
  delay_seconds_max?: number | null;
  next_send_after?: string | null;
}

export interface SendBatchOptions {
  // Orçamento de tempo (ms) pra esse lote — o loop para de pegar novos
  // destinatários quando o tempo estimado (delay médio * já processados)
  // se aproxima desse limite.
  maxDurationMs: number;
  // Teto adicional de quantos destinatários processar nesse lote (ex.: o
  // que falta pra bater o limite diário da campanha). undefined = sem teto.
  maxToSend?: number;
}

export interface SendBatchResult {
  sentCount: number;
  failedCount: number;
  processedCount: number;
  // true quando ainda há destinatários "pending" além dos processados
  // nesse lote (heurística: o lote bateu no tamanho máximo buscado).
  hasMore: boolean;
  // Setado quando o lote foi interrompido por um sinal sistêmico de
  // bloqueio/desconexão — o chamador deve pausar a campanha e avisar.
  blockedReason?: string;
}

const BLOCK_SIGNAL_STATUSES = new Set([401, 403, 429]);
const TZ = "America/Sao_Paulo";

// Data (YYYY-MM-DD) de "hoje" no fuso de São Paulo — usada pra saber se o
// contador diário da campanha precisa ser zerado.
export function todayDateBR(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

// Horário atual (HH:mm) em São Paulo — usado pra checar a janela de envio.
export function nowTimeBR(): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(new Date());
}

export function isWithinSendWindow(
  windowStart: string | null | undefined,
  windowEnd: string | null | undefined,
): boolean {
  if (!windowStart || !windowEnd) return true; // sem janela definida = sempre permitido
  const now = nowTimeBR();
  // time do Postgres vem como "HH:mm:ss" — compara só HH:mm
  const start = windowStart.slice(0, 5);
  const end = windowEnd.slice(0, 5);
  if (start <= end) return now >= start && now <= end;
  // janela que cruza a meia-noite (ex.: 22:00–06:00)
  return now >= start || now <= end;
}

// Calcula quanto ainda pode enviar hoje, considerando o reset diário. Quando
// o dia mudou desde a última contagem, retorna needsReset=true — o chamador
// deve zerar daily_sent_count/daily_count_date no banco antes de enviar.
export function computeDailyState(campaign: {
  daily_limit?: number | null;
  daily_sent_count?: number | null;
  daily_count_date?: string | null;
}): { remaining: number | undefined; needsReset: boolean; today: string } {
  const today = todayDateBR();
  const needsReset = campaign.daily_count_date !== today;
  if (campaign.daily_limit == null) return { remaining: undefined, needsReset, today };
  const sentToday = needsReset ? 0 : (campaign.daily_sent_count || 0);
  return { remaining: Math.max(0, campaign.daily_limit - sentToday), needsReset, today };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function randomDelayMs(minSeconds: number, maxSeconds?: number | null): number {
  const min = Math.max(0.5, minSeconds);
  const max = maxSeconds && maxSeconds > min ? maxSeconds : min;
  const seconds = min + Math.random() * (max - min);
  return Math.round(seconds * 1000);
}

// Mesmo padrão de normalização usado no resto do CRM (chat, cards de lead,
// follow-up scheduler): número BR sem código do país (11 dígidos, DDD +
// 9 dígitos) precisa do prefixo 55 — sem isso a Evolution API rejeita o
// número como inválido.
function normalizePhone(phone: string): string {
  const digits = (phone || "").replace(/\D/g, "");
  if (!digits) return digits;
  if (!digits.startsWith("55") && digits.length <= 11) return `55${digits}`;
  return digits;
}

function renderCampaignMessage(template: string, recipient: {
  lead_name?: string | null;
  name?: string | null;
  city?: string | null;
  uf?: string | null;
  phone?: string | null;
}): string {
  const fullName = (recipient.lead_name || recipient.name || "").trim();
  const firstName = fullName.split(" ")[0] || "";
  const city = (recipient.city || "").trim();
  const uf = (recipient.uf || "").trim();
  const phone = (recipient.phone || "").trim();

  let msg = template;
  msg = msg.replace(/{{\s*nome\s*}}/gi, fullName);
  msg = msg.replace(/{{\s*primeiro_nome\s*}}/gi, firstName);
  msg = msg.replace(/{{\s*cidade\s*}}/gi, city);
  msg = msg.replace(/{{\s*uf\s*}}/gi, uf);
  msg = msg.replace(/{{\s*telefone\s*}}/gi, phone);

  return msg;
}

export async function sendCampaignBatch(
  // deno-lint-ignore no-explicit-any
  supabase: any,
  campaign: SendableCampaign,
  evolutionApiUrl: string,
  evolutionApiKey: string,
  normalizedInstance: string,
  opts: SendBatchOptions,
): Promise<SendBatchResult> {
  // Respeita o intervalo configurado sem depender de um sleep bloqueado
  // dentro da function — um delay longo (ex.: 240-300s, comum em listas
  // grandes pra reduzir risco de bloqueio) facilmente estoura o tempo
  // máximo de execução da edge function, que é encerrada à força pela
  // plataforma no meio do sleep sem nunca terminar o lote nem persistir o
  // progresso. Em vez disso, guardamos o próximo horário permitido de
  // envio (next_send_after) — cada chamada só manda mensagem se já chegou
  // a hora; quem garante a próxima tentativa é o espaçamento natural entre
  // chamadas (o loop do frontend a cada ~2s, ou o cron a cada 5min).
  if (campaign.next_send_after && new Date(campaign.next_send_after).getTime() > Date.now()) {
    return { sentCount: 0, failedCount: 0, processedCount: 0, hasMore: true };
  }

  // Busca um lote generoso — quem garante que não estouramos o orçamento de
  // tempo é a checagem de deadline dentro do loop (abaixo), não o tamanho do
  // fetch.
  let fetchLimit = 50;
  if (opts.maxToSend != null) fetchLimit = Math.min(fetchLimit, Math.max(0, opts.maxToSend));

  if (fetchLimit <= 0) {
    return { sentCount: 0, failedCount: 0, processedCount: 0, hasMore: true };
  }

  const { data: recipients, error: recError } = await supabase
    .from("whatsapp_campaign_recipients")
    .select("*")
    .eq("campaign_id", campaign.id)
    .eq("status", "pending")
    .limit(fetchLimit);

  if (recError) throw recError;

  if (!recipients || recipients.length === 0) {
    return { sentCount: 0, failedCount: 0, processedCount: 0, hasMore: false };
  }

  const deadlineAt = Date.now() + opts.maxDurationMs;
  let sentCount = 0;
  let failedCount = 0;
  let processedCount = 0;
  let blockedReason: string | undefined;
  let stoppedEarly = false;

  for (const rec of recipients) {
    if (Date.now() >= deadlineAt) {
      stoppedEarly = true;
      break;
    }

    try {
      const phone = normalizePhone(rec.phone);
      if (!phone) {
        await supabase
          .from("whatsapp_campaign_recipients")
          .update({ status: "failed", error_message: "Telefone vazio ou inválido", sent_at: new Date().toISOString() })
          .eq("id", rec.id);
        failedCount++;
        processedCount++;
        continue;
      }

      const personalizedMessage = renderCampaignMessage(campaign.mensagem, {
        lead_name: rec.lead_name,
        name: rec.name,
        city: rec.city,
        uf: rec.uf,
        phone,
      });

      const hasImage = !!campaign.image_url;
      const sendUrl = hasImage
        ? `${evolutionApiUrl}/message/sendMedia/${normalizedInstance}`
        : `${evolutionApiUrl}/message/sendText/${normalizedInstance}`;

      const body = hasImage
        ? { number: phone, media: campaign.image_url, caption: personalizedMessage, mediatype: "image" }
        : { number: phone, text: personalizedMessage };

      const resp = await fetch(sendUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: evolutionApiKey },
        body: JSON.stringify(body),
      });

      const responseText = await resp.text();

      if (!resp.ok) {
        if (BLOCK_SIGNAL_STATUSES.has(resp.status)) {
          // Sinal sistêmico — não é culpa desse destinatário. Deixa como
          // "pending" (será retentado depois) e para o lote imediatamente.
          console.error(
            `🛑 Sinal de bloqueio/desconexão (HTTP ${resp.status}) — pausando campanha ${campaign.id}`,
          );
          blockedReason = `HTTP ${resp.status}: ${responseText.slice(0, 300)}`;
          break;
        }

        console.error("❌ Erro ao enviar para", rec.phone, "- Status:", resp.status, "- Body:", responseText.slice(0, 200));
        await supabase
          .from("whatsapp_campaign_recipients")
          .update({
            status: "failed",
            error_message: `HTTP ${resp.status}: ${responseText.slice(0, 400)}`,
            sent_at: new Date().toISOString(),
          })
          .eq("id", rec.id);
        failedCount++;
      } else {
        await supabase
          .from("whatsapp_campaign_recipients")
          .update({ status: "sent", sent_at: new Date().toISOString() })
          .eq("id", rec.id);
        sentCount++;
      }
    } catch (e) {
      console.error("❌ Exception ao enviar para", rec.phone, ":", e);
      await supabase
        .from("whatsapp_campaign_recipients")
        .update({
          status: "failed",
          error_message: `Exception: ${String(e).slice(0, 400)}`,
          sent_at: new Date().toISOString(),
        })
        .eq("id", rec.id);
      failedCount++;
    }

    processedCount++;
    if (blockedReason) break;

    // Agenda o próximo horário permitido de envio dessa campanha e
    // persiste — cobre tanto continuar dentro deste mesmo lote (delay
    // curto, cabe no orçamento) quanto uma chamada futura assumir o
    // espaçamento (delay longo, não cabe).
    const delayMs = randomDelayMs(campaign.delay_seconds, campaign.delay_seconds_max);
    const nextSendAfter = new Date(Date.now() + delayMs).toISOString();
    await supabase
      .from("whatsapp_campaigns")
      .update({ next_send_after: nextSendAfter })
      .eq("id", campaign.id);

    const isLast = rec === recipients[recipients.length - 1];
    if (isLast) break;

    // Só continua dormindo dentro desta mesma chamada se o intervalo cabe
    // com folga no orçamento de tempo restante — senão devolve e deixa a
    // próxima chamada (que vai respeitar next_send_after) continuar.
    if (Date.now() + delayMs < deadlineAt) {
      await sleep(delayMs);
    } else {
      stoppedEarly = true;
      break;
    }
  }

  const hasMore = blockedReason || stoppedEarly
    ? true
    : processedCount < recipients.length || recipients.length === fetchLimit;

  return { sentCount, failedCount, processedCount, hasMore, blockedReason };
}
