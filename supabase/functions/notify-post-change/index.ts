import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { sendResendEmail } from "../_shared/resend-email.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const ACTION_LABELS: Record<string, string> = {
  aguardando_aprovacao: "🕐 Pendente de aprovação",
  aprovado_para_publicar: "✅ Aprovado para publicação",
  reprovado: "❌ Reprovado",
  ajuste_necessario: "⚠️ Ajuste solicitado",
  ajuste_realizado: "🔄 Ajuste realizado",
  publicado: "🚀 Publicado",
  data_alterada: "📅 Data alterada",
};

const ACTION_MESSAGES: Record<string, string> = {
  aguardando_aprovacao: "Você possui um novo conteúdo aguardando aprovação.",
  aprovado_para_publicar: "O cliente aprovou um conteúdo para publicação.",
  reprovado: "O cliente reprovou um conteúdo.",
  ajuste_necessario: "O cliente solicitou um ajuste em um conteúdo.",
  ajuste_realizado: "A equipe realizou o ajuste solicitado.",
  publicado: "O conteúdo foi publicado nas redes sociais.",
};

const SENDER_DOMAIN = "notify.example.com";
const FROM_ADDRESS = "Sua Agência - Calendário <noreply@example.com>";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { post_id, action, changed_by, details } = await req.json();

    if (!post_id || !action || !changed_by) {
      return new Response(
        JSON.stringify({ error: "post_id, action and changed_by are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const resendApiKey = Deno.env.get("RESEND_API_KEY");
    if (!resendApiKey) {
      return new Response(
        JSON.stringify({ error: "RESEND_API_KEY not configured" }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceRoleKey);

    // Fetch post data
    const { data: post, error: postError } = await supabase
      .from("social_posts")
      .select("title, channel, publish_date, account_id")
      .eq("id", post_id)
      .single();

    if (postError || !post) {
      return new Response(
        JSON.stringify({ error: "Post not found" }),
        { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Fetch who made the change
    const { data: changerProfile } = await supabase
      .from("profiles")
      .select("full_name, email")
      .eq("id", changed_by)
      .single();

    const changerName = changerProfile?.full_name || changerProfile?.email || "Alguém";

    // Collect recipient emails (excluding the person who made the change)
    const recipientEmails = new Set<string>();

    // 1. Client team: account_users → profiles
    const { data: accountUsers } = await supabase
      .from("account_users")
      .select("user_id")
      .eq("account_id", post.account_id);

    if (accountUsers) {
      const userIds = accountUsers.map((au: any) => au.user_id);
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from("profiles")
          .select("id, email")
          .in("id", userIds);

        profiles?.forEach((p: any) => {
          if (p.email && p.id !== changed_by) {
            recipientEmails.add(p.email);
          }
        });
      }
    }

    // 2. Agency staff with can_calendar permission for this account
    const { data: staffPerms } = await supabase
      .from("staff_client_permissions")
      .select("staff_id")
      .eq("account_id", post.account_id)
      .eq("can_calendar", true);

    if (staffPerms) {
      const staffIds = staffPerms.map((sp: any) => sp.staff_id);
      if (staffIds.length > 0) {
        const { data: staffMembers } = await supabase
          .from("agency_staff")
          .select("user_id, email")
          .in("id", staffIds)
          .eq("is_active", true);

        staffMembers?.forEach((s: any) => {
          if (s.email && s.user_id !== changed_by) {
            recipientEmails.add(s.email);
          }
        });
      }
    }

    // Also include agency staff with owner/admin role
    const { data: adminStaff } = await supabase
      .from("agency_staff")
      .select("user_id, email")
      .in("role", ["owner", "admin"])
      .eq("is_active", true);

    adminStaff?.forEach((s: any) => {
      if (s.email && s.user_id !== changed_by) {
        recipientEmails.add(s.email);
      }
    });

    if (recipientEmails.size === 0) {
      return new Response(
        JSON.stringify({ success: true, message: "No recipients to notify" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const actionLabel = ACTION_LABELS[action] || action;
    const subject = `[Calendário] ${actionLabel} — ${post.title}`;

    const actionMessage = ACTION_MESSAGES[action] || "";

    let detailsText = "";
    if (action === "data_alterada" && details?.new_date) {
      detailsText = `<p><strong>Nova data:</strong> ${details.new_date}</p>`;
    }
    if (details?.comment) {
      detailsText += `<p style="white-space: pre-wrap;"><strong>Comentário:</strong> ${String(details.comment).slice(0, 1000)}</p>`;
    }

    const htmlBody = `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
        <div style="background: #1a1a2e; padding: 20px; border-radius: 8px 8px 0 0;">
          <h2 style="color: #fff; margin: 0; font-size: 18px;">📋 Calendário de Conteúdo</h2>
        </div>
        <div style="border: 1px solid #e5e7eb; border-top: none; padding: 24px; border-radius: 0 0 8px 8px;">
          <h3 style="margin-top: 0; color: #111827;">${actionLabel}</h3>
          ${actionMessage ? `<p style="color: #374151; margin-top: 0;">${actionMessage}</p>` : ""}
          <table style="width: 100%; border-collapse: collapse;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; width: 120px;"><strong>Post:</strong></td>
              <td style="padding: 8px 0; color: #111827;">${post.title}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280;"><strong>Canal:</strong></td>
              <td style="padding: 8px 0; color: #111827;">${post.channel}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280;"><strong>Data:</strong></td>
              <td style="padding: 8px 0; color: #111827;">${post.publish_date}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280;"><strong>Alterado por:</strong></td>
              <td style="padding: 8px 0; color: #111827;">${changerName}</td>
            </tr>
          </table>
          ${detailsText}
          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 20px 0;" />
          <p style="color: #9ca3af; font-size: 12px; margin-bottom: 0;">
            Este é um e-mail automático do sistema de calendário de conteúdo.
          </p>
        </div>
      </div>
    `;

    const textBody = `Calendário de Conteúdo\n\n${actionLabel}\n${actionMessage ? `${actionMessage}\n` : ""}\nPost: ${post.title}\nCanal: ${post.channel}\nData: ${post.publish_date}\nAlterado por: ${changerName}\n${action === "data_alterada" && details?.new_date ? `Nova data: ${details.new_date}\n` : ""}${details?.comment ? `Comentário: ${String(details.comment).slice(0, 1000)}\n` : ""}\nEste é um e-mail automático do sistema de calendário de conteúdo.`;

    const emails = Array.from(recipientEmails);
    let sentCount = 0;

    const getUnsubscribeToken = async (email: string): Promise<string> => {
      const { data: existing } = await supabase
        .from("email_unsubscribe_tokens")
        .select("token")
        .eq("email", email)
        .maybeSingle();
      if (existing?.token) return existing.token;
      const token = crypto.randomUUID().replace(/-/g, "");
      await supabase.from("email_unsubscribe_tokens").insert({ email, token });
      const { data: created } = await supabase
        .from("email_unsubscribe_tokens")
        .select("token")
        .eq("email", email)
        .maybeSingle();
      return created?.token || token;
    };

    for (const email of emails) {
      const messageId = crypto.randomUUID();
      try {
        await sendResendEmail(
          {
            to: email,
            from: FROM_ADDRESS,
            subject,
            html: htmlBody,
            text: textBody,
            label: "calendar_notification",
            idempotency_key: messageId,
          },
          resendApiKey,
        );

        await supabase.from("email_send_log").insert({
          message_id: messageId,
          template_name: "calendar_notification",
          recipient_email: email,
          status: "sent",
        });

        sentCount++;
      } catch (err) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error("Falha ao enviar notificação do calendário", { email, errorMessage });
        await supabase.from("email_send_log").insert({
          message_id: messageId,
          template_name: "calendar_notification",
          recipient_email: email,
          status: "failed",
          error_message: errorMessage.slice(0, 1000),
        });
      }
    }

    return new Response(
      JSON.stringify({ success: true, sent: sentCount, total: emails.length }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (error) {
    console.error("Error in notify-post-change:", error);
    return new Response(
      JSON.stringify({ error: error.message }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
