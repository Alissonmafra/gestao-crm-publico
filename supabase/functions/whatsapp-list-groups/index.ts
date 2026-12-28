import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const { instance_name } = await req.json();
    if (!instance_name) {
      return new Response(JSON.stringify({ error: "instance_name obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: instance } = await supabase
      .from("whatsapp_instances")
      .select("instance_name, status, evolution_api_base_url, evolution_api_token")
      .eq("instance_name", instance_name)
      .eq("status", "connected")
      .maybeSingle();

    if (!instance?.instance_name) {
      return new Response(JSON.stringify({ error: "Instância não encontrada ou não conectada" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let evolutionApiUrl = instance.evolution_api_base_url || Deno.env.get("EVOLUTION_API_URL");
    evolutionApiUrl = evolutionApiUrl?.replace(/\/(manager|api)\/?$/, "") || "";
    const evolutionApiKey = instance.evolution_api_token || Deno.env.get("EVOLUTION_API_KEY");

    if (!evolutionApiUrl || !evolutionApiKey) {
      return new Response(JSON.stringify({ error: "Evolution API não configurada para esta instância" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Usa /chat/findChats (lê do armazenamento local da Evolution) em vez de
    // /group/fetchAllGroups (que força um groupMetadata novo pro WhatsApp a
    // cada grupo, um por um — com muitos grupos isso estoura o rate limit do
    // próprio WhatsApp ("rate-overlimit") e a chamada nem termina a tempo).
    const url = `${evolutionApiUrl}/chat/findChats/${instance.instance_name}`;
    const resp = await fetch(url, {
      method: "POST",
      headers: { apikey: evolutionApiKey, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    if (!resp.ok) {
      const errorText = await resp.text();
      console.error("Evolution API findChats error:", errorText);
      return new Response(JSON.stringify({ error: "Erro ao buscar grupos na Evolution API" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const raw = await resp.json();
    const byJid = new Map<string, { id: string; subject: string }>();
    for (const c of Array.isArray(raw) ? raw : []) {
      if (typeof c?.remoteJid !== "string" || !c.remoteJid.endsWith("@g.us")) continue;
      byJid.set(c.remoteJid, { id: c.remoteJid, subject: (c.pushName as string) || c.remoteJid });
    }
    const groups = Array.from(byJid.values()).sort((a, b) => a.subject.localeCompare(b.subject));

    // Atualiza o cache: substitui tudo que já existia pra essa instância pelo
    // resultado atual da Evolution API (assim grupos removidos/renomeados
    // também refletem no cache, não só os novos).
    await supabase.from("whatsapp_instance_groups").delete().eq("instance_name", instance.instance_name);
    if (groups.length > 0) {
      const rows = groups.map((g) => ({
        instance_name: instance.instance_name,
        group_jid: g.id,
        group_name: g.subject,
      }));
      const { error: cacheErr } = await supabase.from("whatsapp_instance_groups").insert(rows);
      if (cacheErr) console.error("⚠️ Falha ao salvar cache de grupos:", cacheErr);
    }

    return new Response(JSON.stringify({ groups }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("whatsapp-list-groups error:", message);
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
