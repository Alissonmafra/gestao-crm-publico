import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: userData } = await admin.auth.getUser(token);
    const user = userData?.user;
    if (!user) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const accountId = typeof body?.account_id === "string" ? body.account_id : "";
    if (!accountId || !/^[0-9a-f-]{36}$/i.test(accountId)) {
      return new Response(JSON.stringify({ error: "account_id inválido" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Autorização: apenas dono/admin da agência ou admin global
    const { data: staff } = await admin
      .from("agency_staff")
      .select("role, is_active")
      .eq("user_id", user.id)
      .maybeSingle();
    const { data: roles } = await admin
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id);
    const isGlobalAdmin = (roles || []).some((r: any) => r.role === "admin");
    const isOwnerAdmin = !!staff?.is_active && ["owner", "admin"].includes(staff?.role || "");
    if (!isGlobalAdmin && !isOwnerAdmin) {
      return new Response(JSON.stringify({ error: "Sem permissão" }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const nowISO = new Date().toISOString();

    // 1) Cartões abertos → concluído
    const { data: openTasks } = await admin
      .from("agency_tasks")
      .select("id")
      .eq("account_id", accountId)
      .neq("status", "concluido");
    const taskIds = (openTasks || []).map((t: any) => t.id);

    if (taskIds.length) {
      const { error: upErr } = await admin
        .from("agency_tasks")
        .update({ status: "concluido", completed_at: nowISO, completed_by: user.id })
        .in("id", taskIds);
      if (upErr) throw upErr;

      // 3) Cancela lembretes de WhatsApp pendentes desses cartões
      await admin
        .from("whatsapp_send_queue")
        .delete()
        .eq("status", "pending")
        .in("task_id", taskIds);
    }

    // 2) Desativa recorrências do cliente
    const { data: disabledSeries } = await admin
      .from("agency_task_series")
      .update({ active: false })
      .eq("account_id", accountId)
      .eq("active", true)
      .select("id");
    const seriesCount = disabledSeries?.length ?? 0;


    return new Response(
      JSON.stringify({ closed: taskIds.length, series_disabled: seriesCount ?? 0 }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error: any) {
    console.error("close-client-tasks error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Erro inesperado" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
