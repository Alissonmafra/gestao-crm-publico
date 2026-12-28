import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

const GOOGLE_CLIENT_ID = Deno.env.get("GOOGLE_CLIENT_ID")!;
const GOOGLE_CLIENT_SECRET = Deno.env.get("GOOGLE_CLIENT_SECRET")!;
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

serve(async (req) => {
  // Handle CORS preflight requests
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const action = url.searchParams.get("action");

  try {
    // Action: Get authorization URL
    if (action === "get-auth-url") {
      const accountId = url.searchParams.get("account_id");
      const redirectUri = url.searchParams.get("redirect_uri") || `${SUPABASE_URL}/functions/v1/google-calendar-auth`;
      
      if (!accountId) {
        return new Response(
          JSON.stringify({ error: "account_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const scopes = [
        "https://www.googleapis.com/auth/calendar",
        "https://www.googleapis.com/auth/calendar.events",
      ].join(" ");

      const state = btoa(JSON.stringify({ account_id: accountId, redirect_uri: redirectUri }));
      
      const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
        `client_id=${encodeURIComponent(GOOGLE_CLIENT_ID)}` +
        `&redirect_uri=${encodeURIComponent(`${SUPABASE_URL}/functions/v1/google-calendar-auth`)}` +
        `&response_type=code` +
        `&scope=${encodeURIComponent(scopes)}` +
        `&access_type=offline` +
        `&prompt=consent` +
        `&state=${encodeURIComponent(state)}`;

      console.log("Generated auth URL for account:", accountId);

      return new Response(
        JSON.stringify({ url: authUrl }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Handle OAuth callback (code exchange)
    const code = url.searchParams.get("code");
    const stateParam = url.searchParams.get("state");
    const error = url.searchParams.get("error");

    if (error) {
      console.error("OAuth error:", error);
      return new Response(
        `<html><body><script>window.close(); window.opener?.postMessage({ type: 'google-calendar-error', error: '${error}' }, '*');</script><p>Erro na autenticação: ${error}. Você pode fechar esta janela.</p></body></html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    if (code && stateParam) {
      console.log("Processing OAuth callback with code");
      
      let stateData;
      try {
        stateData = JSON.parse(atob(stateParam));
      } catch {
        return new Response(
          `<html><body><p>Estado inválido. Tente novamente.</p></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      const { account_id, redirect_uri } = stateData;

      // Exchange code for tokens
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          code,
          grant_type: "authorization_code",
          redirect_uri: `${SUPABASE_URL}/functions/v1/google-calendar-auth`,
        }),
      });

      const tokenData = await tokenResponse.json();
      
      if (tokenData.error) {
        console.error("Token exchange error:", tokenData);
        return new Response(
          `<html><body><script>window.close(); window.opener?.postMessage({ type: 'google-calendar-error', error: '${tokenData.error}' }, '*');</script><p>Erro ao trocar token: ${tokenData.error}. Você pode fechar esta janela.</p></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      console.log("Token exchange successful");

      // Save tokens to database
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

      const expiresAt = new Date(Date.now() + tokenData.expires_in * 1000).toISOString();

      const { error: upsertError } = await supabase
        .from("google_calendar_connections")
        .upsert({
          account_id,
          user_id: account_id, // Using account_id as user_id since we don't have auth context here
          access_token: tokenData.access_token,
          refresh_token: tokenData.refresh_token,
          token_expires_at: expiresAt,
          is_active: true,
          calendar_id: "primary", // Default to primary calendar
        }, { onConflict: "account_id" });

      if (upsertError) {
        console.error("Database upsert error:", upsertError);
        return new Response(
          `<html><body><script>window.close(); window.opener?.postMessage({ type: 'google-calendar-error', error: 'database_error' }, '*');</script><p>Erro ao salvar tokens. Você pode fechar esta janela.</p></body></html>`,
          { headers: { "Content-Type": "text/html" } }
        );
      }

      console.log("Tokens saved successfully for account:", account_id);

      // Return success page that closes the popup
      return new Response(
        `<html><body><script>
          window.opener?.postMessage({ type: 'google-calendar-success' }, '*');
          setTimeout(() => window.close(), 1000);
        </script><p>✅ Google Calendar conectado com sucesso! Esta janela fechará automaticamente.</p></body></html>`,
        { headers: { "Content-Type": "text/html" } }
      );
    }

    // Action: Disconnect
    if (action === "disconnect") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      
      const body = await req.json();
      const { account_id } = body;

      if (!account_id) {
        return new Response(
          JSON.stringify({ error: "account_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const { error: deleteError } = await supabase
        .from("google_calendar_connections")
        .delete()
        .eq("account_id", account_id);

      if (deleteError) {
        console.error("Delete error:", deleteError);
        return new Response(
          JSON.stringify({ error: "Failed to disconnect" }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      console.log("Disconnected Google Calendar for account:", account_id);

      return new Response(
        JSON.stringify({ success: true }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Action: Check connection status
    if (action === "status") {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) {
        return new Response(
          JSON.stringify({ error: "Unauthorized" }),
          { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const accountId = url.searchParams.get("account_id");
      if (!accountId) {
        return new Response(
          JSON.stringify({ error: "account_id is required" }),
          { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      
      const { data, error: fetchError } = await supabase
        .from("google_calendar_connections")
        .select("*")
        .eq("account_id", accountId)
        .eq("is_active", true)
        .maybeSingle();

      if (fetchError) {
        console.error("Fetch error:", fetchError);
        return new Response(
          JSON.stringify({ connected: false }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({ connected: !!data, connection: data }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    return new Response(
      JSON.stringify({ error: "Invalid action" }),
      { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );

  } catch (error: unknown) {
    console.error("Error in google-calendar-auth:", error);
    const message = error instanceof Error ? error.message : "Unknown error";
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
