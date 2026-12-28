import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  sendCampaignBatch,
  computeDailyState,
  isWithinSendWindow,
  todayDateBR,
  toErrorMessage,
} from "../_shared/whatsapp-campaign-sender.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// O cron roda a cada 5 minutos — deixa uma folga pra não estourar o
// intervalo entre execuções.
const MAX_TOTAL_RUN_MS = 4 * 60 * 1000;
const MAX_PER_CAMPAIGN_MS = 45_000;

const normalizeInstanceName = (name?: string | null) =>
  (name || "").toLowerCase().trim().replace(/\s+/g, "-");

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const startedAt = Date.now();

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const fallbackApiUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/$/, "");
    const fallbackApiKey = Deno.env.get("EVOLUTION_API_KEY") || "";

    // 1) Promove campanhas agendadas cuja hora já chegou
    const nowIso = new Date().toISOString();
    const { data: due, error: dueErr } = await supabase
      .from("whatsapp_campaigns")
      .update({ status: "sending", updated_at: nowIso })
      .eq("status", "scheduled")
      .lte("scheduled_start_at", nowIso)
      .select("id");
    if (dueErr) console.error("❌ Erro ao promover campanhas agendadas:", dueErr);
    else if (due && due.length > 0) console.log(`⏰ ${due.length} campanha(s) agendada(s) promovida(s) para 'sending'`);

    // 2) Processa campanhas em envio
    const { data: campaigns, error: campErr } = await supabase
      .from("whatsapp_campaigns")
      .select("*")
      .eq("status", "sending");
    if (campErr) throw campErr;

    const results: Record<string, unknown>[] = [];

    for (const campaign of campaigns || []) {
      if (Date.now() - startedAt > MAX_TOTAL_RUN_MS) {
        console.log("⏱️ Orçamento de tempo do dispatcher esgotado, deixando o resto pro próximo tick");
        break;
      }

      try {
        if (!isWithinSendWindow(campaign.send_window_start, campaign.send_window_end)) {
          results.push({ campaign_id: campaign.id, skipped: "fora do horário permitido" });
          continue;
        }

        const { remaining: dailyRemaining, today } = computeDailyState(campaign);
        if (dailyRemaining != null && dailyRemaining <= 0) {
          results.push({ campaign_id: campaign.id, skipped: "limite diário atingido" });
          continue;
        }

        const normalizedInstance = normalizeInstanceName(campaign.instance_name);
        const { data: instanceData } = await supabase
          .from("whatsapp_instances")
          .select("evolution_api_base_url, evolution_api_token, status")
          .eq("account_id", campaign.account_id)
          .single();

        if (instanceData && instanceData.status !== "connected") {
          console.warn(`⚠️ Instância desconectada pra campanha ${campaign.id}, pausando`);
          await supabase
            .from("whatsapp_campaigns")
            .update({ status: "paused", updated_at: new Date().toISOString() })
            .eq("id", campaign.id);
          results.push({ campaign_id: campaign.id, paused: "instância desconectada" });
          continue;
        }

        let evolutionApiUrl = instanceData?.evolution_api_base_url || fallbackApiUrl;
        evolutionApiUrl = evolutionApiUrl
          .replace(/\/manager\/?$/, "")
          .replace(/\/api\/?$/, "")
          .replace(/\/$/, "");
        const evolutionApiKey = instanceData?.evolution_api_token || fallbackApiKey;

        const result = await sendCampaignBatch(
          supabase,
          campaign,
          evolutionApiUrl,
          evolutionApiKey,
          normalizedInstance,
          { maxDurationMs: MAX_PER_CAMPAIGN_MS, maxToSend: dailyRemaining },
        );

        // Incremento atômico — evita corrida com o envio manual (aba aberta)
        // rodando ao mesmo tempo pra mesma campanha.
        const { error: incError } = await supabase.rpc("increment_campaign_counters", {
          p_campaign_id: campaign.id,
          p_sent: result.sentCount,
          p_failed: result.failedCount,
          p_today: today,
        });
        if (incError) throw incError;

        let newStatus: string | null = null;
        if (result.blockedReason) {
          newStatus = "paused";
        } else if (!result.hasMore) {
          const { count: pendingCount } = await supabase
            .from("whatsapp_campaign_recipients")
            .select("id", { count: "exact", head: true })
            .eq("campaign_id", campaign.id)
            .eq("status", "pending");
          newStatus = (pendingCount || 0) > 0 ? "sending" : "finished";
        }

        if (newStatus) {
          await supabase
            .from("whatsapp_campaigns")
            .update({ status: newStatus, updated_at: new Date().toISOString() })
            .eq("id", campaign.id);
        }

        results.push({
          campaign_id: campaign.id,
          sent: result.sentCount,
          failed: result.failedCount,
          status: newStatus || campaign.status,
          blockedReason: result.blockedReason,
        });
      } catch (err) {
        const message = toErrorMessage(err);
        console.error(`❌ Erro ao processar campanha ${campaign.id}:`, message);
        results.push({ campaign_id: campaign.id, error: message });
      }
    }

    return new Response(
      JSON.stringify({ success: true, date: todayDateBR(), processed: results.length, results }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    const message = toErrorMessage(error);
    console.error("❌ Erro no whatsapp-campaign-dispatcher:", message);
    return new Response(JSON.stringify({ success: false, error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
