import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const PUBLIC_APP_URL = "https://gestao.example.com";
const MIN_INTERVAL_SECONDS = 180;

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

    const { data: messages, error: msgErr } = await supabase
      .from("chat_messages")
      .select("id, conversation_id, sender_user_id, sender_name, body, created_at, attachment_name, attachment_mime")
      .is("wa_notified_at", null)
      .order("created_at", { ascending: true })
      .limit(300);
    if (msgErr) throw msgErr;

    if (!messages || messages.length === 0) {
      return new Response(JSON.stringify({ queued: 0, skip: "no_messages" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const conversationIds = Array.from(new Set(messages.map((m: any) => m.conversation_id)));
    const [{ data: conversations }, { data: participants }] = await Promise.all([
      supabase.from("chat_conversations").select("id, kind, name").in("id", conversationIds),
      supabase.from("chat_participants").select("conversation_id, user_id").in("conversation_id", conversationIds),
    ]);

    const userIds = Array.from(new Set((participants || []).map((p: any) => p.user_id)));
    const { data: staff } = await supabase
      .from("agency_staff")
      .select("user_id, name, whatsapp_phone, notify_whatsapp, is_active")
      .in("user_id", userIds);

    const staffByUser = new Map((staff || []).map((s: any) => [s.user_id, s]));
    const convById = new Map((conversations || []).map((c: any) => [c.id, c]));

    // Instância do agente para o disparo
    const { data: inst } = await supabase
      .from("whatsapp_instances")
      .select("instance_name")
      .eq("is_agent_instance", true)
      .limit(1)
      .maybeSingle();
    const instanceName = inst?.instance_name;

    if (!instanceName) {
      return new Response(JSON.stringify({ queued: 0, skip: "no_agent_instance" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const titleFor = (conversationId: string, recipientUserId: string) => {
      const conv = convById.get(conversationId);
      if (!conv) return "conversa";
      if (conv.kind === "channel") return conv.name || "canal";
      const other = (participants || []).find(
        (p: any) => p.conversation_id === conversationId && p.user_id !== recipientUserId,
      );
      const s = other ? staffByUser.get(other.user_id) : null;
      return s?.name ? `conversa com ${s.name}` : "conversa privada";
    };

    // Agrupa por destinatário
    const perRecipient = new Map<string, any[]>();
    for (const p of participants || []) {
      const s = staffByUser.get(p.user_id);
      if (!s || s.is_active === false || s.notify_whatsapp === false) continue;
      const phone = onlyDigits(s.whatsapp_phone || "");
      if (!phone || phone.length < 10) continue;
      const mine = messages.filter(
        (m: any) => m.conversation_id === p.conversation_id && m.sender_user_id !== p.user_id,
      );
      if (mine.length === 0) continue;
      const list = perRecipient.get(p.user_id) || [];
      perRecipient.set(p.user_id, [...list, ...mine]);
    }

    let queued = 0;

    for (const [recipientUserId, msgs] of perRecipient.entries()) {
      const s = staffByUser.get(recipientUserId);
      const phone = onlyDigits(s?.whatsapp_phone || "");
      if (!phone) continue;

      const byConv = new Map<string, any[]>();
      msgs.forEach((m: any) => {
        const list = byConv.get(m.conversation_id) || [];
        list.push(m);
        byConv.set(m.conversation_id, list);
      });

      const bodyLabel = (m: any) => {
        const text = String(m.body || "").trim();
        if (text) return text;
        if (!m.attachment_name) return "";
        return String(m.attachment_mime || "").startsWith("image/")
          ? "[imagem]"
          : `[arquivo: ${m.attachment_name}]`;
      };

      const lines: string[] = [];
      for (const [convId, list] of byConv.entries()) {
        const title = titleFor(convId, recipientUserId);
        const last = list[list.length - 1];
        const extra = list.length > 1 ? ` (+${list.length - 1} mensagem${list.length - 1 === 1 ? "" : "s"})` : "";
        lines.push(`💬 *${title}*\n${last.sender_name || "Alguém"}: ${bodyLabel(last).slice(0, 200)}${extra}`);
      }

      const message = `💬 *Chat da Equipe — mensagens novas*\n\n${lines.join("\n\n")}\n\n${PUBLIC_APP_URL}/admin/chat`;
      const scheduledAt = await nextSlot(supabase, instanceName);

      const { error: qErr } = await supabase.from("whatsapp_send_queue").insert({
        instance_name: instanceName,
        phone,
        message,
        event_type: "team_chat",
        recipient_user_id: recipientUserId,
        status: "pending",
        scheduled_at: scheduledAt,
      });
      if (qErr) {
        console.error("Falha ao enfileirar aviso do chat:", qErr);
        continue;
      }
      queued++;
    }

    const { error: markErr } = await supabase
      .from("chat_messages")
      .update({ wa_notified_at: new Date().toISOString() })
      .in("id", messages.map((m: any) => m.id));
    if (markErr) console.error("Falha ao marcar mensagens avisadas:", markErr);

    return new Response(JSON.stringify({ queued, messages: messages.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("chat-wa-notify error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
