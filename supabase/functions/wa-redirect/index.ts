import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

function generateCode(len = 8): string {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

function htmlRedirect(url: string): string {
  const safe = url.replace(/"/g, "&quot;");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=${safe}"><title>Redirecionando…</title></head><body><script>window.location.replace("${safe}");</script><p>Abrindo WhatsApp… <a href="${safe}">clique aqui se não for redirecionado</a>.</p></body></html>`;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const url = new URL(req.url);
    // Slug pode vir como ?slug=xxx OU como último segmento do path /wa-redirect/<slug>
    let slug = url.searchParams.get("slug");
    if (!slug) {
      const parts = url.pathname.split("/").filter(Boolean);
      slug = parts[parts.length - 1] || null;
      if (slug === "wa-redirect") slug = null;
    }
    if (!slug) {
      return new Response("Missing slug", { status: 400, headers: corsHeaders });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: link } = await supabase
      .from("wa_tracking_links")
      .select("id, account_id, destination_phone, default_message, is_active")
      .eq("slug", slug)
      .maybeSingle();

    if (!link || !link.is_active) {
      return new Response("Link not found", { status: 404, headers: corsHeaders });
    }

    // Gerar código único (até 5 tentativas)
    let code = "";
    for (let i = 0; i < 5; i++) {
      const c = generateCode(8);
      const { data: existing } = await supabase
        .from("wa_tracking_clicks")
        .select("id")
        .eq("code", c)
        .maybeSingle();
      if (!existing) { code = c; break; }
    }
    if (!code) code = generateCode(10);

    const utm_source = url.searchParams.get("utm_source");
    const utm_medium = url.searchParams.get("utm_medium");
    const utm_campaign = url.searchParams.get("utm_campaign");
    const utm_content = url.searchParams.get("utm_content");
    const utm_term = url.searchParams.get("utm_term");
    const gclid = url.searchParams.get("gclid");
    const fbclid = url.searchParams.get("fbclid");
    const referrer = req.headers.get("referer");
    const ua = req.headers.get("user-agent");
    const ip = req.headers.get("x-forwarded-for") || req.headers.get("cf-connecting-ip");

    await supabase.from("wa_tracking_clicks").insert({
      code,
      link_id: link.id,
      account_id: link.account_id,
      utm_source, utm_medium, utm_campaign, utm_content, utm_term,
      gclid, fbclid,
      referrer, user_agent: ua, ip,
    });

    const baseMessage = (link.default_message || "Olá, tenho interesse").trim();
    const finalMessage = `${baseMessage} [ref:${code}]`;
    const phone = String(link.destination_phone).replace(/\D/g, "");
    const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(finalMessage)}`;

    return new Response(htmlRedirect(waUrl), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (e) {
    console.error("wa-redirect error:", e);
    return new Response("Internal error", { status: 500, headers: corsHeaders });
  }
});
