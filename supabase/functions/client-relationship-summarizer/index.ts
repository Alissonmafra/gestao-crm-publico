import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callOpenAI } from "../_shared/ai-followup-agent.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TZ = "America/Sao_Paulo";

// Data (YYYY-MM-DD) de "ontem" no fuso de São Paulo — o job roda de manhã,
// então resume o dia anterior completo.
function yesterdayDateBR(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(now); // YYYY-MM-DD
  const d = new Date(parts + "T12:00:00"); // meio-dia evita problema de DST na subtração
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

// Limites UTC do dia (00:00–23:59:59.999) em São Paulo, pra filtrar created_at.
function dayBoundsUTC(dateStr: string): { start: string; end: string } {
  // São Paulo é UTC-3 o ano todo (sem horário de verão desde 2019).
  const start = new Date(`${dateStr}T00:00:00-03:00`);
  const end = new Date(`${dateStr}T23:59:59.999-03:00`);
  return { start: start.toISOString(), end: end.toISOString() };
}

interface TranscriptItem {
  created_at: string;
  source: "Grupo" | "Particular" | "Direto";
  sender: string;
  message: string;
  direction: "in" | "out";
}

function buildTranscript(items: TranscriptItem[]): string {
  return items
    .map((i) => {
      const time = new Intl.DateTimeFormat("pt-BR", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(
        new Date(i.created_at),
      );
      return `[${time}] (${i.source}) ${i.sender}: ${i.message}`;
    })
    .join("\n");
}

// Maior intervalo (em horas) entre uma mensagem da agência e a resposta
// seguinte do cliente — usa o fim do período analisado como referência
// quando a agência mandou mensagem e o cliente ainda não respondeu nada.
function computeMaxResponseGapHours(items: TranscriptItem[], periodEndISO: string): number | null {
  const periodEnd = new Date(periodEndISO).getTime();
  let maxGapMs = 0;
  let found = false;

  for (let i = 0; i < items.length; i++) {
    if (items[i].direction !== "out") continue;
    const outTime = new Date(items[i].created_at).getTime();

    let nextIn: TranscriptItem | null = null;
    for (let j = i + 1; j < items.length; j++) {
      if (items[j].direction === "in") {
        nextIn = items[j];
        break;
      }
    }
    const refTime = nextIn ? new Date(nextIn.created_at).getTime() : periodEnd;
    const gapMs = refTime - outTime;
    if (gapMs > maxGapMs) {
      maxGapMs = gapMs;
      found = true;
    }
  }

  return found ? Math.round((maxGapMs / (1000 * 60 * 60)) * 10) / 10 : null;
}

const SYSTEM_PROMPT = `Você é um analista de Customer Success (CS) de uma agência de marketing, lendo as conversas do dia entre a agência e um cliente (via grupo de WhatsApp, contato particular e/ou conversa de lead) para montar um histórico de relacionamento interno.
Responda SOMENTE em JSON no formato: { "summary": "resumo do dia em 2-4 frases", "sentiment": "positivo"|"neutro"|"atencao"|"negativo", "highlights": ["ponto-chave 1", "ponto-chave 2"], "engagement": "responsivo"|"moderado"|"lento"|"sem_resposta" }.
"sentiment" reflete o clima geral da conversa do ponto de vista do cliente (satisfação, reclamações, tom). Use "atencao" quando houver sinais de insatisfação sem ser uma reclamação explícita, e "negativo" quando houver reclamação clara ou risco de cancelamento.
"engagement" reflete o quanto o cliente participa e responde: "responsivo" (responde rápido e participa ativamente), "moderado" (responde, mas com atraso ocasional), "lento" (demora bastante pra responder, ou a agência precisou insistir/cobrar resposta mais de uma vez), "sem_resposta" (a agência mandou mensagem e o cliente não respondeu nada no período). Preste atenção a mensagens da agência que ficam sem resposta ou que repetem uma cobrança/lembrete anterior — isso é sinal de "lento" ou "sem_resposta".
"highlights" deve listar pedidos, decisões, pendências ou reclamações específicas mencionadas — não repita frases genéricas. Se não houver nada relevante além de trocas operacionais triviais, diga isso no summary e deixe highlights vazio.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    let targetDate = yesterdayDateBR();
    try {
      const body = await req.json();
      if (body?.date) targetDate = body.date;
    } catch {
      // corpo vazio é normal (chamada do cron) — usa o padrão de ontem
    }

    const { start, end } = dayBoundsUTC(targetDate);

    const { data: settingsRows, error: settingsErr } = await supabase
      .from("client_relationship_settings")
      .select("account_id, whatsapp_group_jid, direct_contact_phones");
    if (settingsErr) throw settingsErr;

    // Só processa contas com pelo menos uma fonte configurada (grupo ou
    // contato direto) — evita rodar a IA à toa pra contas sem nada vinculado.
    const accountIds = (settingsRows || [])
      .filter(
        (r: any) => r.whatsapp_group_jid || (Array.isArray(r.direct_contact_phones) && r.direct_contact_phones.length > 0),
      )
      .map((r: any) => r.account_id as string);

    let processed = 0;
    let skipped = 0;
    const errors: { account_id: string; error: string }[] = [];

    for (const accountId of accountIds) {
      try {
        const [{ data: relMsgs, error: relErr }, { data: leadMsgs, error: leadErr }] = await Promise.all([
          supabase
            .from("client_relationship_messages")
            .select("sender_name, sender_phone, message, direction, source, created_at")
            .eq("account_id", accountId)
            .gte("created_at", start)
            .lte("created_at", end)
            .order("created_at", { ascending: true }),
          supabase
            .from("lead_interactions")
            .select("push_name, message, direction, created_at")
            .eq("account_id", accountId)
            .gte("created_at", start)
            .lte("created_at", end)
            .order("created_at", { ascending: true }),
        ]);
        if (relErr) throw relErr;
        if (leadErr) throw leadErr;

        const items: TranscriptItem[] = [
          ...(relMsgs || [])
            .filter((m: any) => m.message)
            .map((m: any) => ({
              created_at: m.created_at as string,
              source: (m.source === "direct" ? "Particular" : "Grupo") as const,
              sender: m.direction === "out" ? "Agência" : (m.sender_name || m.sender_phone || "Contato"),
              message: m.message as string,
              direction: (m.direction === "out" ? "out" : "in") as const,
            })),
          ...(leadMsgs || [])
            .filter((m: any) => m.message)
            .map((m: any) => ({
              created_at: m.created_at as string,
              source: "Direto" as const,
              sender: m.direction === "out" ? "Agência" : (m.push_name || "Contato"),
              message: m.message as string,
              direction: (m.direction === "out" ? "out" : "in") as const,
            })),
        ].sort((a, b) => a.created_at.localeCompare(b.created_at));

        if (items.length === 0) {
          skipped++;
          continue;
        }

        const transcript = buildTranscript(items);
        const maxResponseGapHours = computeMaxResponseGapHours(items, end);

        const raw = await callOpenAI("gpt-4o-mini", [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: `Data: ${targetDate}\n\nConversa do dia (mais antiga primeiro):\n${transcript}` },
        ]);

        const parsed = JSON.parse(raw);
        const summary = String(parsed?.summary || "").trim();
        const sentiment = ["positivo", "neutro", "atencao", "negativo"].includes(parsed?.sentiment)
          ? parsed.sentiment
          : "neutro";
        const engagement = ["responsivo", "moderado", "lento", "sem_resposta"].includes(parsed?.engagement)
          ? parsed.engagement
          : null;
        const highlights = Array.isArray(parsed?.highlights)
          ? parsed.highlights.map((h: unknown) => String(h)).filter(Boolean)
          : [];

        if (!summary) throw new Error("Resumo vazio retornado pela IA");

        const { error: upsertErr } = await supabase
          .from("client_relationship_history")
          .upsert(
            {
              account_id: accountId,
              summary_date: targetDate,
              summary,
              sentiment,
              engagement,
              max_response_gap_hours: maxResponseGapHours,
              highlights,
              message_count: items.length,
            },
            { onConflict: "account_id,summary_date" },
          );
        if (upsertErr) throw upsertErr;

        processed++;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.error(`❌ Erro ao processar conta ${accountId}:`, message);
        errors.push({ account_id: accountId, error: message });
      }
    }

    return new Response(
      JSON.stringify({ date: targetDate, accounts_configured: accountIds.length, processed, skipped, errors }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("client-relationship-summarizer error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
