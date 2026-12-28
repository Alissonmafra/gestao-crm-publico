import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Pendência mais velha que isso não é mais um aviso útil de "responda agora" —
// só evita ruído na primeira ativação ou após um período sem o cron rodar.
const MAX_AGE_MINUTES = 240;

// Números de celular BR aparecem em formatos diferentes dependendo de quem
// cadastrou (com/sem DDI 55) e de como o WhatsApp reporta o JID (com/sem o
// 9º dígito do celular). Normaliza pra DDD + 8 dígitos, sem DDI, pra comparar
// o remetente de uma mensagem com o whatsapp_phone cadastrado em agency_staff.
function normalizeBrPhone(raw: string | null | undefined): string {
  let d = (raw || "").replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11) d = d.slice(0, 2) + d.slice(3);
  return d;
}

interface RelMessage {
  id: string;
  account_id: string;
  sender_phone: string | null;
  sender_name: string | null;
  message: string | null;
  media_type: string | null;
  direction: string;
  created_at: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: alertSettings } = await supabase
      .from("client_relationship_alert_settings")
      .select("instance_name, alert_group_jid, response_sla_minutes")
      .eq("id", true)
      .maybeSingle();

    if (!alertSettings?.instance_name || !alertSettings?.alert_group_jid) {
      return new Response(JSON.stringify({ skipped: "alerta de resposta não configurado" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const slaMinutes = alertSettings.response_sla_minutes || 60;
    const slaMs = slaMinutes * 60 * 1000;

    const { data: staffRows } = await supabase
      .from("agency_staff")
      .select("whatsapp_phone")
      .eq("is_active", true)
      .not("whatsapp_phone", "is", null);
    const teamPhones = new Set(
      (staffRows || [])
        .map((s: { whatsapp_phone: string | null }) => normalizeBrPhone(s.whatsapp_phone))
        .filter(Boolean),
    );
    const isTeamSender = (m: RelMessage) => m.direction === "out" || teamPhones.has(normalizeBrPhone(m.sender_phone));

    const { data: monitored } = await supabase
      .from("client_relationship_settings")
      .select("account_id, whatsapp_group_name, last_response_alert_message_id")
      .not("whatsapp_group_jid", "is", null);

    if (!monitored?.length) {
      return new Response(JSON.stringify({ alerted: 0, monitored: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const accountIds = monitored.map((m) => m.account_id);
    const { data: clients } = await supabase
      .from("agency_clients")
      .select("account_id, name")
      .in("account_id", accountIds);
    const clientNameByAccount = new Map((clients || []).map((c: { account_id: string; name: string }) => [c.account_id, c.name]));

    // Busca as mensagens de TODAS as contas monitoradas numa única query (em vez de
    // uma consulta por conta, em loop) — com ~40+ contas isso estava demorando
    // demais e o runtime matava a execução no meio (CPU/wall-clock do edge
    // function), deixando a marcação de "já avisado" sem rodar pra conta em
    // andamento no momento do corte — causa do alerta duplicado da mesma pendência.
    // Janela de 24h é folgada o bastante: qualquer pendência real cabe nela, e uma
    // conta sem nenhuma mensagem da equipe em 24h já cai no corte de MAX_AGE_MINUTES
    // de qualquer forma, então truncar a busca não muda o resultado.
    const windowStart = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
    const { data: allMsgs } = await supabase
      .from("client_relationship_messages")
      .select("id, account_id, sender_phone, sender_name, message, media_type, direction, created_at")
      .in("account_id", accountIds)
      .eq("source", "group")
      .gte("created_at", windowStart)
      .order("created_at", { ascending: false })
      .limit(5000);

    const messagesByAccount = new Map<string, RelMessage[]>();
    for (const row of (allMsgs || []) as RelMessage[]) {
      const list = messagesByAccount.get(row.account_id);
      if (list) list.push(row);
      else messagesByAccount.set(row.account_id, [row]);
    }

    const dedupUpdates: Promise<unknown>[] = [];
    const queueRows: { instance_name: string; phone: string; message: string; event_type: string; status: string; scheduled_at: string }[] = [];
    const queueAccountIds: string[] = [];
    const queueMessageIds: string[] = [];

    for (const m of monitored) {
      const messages = messagesByAccount.get(m.account_id);
      if (!messages?.length) continue;

      // Acha a mensagem mais recente da equipe (ou enviada pelo próprio sistema) —
      // tudo que veio depois dela e não é da equipe está "pendente". A mais antiga
      // dessas é quem define há quanto tempo o cliente está esperando, não a mais
      // recente (senão várias mensagens seguidas do cliente resetariam o relógio).
      const cutoffIndex = messages.findIndex(isTeamSender);
      const pending = cutoffIndex === -1 ? messages : messages.slice(0, cutoffIndex);
      if (!pending.length) continue; // equipe falou por último, sem pendência

      const oldestPending = pending[pending.length - 1];
      const ageMs = Date.now() - new Date(oldestPending.created_at).getTime();
      if (ageMs < slaMs) continue;
      if (m.last_response_alert_message_id === oldestPending.id) continue; // já avisado pra essa pendência

      const minutes = Math.round(ageMs / 60000);

      // Backlog velho demais (grupo que ficou muito tempo sem ninguém olhar, ou
      // conta pouco ativa) não é mais um aviso útil de "responda agora" — só marca
      // como já visto, sem gerar ruído, pra não inundar o grupo interno na primeira
      // ativação (ou depois de um tempo sem o cron rodar).
      if (minutes > MAX_AGE_MINUTES) {
        dedupUpdates.push(
          supabase
            .from("client_relationship_settings")
            .update({ last_response_alert_message_id: oldestPending.id, last_response_alert_at: new Date().toISOString() })
            .eq("account_id", m.account_id),
        );
        continue;
      }

      const clientName = clientNameByAccount.get(m.account_id) || m.whatsapp_group_name || "Cliente";
      const preview = (oldestPending.message || (oldestPending.media_type ? `[${oldestPending.media_type}]` : "(mídia)")).slice(0, 220);
      const text = [
        `⚠️ *${clientName}* está há ${minutes} min sem resposta da equipe no grupo.`,
        "",
        `Última mensagem de ${oldestPending.sender_name || oldestPending.sender_phone || "cliente"}:`,
        `"${preview}"`,
      ].join("\n");

      queueRows.push({
        instance_name: alertSettings.instance_name,
        phone: alertSettings.alert_group_jid,
        message: text,
        event_type: "client_response_sla",
        status: "pending",
        scheduled_at: new Date().toISOString(),
      });
      queueAccountIds.push(m.account_id);
      queueMessageIds.push(oldestPending.id);
    }

    let alerted = 0;
    if (queueRows.length > 0) {
      const { error: queueError } = await supabase.from("whatsapp_send_queue").insert(queueRows);
      if (queueError) {
        // Não marca dedup se o envio nem foi enfileirado — senão essas pendências
        // somem silenciosamente, sem avisar ninguém, até a próxima mensagem do cliente.
        console.error("Erro ao enfileirar alertas de resposta:", queueError);
      } else {
        alerted = queueRows.length;
        for (let i = 0; i < queueAccountIds.length; i++) {
          dedupUpdates.push(
            supabase
              .from("client_relationship_settings")
              .update({ last_response_alert_message_id: queueMessageIds[i], last_response_alert_at: new Date().toISOString() })
              .eq("account_id", queueAccountIds[i]),
          );
        }
      }
    }
    // Todas as atualizações de dedup em paralelo (uma por conta que mudou de estado),
    // em vez de uma de cada vez — é isso que reduz o tempo total de execução.
    await Promise.all(dedupUpdates);

    return new Response(JSON.stringify({ alerted, monitored: monitored.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("client-relationship-response-watch error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
