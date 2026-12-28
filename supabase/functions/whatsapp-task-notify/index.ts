import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PUBLIC_APP_URL = "https://gestao.example.com";
const MIN_INTERVAL_SECONDS = 180;

function fmtDate(iso: string | null): string {
  if (!iso) return "sem data";
  try {
    return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
  } catch {
    return "sem data";
  }
}

function onlyDigits(s: string): string {
  return (s || "").replace(/\D/g, "");
}

async function nextSlot(supabase: any, instanceName: string): Promise<string> {
  const { data } = await supabase
    .from("whatsapp_send_queue")
    .select("scheduled_at")
    .eq("instance_name", instanceName)
    .in("status", ["pending", "sent"])
    .order("scheduled_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const now = Date.now();
  const last = data?.scheduled_at ? new Date(data.scheduled_at).getTime() : 0;
  const next = Math.max(now, last + MIN_INTERVAL_SECONDS * 1000);
  return new Date(next).toISOString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const body = await req.json();
    const mode: string = body.mode || "new_task";
    const taskId: string | undefined = body.task_id;

    if (!taskId) {
      return new Response(JSON.stringify({ error: "task_id obrigatório" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: task } = await supabase
      .from("agency_tasks")
      .select("id, title, due_date, assigned_to_staff_id, account_id")
      .eq("id", taskId)
      .maybeSingle();

    if (!task) {
      return new Response(JSON.stringify({ skip: "task_not_found" }), { headers: corsHeaders });
    }
    if (!task.assigned_to_staff_id) {
      return new Response(JSON.stringify({ skip: "no_assignee" }), { headers: corsHeaders });
    }

    const { data: staff } = await supabase
      .from("agency_staff")
      .select("id, name, user_id, whatsapp_phone, notify_whatsapp, is_active")
      .eq("id", task.assigned_to_staff_id)
      .maybeSingle();

    if (!staff || staff.is_active === false) {
      return new Response(JSON.stringify({ skip: "staff_inactive" }), { headers: corsHeaders });
    }
    if (staff.notify_whatsapp === false) {
      return new Response(JSON.stringify({ skip: "opt_out" }), { headers: corsHeaders });
    }

    const phone = onlyDigits(staff.whatsapp_phone || "");
    if (!phone || phone.length < 10) {
      return new Response(JSON.stringify({ skip: "no_phone" }), { headers: corsHeaders });
    }

    // Buscar nome do cliente (se vinculado a uma conta)
    let clientName: string | null = null;
    if (task.account_id) {
      const { data: client } = await supabase
        .from("agency_clients")
        .select("name")
        .eq("account_id", task.account_id)
        .maybeSingle();
      if (client?.name) {
        clientName = client.name;
      } else {
        const { data: acc } = await supabase
          .from("accounts")
          .select("name")
          .eq("id", task.account_id)
          .maybeSingle();
        if (acc?.name) clientName = acc.name;
      }
    }

    // Pick agent instance: prefer account's agent instance, fall back to any
    let instanceName: string | null = null;
    if (task.account_id) {
      const { data: instAcc } = await supabase
        .from("whatsapp_instances")
        .select("instance_name")
        .eq("account_id", task.account_id)
        .eq("is_agent_instance", true)
        .limit(1)
        .maybeSingle();
      if (instAcc?.instance_name) instanceName = instAcc.instance_name;
    }
    if (!instanceName) {
      const { data: anyInst } = await supabase
        .from("whatsapp_instances")
        .select("instance_name")
        .eq("is_agent_instance", true)
        .limit(1)
        .maybeSingle();
      if (anyInst?.instance_name) instanceName = anyInst.instance_name;
    }
    if (!instanceName) {
      return new Response(JSON.stringify({ skip: "no_agent_instance" }), { headers: corsHeaders });
    }

    const link = `${PUBLIC_APP_URL}/admin/tarefas?task=${task.id}`;
    const clientLine = clientName ? `👤 Cliente: ${clientName}\n` : "";
    let message = "";
    let eventType = mode;

    switch (mode) {
      case "due_today":
        message = `⏰ *Tarefa vence hoje*\n\n📋 ${task.title}\n${clientLine}\n${link}`;
        break;
      case "overdue":
        message = `🚨 *Tarefa vencida*\n\n📋 ${task.title}\n${clientLine}📅 Vencia em: ${fmtDate(task.due_date)}\n\n${link}`;
        break;
      case "new_task":
      case "created":
      default:
        eventType = "created";
        message = `📋 *Nova tarefa atribuída a você*\n\n${task.title}\n${clientLine}📅 Vence: ${fmtDate(task.due_date)}\n\n${link}`;
        break;
    }

    const scheduledAt = await nextSlot(supabase, instanceName);

    const { error: qErr } = await supabase.from("whatsapp_send_queue").insert({
      instance_name: instanceName,
      phone,
      message,
      task_id: task.id,
      event_type: eventType,
      recipient_user_id: staff.user_id || null,
      status: "pending",
      scheduled_at: scheduledAt,
    });
    if (qErr) throw qErr;

    return new Response(JSON.stringify({ queued: true, scheduled_at: scheduledAt, mode: eventType }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("whatsapp-task-notify error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
