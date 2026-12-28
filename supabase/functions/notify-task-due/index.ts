import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PUBLIC_APP_URL = "https://gestao.example.com";
const MIN_INTERVAL_SECONDS = 180;

function onlyDigits(s: string): string { return (s || "").replace(/\D/g, ""); }
function fmtDate(iso: string | null): string {
  if (!iso) return "sem data";
  try { return new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" }); } catch { return "sem data"; }
}

async function nextSlot(supabase: any, instanceName: string, cursor: Map<string, number>): Promise<string> {
  const now = Date.now();
  let last = cursor.get(instanceName) || 0;
  if (!last) {
    const { data } = await supabase
      .from("whatsapp_send_queue")
      .select("scheduled_at")
      .eq("instance_name", instanceName)
      .in("status", ["pending", "sent"])
      .order("scheduled_at", { ascending: false })
      .limit(1).maybeSingle();
    last = data?.scheduled_at ? new Date(data.scheduled_at).getTime() : 0;
  }
  const next = Math.max(now, last + MIN_INTERVAL_SECONDS * 1000);
  cursor.set(instanceName, next);
  return new Date(next).toISOString();
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );
    const today = new Date().toISOString().slice(0, 10);
    const dow = new Date(today + "T00:00:00").getDay(); // 0=dom
    const endOfWeek = new Date(today + "T00:00:00");
    endOfWeek.setDate(endOfWeek.getDate() + (7 - dow));
    const endOfWeekISO = endOfWeek.toISOString().slice(0, 10);

    const { data: tasks } = await supabase
      .from("agency_tasks")
      .select("id, title, due_date, assigned_to_staff_id, account_id, status")
      .neq("status", "concluido")
      .not("assigned_to_staff_id", "is", null)
      .not("due_date", "is", null)
      .lte("due_date", endOfWeekISO);

    if (!tasks || tasks.length === 0) {
      return new Response(JSON.stringify({ queued: 0, skipped: "no_tasks" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const byStaff = new Map<string, typeof tasks>();
    for (const t of tasks) {
      const sid = t.assigned_to_staff_id!;
      if (!byStaff.has(sid)) byStaff.set(sid, []);
      byStaff.get(sid)!.push(t);
    }

    const cursor = new Map<string, number>();
    let queued = 0;

    for (const [staffId, items] of byStaff.entries()) {
      const { data: staff } = await supabase
        .from("agency_staff")
        .select("id, name, user_id, whatsapp_phone, notify_whatsapp, is_active")
        .eq("id", staffId).maybeSingle();
      if (!staff || staff.is_active === false || staff.notify_whatsapp === false) continue;
      const phone = onlyDigits(staff.whatsapp_phone || "");
      if (!phone || phone.length < 10) continue;

      // Pick instance
      let instanceName: string | null = null;
      const firstAccount = items[0].account_id;
      if (firstAccount) {
        const { data: instAcc } = await supabase
          .from("whatsapp_instances").select("instance_name")
          .eq("account_id", firstAccount).eq("is_agent_instance", true)
          .limit(1).maybeSingle();
        if (instAcc?.instance_name) instanceName = instAcc.instance_name;
      }
      if (!instanceName) {
        const { data: anyInst } = await supabase
          .from("whatsapp_instances").select("instance_name")
          .eq("is_agent_instance", true).limit(1).maybeSingle();
        if (anyInst?.instance_name) instanceName = anyInst.instance_name;
      }
      if (!instanceName) continue;

      const overdueItems = items.filter(t => t.due_date! < today);
      const todayItems = items.filter(t => t.due_date === today);
      const weekItems = items.filter(t => t.due_date! > today && t.due_date! <= endOfWeekISO);

      const lines: string[] = [`Olá ${staff.name?.split(" ")[0] || ""}! 👋\n\nVocê tem ${items.length} tarefa(s) pendente(s):\n`];
      if (overdueItems.length > 0) {
        lines.push(`🚨 *Atrasadas (${overdueItems.length}):*`);
        overdueItems.slice(0, 10).forEach(t => lines.push(`• ${t.title} — venceu ${fmtDate(t.due_date)}`));
        if (overdueItems.length > 10) lines.push(`... e mais ${overdueItems.length - 10}`);
        lines.push("");
      }
      if (todayItems.length > 0) {
        lines.push(`⏰ *Vencem hoje (${todayItems.length}):*`);
        todayItems.slice(0, 10).forEach(t => lines.push(`• ${t.title}`));
        if (todayItems.length > 10) lines.push(`... e mais ${todayItems.length - 10}`);
        lines.push("");
      }
      if (weekItems.length > 0) {
        lines.push(`📅 *Vencem essa semana (${weekItems.length}):*`);
        weekItems.slice(0, 10).forEach(t => lines.push(`• ${t.title} — vence ${fmtDate(t.due_date)}`));
        if (weekItems.length > 10) lines.push(`... e mais ${weekItems.length - 10}`);
        lines.push("");
      }
      lines.push(`👉 ${PUBLIC_APP_URL}/admin/tarefas`);

      const scheduledAt = await nextSlot(supabase, instanceName, cursor);
      const { error } = await supabase.from("whatsapp_send_queue").insert({
        instance_name: instanceName,
        phone,
        message: lines.join("\n"),
        task_id: items[0].id,
        event_type: "due_digest",
        recipient_user_id: staff.user_id || null,
        status: "pending",
        scheduled_at: scheduledAt,
      });
      if (!error) queued++;
    }

    return new Response(JSON.stringify({ queued }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("notify-task-due error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
