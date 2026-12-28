import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface Appointment {
  id: string;
  lead_id: string | null;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string;
  location: string | null;
  attendee_email: string | null;
  attendee_name: string | null;
  attendee_phone: string | null;
}

interface WhatsAppInstance {
  instance_name: string;
  status: string;
  evolution_api_base_url: string | null;
  evolution_api_token: string | null;
}

function formatDateBR(dateString: string): string {
  const date = new Date(dateString);
  return date.toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function buildWhatsAppMessage(
  type: "confirmation" | "reminder_24h" | "reminder_2h",
  appointment: Appointment
): string {
  const dataBr = formatDateBR(appointment.start_time);
  const nome = appointment.attendee_name || "tudo bem?";
  const titulo = appointment.title;
  const local = appointment.location;

  if (type === "confirmation") {
    let msg = `Olá, ${nome} 👋\n\n`;
    msg += `Seu agendamento *${titulo}* foi confirmado para *${dataBr}*.\n`;
    if (local) msg += `📍 Local: ${local}\n`;
    msg += `\nQualquer imprevisto, é só responder esta mensagem.`;
    return msg;
  }

  const horas = type === "reminder_24h" ? 24 : 2;
  let msg = `Olá, ${nome} 👋\n\n`;
  msg += `Lembrete: seu agendamento *${titulo}* acontece em aproximadamente *${horas} horas*, em *${dataBr}*.\n`;
  if (local) msg += `📍 Local: ${local}\n`;
  msg += `\nSe não puder comparecer, avise com antecedência, por favor.`;
  return msg;
}

async function sendWhatsApp(
  accountId: string,
  leadId: string | null,
  phone: string,
  text: string
): Promise<void> {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Get the connected WhatsApp instance for this account
  const { data: instanceData, error: instanceError } = await supabase
    .from("whatsapp_instances")
    .select("instance_name, status, evolution_api_base_url, evolution_api_token")
    .eq("account_id", accountId)
    .eq("status", "connected")
    .maybeSingle();

  if (instanceError || !instanceData) {
    throw new Error(`No connected WhatsApp instance for account ${accountId}`);
  }

  const instance = instanceData as unknown as WhatsAppInstance;
  let evolutionApiUrl = instance.evolution_api_base_url || Deno.env.get("EVOLUTION_API_URL");
  // Remove common web interface suffixes that are not part of the API base
  evolutionApiUrl = evolutionApiUrl?.replace(/\/(manager|api)\/?$/, "") || "";
  const evolutionApiKey = instance.evolution_api_token || Deno.env.get("EVOLUTION_API_KEY");

  if (!evolutionApiUrl || !evolutionApiKey) {
    throw new Error("Evolution API not configured");
  }

  // Normalize phone number (remove non-digits, ensure country code)
  let normalizedPhone = phone.replace(/\D/g, "");
  if (!normalizedPhone.startsWith("55") && normalizedPhone.length <= 11) {
    normalizedPhone = "55" + normalizedPhone;
  }

  console.log(`📤 Sending WhatsApp to ${normalizedPhone} via ${instance.instance_name}`);

  const sendUrl = `${evolutionApiUrl.replace(/\/$/, "")}/message/sendText/${instance.instance_name}`;
  
  const response = await fetch(sendUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: evolutionApiKey,
    },
    body: JSON.stringify({
      number: normalizedPhone,
      text: text,
    }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`WhatsApp API error: ${errorText}`);
  }

  const result = await response.json();
  console.log(`✅ WhatsApp sent successfully:`, result.key?.id || "ok");

  // Log the interaction if we have a lead_id
  if (leadId) {
    await supabase.from("lead_interactions").insert({
      lead_id: leadId,
      account_id: accountId,
      message: text,
      canal: "WhatsApp",
      origem: "sistema",
      direction: "out",
    } as Record<string, unknown>);
  }
}

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const now = new Date().toISOString();

    console.log(`🕐 appointment-reminders running at ${now}`);

    // Fetch pending notifications that are due
    const { data: notifications, error: fetchError } = await supabase
      .from("appointment_notifications")
      .select(`
        id,
        account_id,
        appointment_id,
        channel,
        type,
        send_at,
        payload,
        appointments (
          id,
          lead_id,
          title,
          description,
          start_time,
          end_time,
          location,
          attendee_email,
          attendee_name,
          attendee_phone
        )
      `)
      .eq("status", "pending")
      .lte("send_at", now)
      .limit(100);

    if (fetchError) {
      console.error("❌ Error fetching notifications:", fetchError);
      throw fetchError;
    }

    console.log(`📬 Found ${notifications?.length || 0} pending notifications`);

    let sent = 0;
    let failed = 0;

    for (const notification of (notifications || [])) {
      const rawAppt = notification.appointments;
      // Handle both single object and array from join
      const appt = (Array.isArray(rawAppt) ? rawAppt[0] : rawAppt) as Appointment | null;

      if (!appt) {
        console.warn(`⚠️ No appointment data for notification ${notification.id}`);
        await supabase
          .from("appointment_notifications")
          .update({
            status: "failed",
            error_message: "Appointment not found",
          })
          .eq("id", notification.id);
        failed++;
        continue;
      }

      try {
        if (notification.channel === "whatsapp" && appt.attendee_phone) {
          const message = buildWhatsAppMessage(
            notification.type as "confirmation" | "reminder_24h" | "reminder_2h",
            appt
          );

          await sendWhatsApp(
            notification.account_id,
            appt.lead_id,
            appt.attendee_phone,
            message
          );
        }

        // Email channel - log for now (can be implemented with Resend later)
        if (notification.channel === "email" && appt.attendee_email) {
          console.log(`📧 Email notification skipped (not configured): ${appt.attendee_email}`);
          // Mark as sent anyway since email is optional
        }

        // Update notification as sent
        await supabase
          .from("appointment_notifications")
          .update({
            status: "sent",
            sent_at: new Date().toISOString(),
            error_message: null,
          })
          .eq("id", notification.id);

        console.log(`✅ Notification ${notification.id} sent (${notification.channel}/${notification.type})`);
        sent++;
      } catch (err: unknown) {
        const errorMessage = err instanceof Error ? err.message : String(err);
        console.error(`❌ Notification ${notification.id} failed:`, errorMessage);

        await supabase
          .from("appointment_notifications")
          .update({
            status: "failed",
            error_message: errorMessage.substring(0, 500),
          })
          .eq("id", notification.id);

        failed++;
      }
    }

    console.log(`📊 Results: ${sent} sent, ${failed} failed`);

    return new Response(
      JSON.stringify({
        success: true,
        processed: (notifications?.length || 0),
        sent,
        failed,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (e: unknown) {
    const errorMessage = e instanceof Error ? e.message : "Unknown error";
    console.error("❌ appointment-reminders error:", errorMessage);
    return new Response(
      JSON.stringify({ error: errorMessage }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
