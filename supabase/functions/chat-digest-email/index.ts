import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendResendEmail } from "../_shared/resend-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SENDER_DOMAIN = "notify.example.com";
const FROM_ADDRESS = "Sua Agência - Chat da Equipe <noreply@example.com>";
const PUBLIC_APP_URL = "https://gestao.example.com";

function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function fmtTime(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", {
    day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) throw new Error("RESEND_API_KEY não configurada");

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Mensagens que ainda não entraram em nenhum resumo
    const { data: messages, error: msgErr } = await supabase
      .from("chat_messages")
      .select("id, conversation_id, sender_user_id, sender_name, body, created_at, attachment_name, attachment_mime")
      .is("email_digest_sent_at", null)
      .order("created_at", { ascending: true })
      .limit(500);
    if (msgErr) throw msgErr;

    if (!messages || messages.length === 0) {
      return new Response(JSON.stringify({ sent: 0, skip: "no_messages" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const conversationIds = Array.from(new Set(messages.map((m: any) => m.conversation_id)));

    const [{ data: conversations }, { data: participants }] = await Promise.all([
      supabase.from("chat_conversations").select("id, kind, name").in("id", conversationIds),
      supabase
        .from("chat_participants")
        .select("conversation_id, user_id, last_read_at")
        .in("conversation_id", conversationIds),
    ]);

    const userIds = Array.from(new Set((participants || []).map((p: any) => p.user_id)));
    const { data: staff } = await supabase
      .from("agency_staff")
      .select("user_id, name, email, is_active")
      .in("user_id", userIds);

    const staffByUser = new Map((staff || []).map((s: any) => [s.user_id, s]));
    const convById = new Map((conversations || []).map((c: any) => [c.id, c]));

    // Título da conversa por destinatário (conversa privada → nome do outro)
    const titleFor = (conversationId: string, recipientUserId: string) => {
      const conv = convById.get(conversationId);
      if (!conv) return "Conversa";
      if (conv.kind === "channel") return conv.name || "Canal";
      const other = (participants || []).find(
        (p: any) => p.conversation_id === conversationId && p.user_id !== recipientUserId,
      );
      const s = other ? staffByUser.get(other.user_id) : null;
      return s?.name ? `Conversa com ${s.name}` : "Conversa privada";
    };

    // Agrupa mensagens por destinatário
    const perRecipient = new Map<string, any[]>();
    for (const p of participants || []) {
      const s = staffByUser.get(p.user_id);
      if (!s || s.is_active === false || !s.email) continue;
      const mine = messages.filter(
        (m: any) =>
          m.conversation_id === p.conversation_id &&
          m.sender_user_id !== p.user_id &&
          (!p.last_read_at || new Date(m.created_at) > new Date(p.last_read_at)),
      );
      if (mine.length === 0) continue;
      const list = perRecipient.get(p.user_id) || [];
      perRecipient.set(p.user_id, [...list, ...mine]);
    }

    const getUnsubscribeToken = async (email: string): Promise<string> => {
      const { data: existing } = await supabase
        .from("email_unsubscribe_tokens")
        .select("token")
        .eq("email", email)
        .maybeSingle();
      if (existing?.token) return existing.token;
      const token = crypto.randomUUID().replace(/-/g, "");
      await supabase.from("email_unsubscribe_tokens").insert({ email, token });
      return token;
    };

    let sent = 0;

    for (const [recipientUserId, msgs] of perRecipient.entries()) {
      const s = staffByUser.get(recipientUserId);
      if (!s?.email) continue;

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

      let blocks = "";
      let textBlocks = "";
      for (const [convId, list] of byConv.entries()) {
        const title = titleFor(convId, recipientUserId);
        blocks += `<h3 style="margin:20px 0 8px;color:#111827;font-size:15px;">${esc(title)}</h3>`;
        textBlocks += `\n${title}\n`;
        for (const m of list) {
          blocks += `<p style="margin:0 0 8px;color:#374151;font-size:14px;"><strong>${esc(m.sender_name || "Alguém")}</strong> <span style="color:#9ca3af;font-size:12px;">${fmtTime(m.created_at)}</span><br/>${esc(bodyLabel(m).slice(0, 1000)).replace(/\n/g, "<br/>")}</p>`;
          textBlocks += `- ${m.sender_name || "Alguém"} (${fmtTime(m.created_at)}): ${bodyLabel(m).slice(0, 1000)}\n`;
        }
      }

      const subject = `[Chat da Equipe] ${msgs.length} mensagem${msgs.length === 1 ? "" : "s"} nova${msgs.length === 1 ? "" : "s"}`;
      const html = `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:20px;">
          <div style="background:#1a1a2e;padding:20px;border-radius:8px 8px 0 0;">
            <h2 style="color:#fff;margin:0;font-size:18px;">💬 Chat da Equipe</h2>
          </div>
          <div style="border:1px solid #e5e7eb;border-top:none;padding:24px;border-radius:0 0 8px 8px;">
            <p style="margin-top:0;color:#374151;">Olá ${esc(s.name || "")}, você tem mensagens novas:</p>
            ${blocks}
            <p style="margin-top:24px;">
              <a href="${PUBLIC_APP_URL}/admin/chat" style="background:#f97316;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none;font-size:14px;">Abrir o chat</a>
            </p>
          </div>
        </div>`;
      const text = `Chat da Equipe\n\nOlá ${s.name || ""}, você tem mensagens novas:\n${textBlocks}\n${PUBLIC_APP_URL}/admin/chat`;

      const messageId = crypto.randomUUID();
      try {
        await sendResendEmail(
          {
            to: s.email,
            from: FROM_ADDRESS,
            subject,
            html,
            text,
            label: "team_chat_digest",
            idempotency_key: messageId,
          },
          resendApiKey,
        );
        await supabase.from("email_send_log").insert({
          message_id: messageId,
          template_name: "team_chat_digest",
          recipient_email: s.email,
          status: "sent",
        });
        sent++;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error("Falha ao enviar resumo do chat", { email: s.email, errorMessage });
        await supabase.from("email_send_log").insert({
          message_id: messageId,
          template_name: "team_chat_digest",
          recipient_email: s.email,
          status: "failed",
          error_message: errorMessage.slice(0, 1000),
        });
      }
    }

    // Marca todas as mensagens processadas para não repetirem no próximo resumo
    const { error: markErr } = await supabase
      .from("chat_messages")
      .update({ email_digest_sent_at: new Date().toISOString() })
      .in("id", messages.map((m: any) => m.id));
    if (markErr) console.error("Falha ao marcar mensagens do resumo:", markErr);

    return new Response(JSON.stringify({ sent, messages: messages.length }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("chat-digest-email error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
