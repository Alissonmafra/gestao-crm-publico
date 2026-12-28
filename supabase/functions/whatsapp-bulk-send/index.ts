import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { sendCampaignBatch, computeDailyState, toErrorMessage } from "../_shared/whatsapp-campaign-sender.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_RUN_MS = 50_000;

const normalizeInstanceName = (name?: string | null) =>
  (name || "").toLowerCase().trim().replace(/\s+/g, "-");

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const fallbackApiUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/$/, "");
    const fallbackApiKey = Deno.env.get("EVOLUTION_API_KEY") || "";

    const supabase = createClient(supabaseUrl, serviceKey);

    const { campaignId } = await req.json();
    if (!campaignId) {
      return new Response(
        JSON.stringify({ success: false, error: "campaignId é obrigatório" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("📤 Iniciando disparo para campanha:", campaignId);

    // 1) Buscar campanha
    const { data: campaign, error: campError } = await supabase
      .from("whatsapp_campaigns")
      .select("*")
      .eq("id", campaignId)
      .single();

    if (campError || !campaign) {
      console.error("❌ Erro ao buscar campanha:", campError);
      return new Response(
        JSON.stringify({ success: false, error: "Campanha não encontrada" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log("✅ Campanha encontrada:", campaign.nome, "Status:", campaign.status);

    if (campaign.status === "paused") {
      console.log("⏸️ Campanha pausada, interrompendo");
      return new Response(
        JSON.stringify({ success: true, paused: true, message: "Campanha pausada" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    if (campaign.status === "finished") {
      return new Response(
        JSON.stringify({ success: false, error: "Campanha já finalizada" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 2) Buscar instância WhatsApp do banco para obter URL e token corretos
    const normalizedInstance = normalizeInstanceName(campaign.instance_name);
    console.log("🔍 Buscando instância no banco:", normalizedInstance, "(original:", campaign.instance_name, ")");

    const { data: instanceData, error: instanceError } = await supabase
      .from("whatsapp_instances")
      .select("evolution_api_base_url, evolution_api_token, instance_name, status")
      .eq("account_id", campaign.account_id)
      .single();

    // Usar URL e token da instância do banco, com fallback para env vars
    let evolutionApiUrl = fallbackApiUrl;
    let evolutionApiKey = fallbackApiKey;

    if (instanceData) {
      if (instanceData.evolution_api_base_url) {
        evolutionApiUrl = instanceData.evolution_api_base_url
          .replace(/\/manager\/?$/, "")
          .replace(/\/api\/?$/, "")
          .replace(/\/$/, "");
        console.log("✅ Usando API URL da instância (normalizada):", evolutionApiUrl);
      }
      if (instanceData.evolution_api_token) {
        evolutionApiKey = instanceData.evolution_api_token;
        console.log("✅ Usando API token da instância");
      }
    } else {
      console.log("⚠️ Instância não encontrada no banco, usando env vars. Erro:", instanceError?.message);
    }

    evolutionApiUrl = evolutionApiUrl
      .replace(/\/manager\/?$/, "")
      .replace(/\/api\/?$/, "")
      .replace(/\/$/, "");

    // Não gasta o lote inteiro em falhas se a instância nem está conectada —
    // pausa com uma mensagem clara em vez de marcar cada destinatário como
    // "failed".
    if (instanceData && instanceData.status !== "connected") {
      console.warn("⚠️ Instância não está conectada, pausando campanha:", instanceData.status);
      await supabase
        .from("whatsapp_campaigns")
        .update({ status: "paused", updated_at: new Date().toISOString() })
        .eq("id", campaignId);

      return new Response(
        JSON.stringify({
          success: true,
          paused: true,
          blockedReason: `Instância WhatsApp desconectada (status: ${instanceData.status})`,
          message: "Campanha pausada: instância desconectada",
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Garantir status "sending"
    if (campaign.status === "draft" || campaign.status === "scheduled") {
      console.log("🔄 Atualizando status para 'sending'");
      await supabase
        .from("whatsapp_campaigns")
        .update({ status: "sending", updated_at: new Date().toISOString() })
        .eq("id", campaignId);
    }

    // 3) Estado do limite diário — zera o contador se o dia mudou
    const { remaining: dailyRemaining, today } = computeDailyState(campaign);

    if (dailyRemaining != null && dailyRemaining <= 0) {
      console.log("📅 Limite diário já atingido hoje, aguardando amanhã");
      return new Response(
        JSON.stringify({
          success: true,
          finished: false,
          dailyLimitReached: true,
          sent: 0,
          failed: 0,
          hasMore: true,
        }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // 4) Enviar um lote
    const result = await sendCampaignBatch(
      supabase,
      campaign,
      evolutionApiUrl,
      evolutionApiKey,
      normalizedInstance,
      { maxDurationMs: MAX_RUN_MS, maxToSend: dailyRemaining },
    );

    console.log(
      "📊 Lote processado - Enviados:", result.sentCount,
      "Falhas:", result.failedCount,
      "Bloqueio:", result.blockedReason || "não",
    );

    // Incremento atômico no banco — evita corrida com outra chamada rodando
    // em paralelo pra mesma campanha (ex.: aba aberta enviando manualmente
    // + o cron whatsapp-campaign-dispatcher pegando a mesma campanha).
    const { data: incRows, error: incError } = await supabase.rpc("increment_campaign_counters", {
      p_campaign_id: campaignId,
      p_sent: result.sentCount,
      p_failed: result.failedCount,
      p_today: today,
    });
    if (incError) throw incError;
    const updatedCampaign = Array.isArray(incRows) ? incRows[0] : incRows;
    const newDailySentCount = updatedCampaign?.daily_sent_count ?? 0;

    let newStatus: string | null = null;
    if (result.blockedReason) {
      newStatus = "paused";
    } else if (!result.hasMore) {
      // sem destinatários pendentes restantes de fato (não é só o teto diário)
      const { count: pendingCount } = await supabase
        .from("whatsapp_campaign_recipients")
        .select("id", { count: "exact", head: true })
        .eq("campaign_id", campaignId)
        .eq("status", "pending");
      newStatus = (pendingCount || 0) > 0 ? "sending" : "finished";
    }

    if (newStatus) {
      await supabase
        .from("whatsapp_campaigns")
        .update({ status: newStatus, updated_at: new Date().toISOString() })
        .eq("id", campaignId);
    }

    const finished = newStatus === "finished";

    return new Response(
      JSON.stringify({
        success: true,
        finished,
        processed: result.processedCount,
        sent: result.sentCount,
        failed: result.failedCount,
        hasMore: !finished,
        blockedReason: result.blockedReason,
        dailyLimitReached: !result.blockedReason && !finished && dailyRemaining != null && newDailySentCount >= (campaign.daily_limit || 0) && result.hasMore,
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("❌ Erro na função whatsapp-bulk-send:", error);
    return new Response(
      JSON.stringify({ success: false, error: toErrorMessage(error) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
