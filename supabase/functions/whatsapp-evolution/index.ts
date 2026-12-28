import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// SUPABASE_URL retorna a URL interna (Kong) no self-host — não serve pra Evolution
// chamar de volta. Nesse caso, usa o domínio público do CRM.
function getPublicWebhookUrl(supabaseUrl: string): string {
  if (supabaseUrl.includes("kong")) {
    return "https://gestao.example.com/functions/v1/whatsapp-webhook";
  }
  const projectId = supabaseUrl.split("//")[1]?.split(".")[0];
  return `https://${projectId}.supabase.co/functions/v1/whatsapp-webhook`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const evolutionApiUrl = Deno.env.get("EVOLUTION_API_URL")!.replace(/\/$/, ""); // Remove trailing slash
    const evolutionApiKey = Deno.env.get("EVOLUTION_API_KEY")!;

    const supabase = createClient(supabaseUrl, supabaseKey);
    const body = await req.json();

    const action = body.action as string;
    const instanceName = body.instanceName as string | undefined;
    const instanceId = body.instanceId as string | undefined;
    const dbInstanceId = body.dbInstanceId as string | undefined;

    console.log("🎬 Action received:", action);

    // Helper: normalizar nome de instância
    const normalizeInstanceName = (name?: string | null) => (name || "").toLowerCase().trim().replace(/\s+/g, "-");

    // Helper: extrair QR (imagem e texto)
    const extractQr = (qrData: any) => {
      let qrCodeImage: string | null = null; // para <img src="...">
      let qrCodeText: string | null = null; // code / pairingCode

      // Possíveis campos de imagem/base64
      if (typeof qrData.base64 === "string") {
        qrCodeImage = qrData.base64;
      } else if (qrData.qrcode?.base64 && typeof qrData.qrcode.base64 === "string") {
        qrCodeImage = qrData.qrcode.base64;
      } else if (typeof qrData.code === "string" && qrData.code.startsWith("data:image")) {
        // Algumas versões já devolvem data:image/png;base64,...
        qrCodeImage = qrData.code;
      }

      // Possíveis campos de texto
      if (typeof qrData.code === "string" && !qrData.code.startsWith("data:image")) {
        qrCodeText = qrData.code;
      } else if (typeof qrData.pairingCode === "string") {
        qrCodeText = qrData.pairingCode;
      } else if (
        qrData.qrcode?.code &&
        typeof qrData.qrcode.code === "string" &&
        !qrData.qrcode.code.startsWith("data:image")
      ) {
        qrCodeText = qrData.qrcode.code;
      }

      console.log("QR extracted -> image:", qrCodeImage ? "yes" : "no", "| text:", qrCodeText ? "yes" : "no");

      // IMPORTANTE: Priorizar texto sobre imagem para evitar problemas com base64 muito grande
      // O componente QRCode do React pode renderizar a partir do texto
      const mainQr = qrCodeText || qrCodeImage || null;

      return { qrCodeImage, qrCodeText, mainQr };
    };

    // Helper: identificar usuário logado a partir do JWT
    const getCallerUserId = async (): Promise<string | null> => {
      const authHeader = req.headers.get("Authorization") || "";
      const token = authHeader.replace(/^Bearer\s+/i, "").trim();
      if (!token) return null;
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data?.user) return null;
      return data.user.id;
    };

    // Helper: usuário pode gerenciar a instância WhatsApp desta conta?
    const canManageAccount = async (userId: string, accountId: string): Promise<boolean> => {
      // super admin
      const { data: adminRole } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("role", "admin")
        .maybeSingle();
      if (adminRole) return true;

      // vínculo direto na conta (qualquer papel)
      const { data: link } = await supabase
        .from("account_users")
        .select("account_id")
        .eq("user_id", userId)
        .eq("account_id", accountId)
        .maybeSingle();
      if (link) return true;

      // perfil pertence à conta
      const { data: prof } = await supabase
        .from("profiles")
        .select("account_id")
        .eq("id", userId)
        .maybeSingle();
      if (prof?.account_id === accountId) return true;

      // equipe da agência (owner/admin ou permissão de WhatsApp no cliente)
      const { data: staff } = await supabase
        .from("agency_staff")
        .select("id, role")
        .eq("user_id", userId)
        .eq("is_active", true)
        .maybeSingle();
      if (staff) {
        if (["owner", "admin"].includes((staff as any).role)) return true;
        const { data: perm } = await supabase
          .from("staff_client_permissions")
          .select("can_whatsapp")
          .eq("staff_id", (staff as any).id)
          .eq("account_id", accountId)
          .maybeSingle();
        if (perm?.can_whatsapp) return true;
      }

      return false;
    };

    const jsonResponse = (payload: unknown, status = 200) =>
      new Response(JSON.stringify(payload), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status,
      });

    // ============================================================
    // ACTION: CREATE_DB_INSTANCE (cria a linha da instância no banco)
    // ============================================================
    if (action === "create_db_instance") {
      const accountId = body.accountId as string | undefined;
      const normalizedInstanceName = normalizeInstanceName(instanceName);

      if (!accountId || !normalizedInstanceName) {
        return jsonResponse({ success: false, error: "accountId e instanceName são obrigatórios" }, 400);
      }

      const userId = await getCallerUserId();
      if (!userId) return jsonResponse({ success: false, error: "Não autenticado" }, 401);
      if (!(await canManageAccount(userId, accountId))) {
        return jsonResponse({ success: false, error: "Sem permissão para esta conta" }, 403);
      }

      // Nome duplicado (global, pois a Evolution API exige nomes únicos)
      const { data: existing } = await supabase
        .from("whatsapp_instances")
        .select("id, account_id")
        .eq("instance_name", normalizedInstanceName)
        .limit(1);

      if (existing && existing.length > 0 && existing[0].account_id !== accountId) {
        return jsonResponse(
          { success: false, error: "Já existe uma instância com esse nome. Escolha outro nome." },
          409,
        );
      }

      // Remove instância anterior da mesma conta (não-agente), se houver
      if (body.replaceInstanceId) {
        await supabase
          .from("whatsapp_instances")
          .delete()
          .eq("id", body.replaceInstanceId as string)
          .eq("account_id", accountId);
      }

      if (existing && existing.length > 0) {
        await supabase.from("whatsapp_instances").delete().eq("id", existing[0].id);
      }

      const { data: created, error: createError } = await supabase
        .from("whatsapp_instances")
        .insert({
          instance_name: normalizedInstanceName,
          status: "pending_qr",
          account_id: accountId,
          is_agent_instance: false,
        })
        .select("id, instance_name, status, account_id")
        .single();

      if (createError) {
        console.error("❌ Erro ao criar instância no banco:", createError);
        return jsonResponse({ success: false, error: createError.message }, 500);
      }

      return jsonResponse({ success: true, instance: created });
    }

    // ============================================================
    // ACTION: DELETE_DB_INSTANCE (remove a linha da instância no banco)
    // ============================================================
    if (action === "delete_db_instance") {
      const accountId = body.accountId as string | undefined;
      const targetId = (body.dbInstanceId as string | undefined) || undefined;

      if (!accountId || !targetId) {
        return jsonResponse({ success: false, error: "accountId e dbInstanceId são obrigatórios" }, 400);
      }

      const userId = await getCallerUserId();
      if (!userId) return jsonResponse({ success: false, error: "Não autenticado" }, 401);
      if (!(await canManageAccount(userId, accountId))) {
        return jsonResponse({ success: false, error: "Sem permissão para esta conta" }, 403);
      }

      const { error: delError } = await supabase
        .from("whatsapp_instances")
        .delete()
        .eq("id", targetId)
        .eq("account_id", accountId);

      if (delError) {
        console.error("❌ Erro ao remover instância no banco:", delError);
        return jsonResponse({ success: false, error: delError.message }, 500);
      }

      return jsonResponse({ success: true });
    }


    // ============================================================
    // ACTION: LIST (listar todas as instâncias para debug)
    // ============================================================
    if (action === "list") {
      console.log("📋 Listando todas as instâncias da Evolution API");
      
      const listUrl = `${evolutionApiUrl}/instance/fetchInstances?instanceName=all`;
      console.log("List URL:", listUrl);
      
      const listResponse = await fetch(listUrl, {
        method: 'GET',
        headers: {
          'apikey': evolutionApiKey,
        },
      });

      const instances = await listResponse.json();
      console.log("📋 Instâncias encontradas:", JSON.stringify(instances, null, 2));

      return new Response(
        JSON.stringify({ success: true, instances }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // ============================================================
    // ACTION: REFRESH (renovar QR code)
    // ============================================================
    if (action === "refresh") {
      if (!instanceName || !dbInstanceId) {
        return new Response(
          JSON.stringify({
            success: false,
            error: "instanceName and dbInstanceId are required",
          }),
          {
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400,
          },
        );
      }

      const normalizedInstanceName = normalizeInstanceName(instanceName);
      console.log("Refreshing QR code for instance:", normalizedInstanceName);

      try {
        const qrUrl = `${evolutionApiUrl}/instance/connect/${normalizedInstanceName}`;
        console.log("QR URL:", qrUrl);

        // 1) Tenta buscar o QR normalmente
        let qrResponse = await fetch(qrUrl, {
          headers: {
            apikey: evolutionApiKey,
          },
        });

        console.log("QR response status:", qrResponse.status);

        // 2) Se a instância não existir (404), recria antes de desistir
        if (qrResponse.status === 404) {
          const errorText = await qrResponse.text();
          console.warn("⚠️ Instância não encontrada na Evolution. Tentando recriar:", errorText);

          const createBody = {
            instanceName: normalizedInstanceName,
            qrcode: true,
            integration: "WHATSAPP-BAILEYS",
          };

          console.log("📱 Recriando instância (fallback do refresh)...");
          const createResponse = await fetch(`${evolutionApiUrl}/instance/create`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: evolutionApiKey,
            },
            body: JSON.stringify(createBody),
          });

          console.log("Create (fallback) status:", createResponse.status);

          if (!createResponse.ok) {
            const createErrorText = await createResponse.text();
            console.error("❌ Erro ao recriar instância no refresh:", createErrorText);
            throw new Error(`Failed to recreate instance on refresh: ${createErrorText}`);
          }

          const createData = await createResponse.json();
          console.log("✅ Instância recriada no refresh:", JSON.stringify(createData, null, 2));

          // Pequena espera pra propagação
          console.log("⏳ Aguardando 3 segundos para propagação após recriação...");
          await new Promise((resolve) => setTimeout(resolve, 3000));

          // Tenta pegar o QR de novo, agora com a instância recriada
          qrResponse = await fetch(qrUrl, {
            headers: {
              apikey: evolutionApiKey,
            },
          });

          console.log("QR response status (após recriar):", qrResponse.status);
        }

        // 3) Se mesmo assim não OK, aí sim dá erro de verdade
        if (!qrResponse.ok) {
          const errorText = await qrResponse.text();
          console.error("QR fetch error:", errorText);
          throw new Error(`Failed to fetch QR code: ${errorText}`);
        }

        // 4) Agora processa o QR normalmente
        const qrData = await qrResponse.json();
        console.log("🔄 Refresh - QR response keys:", Object.keys(qrData || {}));

        const { qrCodeImage, qrCodeText, mainQr } = extractQr(qrData);

        // Atualizar no banco de dados (usa o mainQr pra simplificar)
        const { error: updateError } = await supabase
          .from("whatsapp_instances")
          .update({
            qr_code_data: mainQr,
            status: "pending_qr",
            updated_at: new Date().toISOString(),
          })
          .eq("id", dbInstanceId);

        if (updateError) {
          console.error("Database update error:", updateError);
          throw updateError;
        }

        console.log("Instance updated successfully with new QR code (refresh)");

        return new Response(
          JSON.stringify({
            success: true,
            qrCode: mainQr, // o que o app já usa hoje
            qrCodeImage,    // imagem/base64 (pra <img src>)
            qrCodeText,     // texto/pairing code
            pairingCode: (qrData as any).pairingCode,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      } catch (error: any) {
        console.error("Error refreshing QR code:", error);
        return new Response(JSON.stringify({ success: false, error: error.message }), {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 500,
        });
      }
    }

    // ============================================================
    // ACTION: CONFIGURE_WEBHOOK (configurar webhook em instância existente)
    // ============================================================
    if (action === "configure_webhook") {
      const normalizedInstanceName = normalizeInstanceName(instanceName);
      
      console.log("=".repeat(60));
      console.log("🔧 CONFIGURANDO WEBHOOK PARA INSTÂNCIA EXISTENTE");
      console.log("Instance Name:", normalizedInstanceName);
      console.log("=".repeat(60));

      try {
        // Configurar webhook usando URL PÚBLICA
        const webhookUrl = getPublicWebhookUrl(supabaseUrl);
        
        const webhookBody = {
          webhook: {
            url: webhookUrl,
            enabled: true,
            webhookByEvents: false,
            webhookBase64: false,
            events: [
              "CONNECTION_UPDATE",
              "MESSAGES_UPSERT",
              "QRCODE_UPDATED",
              "LOGOUT_INSTANCE",
              "SEND_MESSAGE",
              "MESSAGES_UPDATE",
            ],
          },
        };

        console.log("📤 Configurando webhook:", webhookUrl);
        console.log("📤 Body:", JSON.stringify(webhookBody, null, 2));

        const webhookResponse = await fetch(`${evolutionApiUrl}/webhook/set/${normalizedInstanceName}`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: evolutionApiKey,
          },
          body: JSON.stringify(webhookBody),
        });

        const webhookResponseText = await webhookResponse.text();
        console.log("📬 Webhook response status:", webhookResponse.status);
        console.log("📬 Webhook response body:", webhookResponseText);

        if (!webhookResponse.ok) {
          console.error("❌ Erro ao configurar webhook:", webhookResponseText);
          return new Response(
            JSON.stringify({ 
              success: false, 
              error: `Erro ao configurar webhook: ${webhookResponseText}` 
            }),
            { 
              headers: { ...corsHeaders, "Content-Type": "application/json" },
              status: 500 
            }
          );
        }

        console.log("✅ Webhook configurado com sucesso!");

        return new Response(
          JSON.stringify({ 
            success: true, 
            message: "Webhook configurado com sucesso!",
            webhookUrl 
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch (error: any) {
        console.error("❌ Erro ao configurar webhook:", error);
        return new Response(
          JSON.stringify({ success: false, error: error.message }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 500 
          }
        );
      }
    }

    // ============================================================
    // ACTION: RESTART_INSTANCE
    // Força restart do Baileys na Evolution (destrava webhook parado).
    // Tenta POST /instance/restart/{name} — se falhar, faz logout+connect
    // como fallback. Reaplica webhook/set logo em seguida.
    // ============================================================
    if (action === "restart_instance") {
      const normalizedInstanceName = normalizeInstanceName(instanceName);
      console.log("=".repeat(60));
      console.log(`🔄 Restart da instância: ${normalizedInstanceName}`);
      console.log("=".repeat(60));

      // Descobre base URL / apikey específicos da instância (fallback env)
      const { data: instRow } = await supabase
        .from("whatsapp_instances")
        .select("evolution_api_base_url, evolution_api_token")
        .eq("instance_name", normalizedInstanceName)
        .maybeSingle();

      let baseUrl = (instRow?.evolution_api_base_url as string | null) || evolutionApiUrl;
      baseUrl = baseUrl.replace(/\/(manager|api)\/?$/, "").replace(/\/$/, "");
      const apiKey = (instRow?.evolution_api_token as string | null) || evolutionApiKey;

      const webhookUrl = getPublicWebhookUrl(supabaseUrl);

      const steps: Array<{ step: string; ok: boolean; status?: number; body?: string; error?: string }> = [];
      let restartOk = false;
      let newQr: string | null = null;

      // 1) Tenta /instance/restart
      try {
        const r = await fetch(`${baseUrl}/instance/restart/${normalizedInstanceName}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: apiKey },
        });
        const t = await r.text();
        steps.push({ step: "restart", ok: r.ok, status: r.status, body: t.slice(0, 300) });
        restartOk = r.ok;
      } catch (e: any) {
        steps.push({ step: "restart", ok: false, error: e.message });
      }

      // 2) Fallback: logout + connect (só se restart falhou)
      if (!restartOk) {
        try {
          const r = await fetch(`${baseUrl}/instance/logout/${normalizedInstanceName}`, {
            method: "DELETE",
            headers: { "Content-Type": "application/json", apikey: apiKey },
          });
          const t = await r.text();
          steps.push({ step: "logout", ok: r.ok, status: r.status, body: t.slice(0, 300) });
        } catch (e: any) {
          steps.push({ step: "logout", ok: false, error: e.message });
        }
        try {
          const r = await fetch(`${baseUrl}/instance/connect/${normalizedInstanceName}`, {
            method: "GET",
            headers: { "Content-Type": "application/json", apikey: apiKey },
          });
          const t = await r.text();
          steps.push({ step: "connect", ok: r.ok, status: r.status, body: t.slice(0, 300) });
          try {
            const json = JSON.parse(t);
            newQr = json?.base64 || json?.qrcode?.base64 || json?.code || null;
          } catch { /* noop */ }
        } catch (e: any) {
          steps.push({ step: "connect", ok: false, error: e.message });
        }
      }

      // 3) Reaplica webhook/set
      try {
        const wr = await fetch(`${baseUrl}/webhook/set/${normalizedInstanceName}`, {
          method: "POST",
          headers: { "Content-Type": "application/json", apikey: apiKey },
          body: JSON.stringify({
            webhook: {
              url: webhookUrl,
              enabled: true,
              webhookByEvents: false,
              webhookBase64: false,
              events: [
                "CONNECTION_UPDATE",
                "MESSAGES_UPSERT",
                "QRCODE_UPDATED",
                "LOGOUT_INSTANCE",
                "SEND_MESSAGE",
                "MESSAGES_UPDATE",
                "CALL",
              ],
            },
          }),
        });
        const wt = await wr.text();
        steps.push({ step: "webhook_set", ok: wr.ok, status: wr.status, body: wt.slice(0, 300) });
      } catch (e: any) {
        steps.push({ step: "webhook_set", ok: false, error: e.message });
      }

      // 4) Atualiza status no DB conforme o que sabemos
      if (newQr) {
        await supabase
          .from("whatsapp_instances")
          .update({ status: "pending_qr", qr_code_data: newQr, updated_at: new Date().toISOString() })
          .eq("instance_name", normalizedInstanceName);
      }

      const anyOk = steps.some((s) => s.ok);
      return new Response(
        JSON.stringify({ success: anyOk, instance: normalizedInstanceName, restarted: restartOk, qrRequired: !!newQr, qr: newQr, steps }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: anyOk ? 200 : 500 }
      );
    }

    // ============================================================
    // ACTION: RECONFIGURE_ALL_WEBHOOKS / RECONFIGURE_STALE_WEBHOOKS
    // Re-registers the webhook on Evolution for every managed instance
    // (or only those whose last_webhook_at is older than X hours).
    // ============================================================
    if (action === "reconfigure_all_webhooks" || action === "reconfigure_stale_webhooks") {
      const staleHours = typeof body.staleHours === "number" ? body.staleHours : 24;
      const onlyStale = action === "reconfigure_stale_webhooks";

      console.log("=".repeat(60));
      console.log(`🔁 Reconfiguring webhooks (onlyStale=${onlyStale}, staleHours=${staleHours})`);
      console.log("=".repeat(60));

      const webhookUrl = getPublicWebhookUrl(supabaseUrl);

      const { data: rows, error: listErr } = await supabase
        .from("whatsapp_instances")
        .select("id, instance_name, status, last_webhook_at, evolution_api_base_url, evolution_api_token")
        .in("status", ["connected", "pending_qr"]);

      if (listErr) {
        console.error("❌ Erro ao listar instâncias:", listErr);
        return new Response(JSON.stringify({ success: false, error: listErr.message }), {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const staleThreshold = Date.now() - staleHours * 60 * 60 * 1000;
      const targets = (rows || []).filter((r: any) => {
        if (!r.instance_name) return false;
        if (!onlyStale) return true;
        if (!r.last_webhook_at) return true;
        return new Date(r.last_webhook_at).getTime() < staleThreshold;
      });

      // Instâncias "conectadas mas mudas" por muito tempo: além de re-registrar o webhook,
      // reiniciamos a sessão no provedor (sessão presa não emite mais eventos).
      const silentThreshold = Date.now() - Math.max(staleHours, 2) * 60 * 60 * 1000;

      const results: Array<{
        instance: string;
        ok: boolean;
        status?: number;
        error?: string;
        restarted?: boolean;
      }> = [];

      for (const inst of targets) {
        const normalizedInstanceName = (inst.instance_name as string).toLowerCase().trim().replace(/\s+/g, "-");
        let baseUrl = (inst.evolution_api_base_url as string | null) || evolutionApiUrl;
        baseUrl = baseUrl.replace(/\/(manager|api)\/?$/, "").replace(/\/$/, "");
        const apiKey = (inst.evolution_api_token as string | null) || evolutionApiKey;

        const webhookBody = {
          webhook: {
            url: webhookUrl,
            enabled: true,
            webhookByEvents: false,
            webhookBase64: false,
            events: [
              "CONNECTION_UPDATE",
              "MESSAGES_UPSERT",
              "QRCODE_UPDATED",
              "LOGOUT_INSTANCE",
              "SEND_MESSAGE",
              "MESSAGES_UPDATE",
              "CALL",
            ],
          },
        };

        let restarted = false;
        try {
          const resp = await fetch(`${baseUrl}/webhook/set/${normalizedInstanceName}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", apikey: apiKey },
            body: JSON.stringify(webhookBody),
          });
          const txt = await resp.text();

          // Sessão presa: conectada, webhook ok, mas sem nenhum evento há horas → reinicia.
          const isSilent =
            inst.status === "connected" &&
            (!inst.last_webhook_at || new Date(inst.last_webhook_at as string).getTime() < silentThreshold);

          if (isSilent) {
            try {
              const rst = await fetch(`${baseUrl}/instance/restart/${normalizedInstanceName}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: apiKey },
              });
              restarted = rst.ok;
              console.log(
                `🔄 ${normalizedInstanceName}: sessão silenciosa → restart ${rst.ok ? "ok" : "falhou (" + rst.status + ")"}`,
              );
            } catch (re: any) {
              console.warn(`⚠️ ${normalizedInstanceName}: restart falhou: ${re.message}`);
            }

            // Mesmo "open", a sessão pode estar morta (socket fechado). Detecta isso e
            // marca a instância como pendente de QR para o cliente reconectar na tela.
            try {
              const probe = await fetch(`${baseUrl}/chat/findChats/${normalizedInstanceName}`, {
                method: "POST",
                headers: { "Content-Type": "application/json", apikey: apiKey },
                body: JSON.stringify({ limit: 1 }),
              });
              const probeTxt = await probe.text();
              const dead = /connection closed|connection lost|not connected/i.test(probeTxt);
              if (dead) {
                console.warn(`💀 ${normalizedInstanceName}: sessão morta (${probeTxt.slice(0, 120)}) → pending_qr`);
                await supabase
                  .from("whatsapp_instances")
                  .update({ status: "pending_qr", updated_at: new Date().toISOString() })
                  .eq("id", inst.id);
              }
            } catch (pe: any) {
              console.warn(`⚠️ ${normalizedInstanceName}: probe falhou: ${pe.message}`);
            }
          }


          if (!resp.ok) {
            console.warn(`⚠️ ${normalizedInstanceName}: ${resp.status} ${txt}`);
            results.push({
              instance: normalizedInstanceName,
              ok: false,
              status: resp.status,
              error: txt.slice(0, 300),
              restarted,
            });
          } else {
            console.log(`✅ ${normalizedInstanceName}: webhook re-registrado`);
            results.push({ instance: normalizedInstanceName, ok: true, status: resp.status, restarted });
          }
        } catch (e: any) {
          console.error(`❌ ${normalizedInstanceName}: ${e.message}`);
          results.push({ instance: normalizedInstanceName, ok: false, error: e.message, restarted });
        }
      }


      const okCount = results.filter((r) => r.ok).length;
      console.log(`📊 Reconfigure summary: ${okCount}/${results.length} ok`);

      return new Response(
        JSON.stringify({
          success: true,
          reconfigured: okCount,
          total: results.length,
          results,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================================================
    // ACTION: CREATE (criar instância)
    // ============================================================
    if (action === "create") {
      const normalizedInstanceName = normalizeInstanceName(instanceName);

      console.log("=".repeat(60));
      console.log(`[${new Date().toISOString()}] CRIANDO INSTÂNCIA`);
      console.log("Instance Name (normalized):", normalizedInstanceName);
      console.log("Evolution API URL:", evolutionApiUrl);
      console.log("=".repeat(60));

      // Healthcheck Evolution
      try {
        console.log("🔍 Verificando configuração do servidor Evolution API...");
        const healthCheck = await fetch(`${evolutionApiUrl}/`, {
          headers: { apikey: evolutionApiKey },
        });

        if (!healthCheck.ok) {
          const body = await healthCheck.text();
          console.error("❌ Evolution healthcheck failed:", healthCheck.status, body);
          return new Response(
            JSON.stringify({
              success: false,
              error: "Evolution API está offline ou mal configurada. Verifique o servidor antes de tentar novamente.",
            }),
            {
              headers: {
                ...corsHeaders,
                "Content-Type": "application/json",
              },
              status: 500,
            },
          );
        }

        console.log("✅ Servidor Evolution API respondendo");
      } catch (e) {
        console.error("❌ Erro ao conectar no Evolution API:", e);
        return new Response(
          JSON.stringify({
            success: false,
            error: "Não foi possível conectar ao Evolution API. Verifique URL, porta, SSL e firewall.",
          }),
          {
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
            status: 500,
          },
        );
      }

      // 0. Verificar se instância já existe e deletá-la completamente
      console.log("🔍 Verificando se instância já existe...");
      const namesToCheck = [instanceName, normalizedInstanceName];
      
      for (const name of namesToCheck) {
        try {
          const checkUrl = `${evolutionApiUrl}/instance/connectionState/${name}`;
          const checkResponse = await fetch(checkUrl, {
            method: 'GET',
            headers: {
              'apikey': evolutionApiKey,
            },
          });
          
          if (checkResponse.ok) {
            console.log(`⚠️ Instância ${name} já existe na Evolution API, deletando completamente...`);
            
            // Logout primeiro
            const logoutUrl = `${evolutionApiUrl}/instance/logout/${name}`;
            await fetch(logoutUrl, {
              method: 'DELETE',
              headers: {
                'apikey': evolutionApiKey,
              },
            });
            console.log(`🚪 Logout ${name} concluído`);
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            // Depois deletar
            const deleteUrl = `${evolutionApiUrl}/instance/delete/${name}`;
            await fetch(deleteUrl, {
              method: 'DELETE',
              headers: {
                'apikey': evolutionApiKey,
              },
            });
            console.log(`🗑️ Instância ${name} deletada`);
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        } catch (error) {
          console.log(`ℹ️ Instância ${name} não existe ou erro ao verificar:`, error);
        }
      }

      // Aguardar mais tempo para garantir que a instância foi completamente removida
      console.log("⏳ Aguardando 3 segundos para garantir remoção completa...");
      await new Promise((resolve) => setTimeout(resolve, 3000));

      console.log("📱 Criando instância com configurações MÍNIMAS no Evolution...");

      // CRITICAL: Enviar apenas o mínimo necessário para evitar foreign key constraints
      const createBody = {
        instanceName: normalizedInstanceName,
        qrcode: true,
        integration: "WHATSAPP-BAILEYS",
      };

      const createResponse = await fetch(`${evolutionApiUrl}/instance/create`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evolutionApiKey,
        },
        body: JSON.stringify(createBody),
      });

      console.log("Create response status:", createResponse.status);

      if (!createResponse.ok) {
        const errorText = await createResponse.text();
        console.error("❌ Evolution API error:", errorText);
        throw new Error(`Failed to create instance: ${errorText}`);
      }

      const createData = await createResponse.json();
      console.log("✅ Instância criada:", JSON.stringify(createData, null, 2));

      // IMPORTANTE: Aguardar propagação no Redis/MongoDB
      console.log("⏳ Aguardando 3 segundos para propagação no Redis/MongoDB...");
      await new Promise((resolve) => setTimeout(resolve, 3000));

      // Configurar webhook APÓS a criação da instância - usando URL PÚBLICA
      // SUPABASE_URL retorna URL interna (kong), precisamos da URL pública
      const webhookUrl = getPublicWebhookUrl(supabaseUrl);
      console.log("🔗 Configurando webhook público:", webhookUrl);
      
      // Configurar webhook com sistema de retry (até 3 tentativas)
      let webhookConfigured = false;
      for (let attempt = 1; attempt <= 3 && !webhookConfigured; attempt++) {
        try {
          console.log(`📤 Tentativa ${attempt}/3 de configurar webhook...`);
          
          const webhookBody = {
            webhook: {
              url: webhookUrl,
              enabled: true,
              webhookByEvents: false,
              webhookBase64: false,
              events: [
                "CONNECTION_UPDATE",
                "MESSAGES_UPSERT",
                "QRCODE_UPDATED",
                "LOGOUT_INSTANCE",
                "SEND_MESSAGE",
                "MESSAGES_UPDATE",
              ],
            },
          };

          console.log("📤 Enviando configuração do webhook:", JSON.stringify(webhookBody, null, 2));

          const webhookResponse = await fetch(`${evolutionApiUrl}/webhook/set/${normalizedInstanceName}`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              apikey: evolutionApiKey,
            },
            body: JSON.stringify(webhookBody),
          });

          const webhookResponseText = await webhookResponse.text();
          console.log("📬 Webhook response status:", webhookResponse.status);
          console.log("📬 Webhook response body:", webhookResponseText);

          if (webhookResponse.ok) {
            console.log(`✅ Webhook configurado com sucesso na tentativa ${attempt}!`);
            webhookConfigured = true;
          } else {
            console.error(`❌ Tentativa ${attempt} falhou:`, webhookResponseText);
            if (attempt < 3) {
              console.log("⏳ Aguardando 2 segundos antes de tentar novamente...");
              await new Promise(resolve => setTimeout(resolve, 2000));
            }
          }
        } catch (webhookError) {
          console.error(`❌ Erro na tentativa ${attempt}:`, webhookError);
          if (attempt < 3) {
            console.log("⏳ Aguardando 2 segundos antes de tentar novamente...");
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        }
      }
      
      if (!webhookConfigured) {
        console.error("❌ Falha ao configurar webhook após 3 tentativas!");
      }

      // Buscar QR
      console.log("Fetching QR code for:", normalizedInstanceName);
      const qrResponse = await fetch(`${evolutionApiUrl}/instance/connect/${normalizedInstanceName}`, {
        method: "GET",
        headers: {
          apikey: evolutionApiKey,
        },
      });

      console.log("QR response status:", qrResponse.status);

      if (!qrResponse.ok) {
        const errorText = await qrResponse.text();
        console.error("QR fetch error:", errorText);
        throw new Error(`Failed to get QR code: ${errorText}`);
      }

      const qrData = await qrResponse.json();
      console.log("QR Code response keys:", Object.keys(qrData || {}));

      const { qrCodeImage, qrCodeText, mainQr } = extractQr(qrData);

      console.log("DB Instance ID from request:", dbInstanceId);

      if (dbInstanceId) {
        const { error: updateError } = await supabase
          .from("whatsapp_instances")
          .update({
            instance_name: normalizedInstanceName,
            instance_id: createData.instance?.instanceId || createData.instance?.instanceName || normalizedInstanceName,
            qr_code_data: mainQr,
            status: "pending_qr",
            evolution_api_token: evolutionApiKey,
            updated_at: new Date().toISOString(),
          })
          .eq("id", dbInstanceId);

        if (updateError) {
          console.error("Error updating instance:", updateError);
          throw updateError;
        }

        console.log("Instance updated successfully with QR code");
      } else {
        console.error("No DB instance ID provided!");
      }

      return new Response(
        JSON.stringify({
          success: true,
          qrCode: mainQr, // o que o app já usa hoje
          qrCodeImage, // pra <img src>
          qrCodeText, // pra exibir texto, se quiser
          pairingCode: qrData.pairingCode,
          instance: createData.instance,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================================================
    // ACTION: STATUS
    // ============================================================
    if (action === "status") {
      const normalizedInstanceName = normalizeInstanceName(instanceName);
      console.log("Checking status for instance:", normalizedInstanceName);
      console.log("Evolution API URL:", evolutionApiUrl);

      const statusUrl = `${evolutionApiUrl}/instance/connectionState/${normalizedInstanceName}`;
      console.log("Status URL:", statusUrl);

      const statusResponse = await fetch(statusUrl, {
        method: "GET",
        headers: {
          apikey: evolutionApiKey,
        },
      });

      console.log("Status response status:", statusResponse.status);

      if (statusResponse.status === 404) {
        console.log("Instance not found (404), returning disconnected status");

        await supabase
          .from("whatsapp_instances")
          .update({
            status: "disconnected",
            updated_at: new Date().toISOString(),
          })
          .eq("instance_name", normalizedInstanceName);

        return new Response(
          JSON.stringify({
            success: true,
            status: "disconnected",
            message: "Instance does not exist",
          }),
          {
            headers: {
              ...corsHeaders,
              "Content-Type": "application/json",
            },
          },
        );
      }

      if (!statusResponse.ok) {
        const errorText = await statusResponse.text();
        console.error("Status check failed:", {
          status: statusResponse.status,
          statusText: statusResponse.statusText,
          body: errorText,
        });
        throw new Error(`Failed to get status: ${statusResponse.status} - ${errorText}`);
      }

      const statusData = await statusResponse.json();
      console.log("Status data completo:", JSON.stringify(statusData, null, 2));

      let newStatus: "connected" | "pending_qr" | "disconnected" = "pending_qr";

      if (statusData.instance?.state === "open" || statusData.state === "open") {
        newStatus = "connected";
      } else if (statusData.instance?.state === "close" || statusData.state === "close") {
        newStatus = "disconnected";
      }

      console.log("New status determined:", newStatus);

      await supabase
        .from("whatsapp_instances")
        .update({
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq("instance_name", normalizedInstanceName);

      return new Response(JSON.stringify({ success: true, status: newStatus, data: statusData }), {
        headers: {
          ...corsHeaders,
          "Content-Type": "application/json",
        },
      });
    }

    // ============================================================
    // ACTION: CHECK_CONNECTION (verificar conexão com Evolution API)
    // ============================================================
    if (action === "check_connection") {
      const normalizedInstanceName = normalizeInstanceName(instanceName);
      console.log("🔍 Verificando conexão para instância:", normalizedInstanceName);

      try {
        // 1. Verificar status na Evolution API
        const statusUrl = `${evolutionApiUrl}/instance/connectionState/${normalizedInstanceName}`;
        const statusResponse = await fetch(statusUrl, {
          method: "GET",
          headers: {
            apikey: evolutionApiKey,
          },
        });

        let evolutionStatus = "unknown";
        let evolutionConnected = false;

        if (statusResponse.ok) {
          const statusData = await statusResponse.json();
          // Normalizar state para lowercase
          const stateRaw = statusData.instance?.state || statusData.state;
          const state = (stateRaw || "").toString().toLowerCase();
          evolutionStatus = state || "unknown";
          evolutionConnected = state === "open";
          console.log("✅ Evolution API respondeu. Status:", evolutionStatus);
        } else if (statusResponse.status === 404) {
          evolutionStatus = "not_found";
          console.log("⚠️ Instância não existe na Evolution API");
        } else {
          console.error("❌ Erro ao verificar status:", statusResponse.status);
        }

        // 2. Buscar dados do banco incluindo last_webhook_at
        const { data: instanceData, error: dbError } = await supabase
          .from("whatsapp_instances")
          .select("id, instance_name, status, connected_phone, last_webhook_at, updated_at")
          .eq("instance_name", normalizedInstanceName)
          .maybeSingle();

        if (dbError) {
          console.error("❌ Erro ao buscar instância:", dbError);
          throw dbError;
        }

        // Sincronizar status no banco sempre que checar
        if (instanceData && evolutionStatus !== "unknown" && evolutionStatus !== "not_found") {
          let dbStatus: "connected" | "pending_qr" | "disconnected" = "pending_qr";

          if (evolutionStatus === "open") {
            dbStatus = "connected";
          } else if (evolutionStatus === "close" || evolutionStatus === "closed" || evolutionStatus === "disconnect" || evolutionStatus === "disconnected") {
            dbStatus = "disconnected";
          } else {
            // connecting, pairing, qr, etc
            dbStatus = "pending_qr";
          }

          // Só atualiza se mudou
          if (instanceData.status !== dbStatus) {
            const { error: syncError } = await supabase
              .from("whatsapp_instances")
              .update({
                status: dbStatus,
                updated_at: new Date().toISOString(),
              })
              .eq("id", instanceData.id);

            if (syncError) {
              console.error("❌ Erro ao sincronizar status com Evolution:", syncError);
            } else {
              console.log("✅ Status sincronizado com Evolution:", dbStatus);
            }
          }
        }

        // Calcular tempo desde último webhook
        let lastWebhookMinutesAgo: number | null = null;
        if (instanceData?.last_webhook_at) {
          const lastWebhook = new Date(instanceData.last_webhook_at);
          const now = new Date();
          lastWebhookMinutesAgo = Math.floor((now.getTime() - lastWebhook.getTime()) / 60000);
        }

        // Detectar problemas
        const issues: string[] = [];
        
        if (evolutionStatus === "not_found") {
          issues.push("Instância não existe na Evolution API. Recrie a conexão.");
        } else if (!evolutionConnected && instanceData?.status === "connected") {
          issues.push("Banco diz conectado mas Evolution diz desconectado. Sincronizando...");
          // Atualizar banco para refletir status real
          await supabase
            .from("whatsapp_instances")
            .update({ status: "disconnected", updated_at: new Date().toISOString() })
            .eq("instance_name", normalizedInstanceName);
        }

        if (lastWebhookMinutesAgo !== null && lastWebhookMinutesAgo > 30 && evolutionConnected) {
          issues.push(`Nenhum webhook recebido há ${lastWebhookMinutesAgo} minutos. Verifique se há atividade no WhatsApp.`);
        }

        return new Response(
          JSON.stringify({
            success: true,
            evolution: {
              status: evolutionStatus,
              connected: evolutionConnected,
            },
            database: {
              status: instanceData?.status || "not_found",
              connected_phone: instanceData?.connected_phone || null,
              last_webhook_at: instanceData?.last_webhook_at || null,
              last_webhook_minutes_ago: lastWebhookMinutesAgo,
            },
            issues,
            healthy: issues.length === 0 && evolutionConnected,
          }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      } catch (error: any) {
        console.error("❌ Erro ao verificar conexão:", error);
        return new Response(
          JSON.stringify({ success: false, error: error.message }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 }
        );
      }
    }

    // ============================================================
    // ACTION: DELETE
    // ============================================================
    if (action === "delete") {
      console.log("🗑️ Deletando instância:", instanceName);
      
      const normalizedInstanceName = normalizeInstanceName(instanceName);
      console.log("🗑️ Nome normalizado:", normalizedInstanceName);
      
      // Array de nomes para tentar (original e normalizado)
      const namesToTry = [instanceName, normalizedInstanceName];
      
      // Tentar logout primeiro (ambos os nomes)
      for (const name of namesToTry) {
        try {
          console.log(`🚪 Tentando logout para: ${name}`);
          const logoutUrl = `${evolutionApiUrl}/instance/logout/${name}`;
          const logoutResponse = await fetch(logoutUrl, {
            method: 'DELETE',
            headers: {
              'apikey': evolutionApiKey,
            },
          });
          console.log(`🚪 Resposta logout para ${name}:`, logoutResponse.status);
          await new Promise(resolve => setTimeout(resolve, 1000));
        } catch (error) {
          console.log(`⚠️ Logout falhou para ${name}:`, error);
        }
      }
      
      // Tentar deletar da Evolution API (ambos os nomes)
      for (const name of namesToTry) {
        try {
          console.log(`🗑️ Tentando deletar: ${name}`);
          const deleteUrl = `${evolutionApiUrl}/instance/delete/${name}`;
          const deleteResponse = await fetch(deleteUrl, {
            method: 'DELETE',
            headers: {
              'apikey': evolutionApiKey,
            },
          });
          console.log(`🗑️ Resposta delete para ${name}:`, deleteResponse.status);
          await new Promise(resolve => setTimeout(resolve, 1000));
        } catch (error) {
          console.log(`⚠️ Delete falhou para ${name}:`, error);
        }
      }

      // Deletar do banco (ambos os nomes)
      for (const name of namesToTry) {
        const { error: dbError } = await supabase
          .from('whatsapp_instances')
          .delete()
          .eq('instance_name', name);

        if (dbError) {
          console.error(`❌ Erro ao deletar ${name} do banco:`, dbError);
        } else {
          console.log(`✅ ${name} deletado do banco`);
        }
      }

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 }
      );
    }

    // ============================================================
    // ACTION: SEND_MESSAGE (enviar mensagem via Evolution API)
    // ============================================================
    if (action === "send_message") {
      const { phone, text, leadId, accountId } = body;

      console.log("📤 Enviando mensagem WhatsApp");
      console.log("📞 Telefone:", phone);
      console.log("💬 Mensagem:", text?.substring(0, 50) + "...");
      console.log("👤 Lead ID:", leadId);
      console.log("🏢 Account ID:", accountId);

      if (!phone || !text || !accountId) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "phone, text and accountId are required" 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400 
          }
        );
      }

      // 1. Buscar instância WhatsApp conectada para esta account
      const { data: instanceData, error: instanceError } = await supabase
        .from("whatsapp_instances")
        .select("instance_name, status")
        .eq("account_id", accountId)
        .eq("status", "connected")
        .single();

      if (instanceError || !instanceData) {
        console.error("❌ Nenhuma instância conectada para esta conta:", instanceError);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "Nenhuma instância WhatsApp conectada para esta conta" 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400 
          }
        );
      }

      const normalizedInstanceName = normalizeInstanceName(instanceData.instance_name);
      console.log("📱 Instância encontrada:", normalizedInstanceName);

      // 2. Formatar numero (remover caracteres especiais, garantir formato)
      const formattedPhone = phone.replace(/\D/g, "");
      console.log("📞 Telefone formatado:", formattedPhone);

      // 3. Enviar para Evolution API
      const sendUrl = `${evolutionApiUrl}/message/sendText/${normalizedInstanceName}`;
      console.log("🌐 URL de envio:", sendUrl);

      const evoResponse = await fetch(sendUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evolutionApiKey,
        },
        body: JSON.stringify({
          number: formattedPhone,
          text: text,
        }),
      });

      const evoBody = await evoResponse.text();
      console.log("📬 Evolution response status:", evoResponse.status);
      console.log("📬 Evolution response body:", evoBody);

      if (!evoResponse.ok) {
        console.error("❌ Erro ao enviar mensagem:", evoResponse.status, evoBody);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "Erro ao enviar mensagem via Evolution API",
            details: evoBody 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 500 
          }
        );
      }

      // 4. Salvar mensagem enviada no banco (lead_interactions)
      if (leadId) {
        const { error: insertError } = await supabase
          .from("lead_interactions")
          .insert({
            lead_id: leadId,
            account_id: accountId,
            message: text,
            direction: "out",
            canal: "whatsapp",
            origem: "crm",
            is_follow_up: body.isFollowUp || false,
          });

        if (insertError) {
          console.error("⚠️ Erro ao salvar mensagem no banco:", insertError);
          // Nao retornar erro pois a mensagem foi enviada com sucesso
        } else {
          console.log("✅ Mensagem salva no banco");
        }
      }

      console.log("✅ Mensagem enviada com sucesso!");

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "Mensagem enviada com sucesso" 
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ============================================================
    // ACTION: SEND_AUDIO (enviar áudio via Evolution API)
    // ============================================================
    if (action === "send_audio") {
      const { phone, audioBase64, leadId, accountId } = body;

      console.log("🎵 Enviando áudio WhatsApp");
      console.log("📞 Telefone:", phone);
      console.log("👤 Lead ID:", leadId);
      console.log("🏢 Account ID:", accountId);

      if (!phone || !audioBase64 || !accountId) {
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "phone, audioBase64 and accountId are required" 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400 
          }
        );
      }

      // 1. Buscar instância WhatsApp conectada para esta account
      const { data: instanceData, error: instanceError } = await supabase
        .from("whatsapp_instances")
        .select("instance_name, status")
        .eq("account_id", accountId)
        .eq("status", "connected")
        .single();

      if (instanceError || !instanceData) {
        console.error("❌ Nenhuma instância conectada para esta conta:", instanceError);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "Nenhuma instância WhatsApp conectada para esta conta" 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 400 
          }
        );
      }

      const normalizedInstanceName = normalizeInstanceName(instanceData.instance_name);
      console.log("📱 Instância encontrada:", normalizedInstanceName);

      // 2. Formatar número
      const formattedPhone = phone.replace(/\D/g, "");
      console.log("📞 Telefone formatado:", formattedPhone);

      // 3. Salvar áudio no Storage para ter URL permanente
      let audioUrl: string | null = null;
      try {
        // Converter base64 para Uint8Array
        const binaryString = atob(audioBase64);
        const bytes = new Uint8Array(binaryString.length);
        for (let i = 0; i < binaryString.length; i++) {
          bytes[i] = binaryString.charCodeAt(i);
        }

        const fileName = `${accountId}/${Date.now()}_audio_sent.webm`;
        
        const { data: uploadData, error: uploadError } = await supabase
          .storage
          .from('whatsapp-media')
          .upload(fileName, bytes, {
            contentType: 'audio/webm',
            upsert: false
          });

        if (!uploadError && uploadData) {
          const { data: publicUrl } = supabase
            .storage
            .from('whatsapp-media')
            .getPublicUrl(fileName);
          
          audioUrl = publicUrl.publicUrl;
          console.log("✅ Áudio salvo no Storage:", audioUrl);
        } else {
          console.error("⚠️ Erro ao salvar áudio no Storage:", uploadError);
        }
      } catch (storageError) {
        console.error("⚠️ Erro ao processar upload do áudio:", storageError);
      }

      // 4. Enviar para Evolution API
      const sendUrl = `${evolutionApiUrl}/message/sendWhatsAppAudio/${normalizedInstanceName}`;
      console.log("🌐 URL de envio:", sendUrl);

      const evoResponse = await fetch(sendUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: evolutionApiKey,
        },
        body: JSON.stringify({
          number: formattedPhone,
          audio: audioBase64,
          encoding: true,
        }),
      });

      const evoBody = await evoResponse.text();
      console.log("📬 Evolution response status:", evoResponse.status);
      console.log("📬 Evolution response body:", evoBody);

      if (!evoResponse.ok) {
        console.error("❌ Erro ao enviar áudio:", evoResponse.status, evoBody);
        return new Response(
          JSON.stringify({ 
            success: false, 
            error: "Erro ao enviar áudio via Evolution API",
            details: evoBody 
          }),
          { 
            headers: { ...corsHeaders, "Content-Type": "application/json" },
            status: 500 
          }
        );
      }

      // 5. Salvar mensagem enviada no banco (lead_interactions)
      if (leadId) {
        const { error: insertError } = await supabase
          .from("lead_interactions")
          .insert({
            lead_id: leadId,
            account_id: accountId,
            message: "🎵 Mensagem de voz",
            direction: "out",
            canal: "whatsapp",
            origem: "crm",
            media_type: "audio",
            media_url: audioUrl,
            is_follow_up: body.isFollowUp || false,
          });

        if (insertError) {
          console.error("⚠️ Erro ao salvar áudio no banco:", insertError);
        } else {
          console.log("✅ Áudio salvo no banco");
        }
      }

      console.log("✅ Áudio enviado com sucesso!");

      return new Response(
        JSON.stringify({ 
          success: true, 
          message: "Áudio enviado com sucesso",
          audioUrl 
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // ============================================================
    // ACTION INVÁLIDA
    // ============================================================
    return new Response(JSON.stringify({ error: "Invalid action" }), {
      status: 400,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  } catch (error) {
    console.error("Error in whatsapp-evolution function:", error);
    const errorMessage = error instanceof Error ? error.message : "Unknown error";
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: {
        ...corsHeaders,
        "Content-Type": "application/json",
      },
    });
  }
});
