import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_ATTEMPTS = 5;
// Backoff progressivo: 3 min, 15 min, 1 h, 1 h...
const RETRY_BACKOFF_SECONDS = [180, 900, 3600, 3600, 3600];
// Falhas de conexão/instância fora do ar não consomem tentativa — a mensagem
// volta para a fila e é reenviada quando o número da agência reconectar.
const TRANSIENT_RETRY_SECONDS = 180;


// No máximo N mensagens por número de WhatsApp a cada execução, com um intervalo
// aleatório entre elas — evita rajada de envios simultâneos e reduz risco de
// bloqueio da conta quando vários leads vencem no mesmo horário.
const MAX_PER_INSTANCE_PER_RUN = 3;
const MIN_GAP_MS = 8_000;
const MAX_GAP_MS = 20_000;

function randomGapMs(): number {
  return MIN_GAP_MS + Math.floor(Math.random() * (MAX_GAP_MS - MIN_GAP_MS));
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function evoConfig() {
  const evoUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "").replace(/\/(manager|api)$/, "");
  const evoKey = Deno.env.get("EVOLUTION_API_KEY") || "";
  return { evoUrl, evoKey };
}

// Variantes de número BR: com e sem o 9 do celular.
function phoneVariants(raw: string): string[] {
  const d = (raw || "").replace(/\D/g, "");
  if (!d) return [];
  const out = new Set<string>([d]);
  if (d.startsWith("55")) {
    const rest = d.slice(2);
    if (rest.length === 11 && rest[2] === "9") out.add("55" + rest.slice(0, 2) + rest.slice(3));
    if (rest.length === 10) out.add("55" + rest.slice(0, 2) + "9" + rest.slice(2));
  } else if (d.length === 11 && d[2] === "9") {
    out.add("55" + d);
  } else if (d.length === 10) {
    out.add("55" + d);
    out.add("55" + d.slice(0, 2) + "9" + d.slice(2));
  }
  return Array.from(out);
}

// Pergunta ao WhatsApp qual formato do número realmente existe.
async function resolveJid(instanceName: string, phone: string): Promise<string | null> {
  const { evoUrl, evoKey } = evoConfig();
  const variants = phoneVariants(phone);
  if (!variants.length) return null;
  try {
    const resp = await fetch(`${evoUrl}/chat/whatsappNumbers/${instanceName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evoKey },
      body: JSON.stringify({ numbers: variants }),
    });
    if (!resp.ok) return null;
    const list = await resp.json();
    if (!Array.isArray(list)) return null;
    const hit = list.find((r: any) => r?.exists && r?.jid);
    if (!hit) return null;
    return String(hit.jid).replace(/@.*$/, "");
  } catch {
    return null;
  }
}

function isTransient(status: number, bodyText: string): boolean {
  if (status >= 500) return true;
  const t = (bodyText || "").toLowerCase();
  return t.includes("connection closed") || t.includes("connection lost") ||
    t.includes("not connected") || t.includes("close") && t.includes("connection");
}

async function sendWhatsApp(
  instanceName: string,
  phone: string,
  message: string,
): Promise<{ ok: boolean; error?: string; transient?: boolean }> {
  const { evoUrl, evoKey } = evoConfig();
  if (!evoUrl || !evoKey) return { ok: false, error: "Evolution não configurado" };
  const target = (await resolveJid(instanceName, phone)) || phone;
  try {
    const resp = await fetch(`${evoUrl}/message/sendText/${instanceName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evoKey },
      body: JSON.stringify({ number: target, text: message }),
    });
    if (!resp.ok) {
      const t = await resp.text();
      return { ok: false, error: `HTTP ${resp.status}: ${t.slice(0, 200)}`, transient: isTransient(resp.status, t) };
    }
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || String(err), transient: true };
  }
}


Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    // Pega até 40 pendentes elegíveis (já passou de scheduled_at)
    const { data: pending } = await supabase
      .from("whatsapp_send_queue")
      .select("*")
      .eq("status", "pending")
      .lte("scheduled_at", new Date().toISOString())
      .order("scheduled_at", { ascending: true })
      .limit(40);

    if (!pending || pending.length === 0) {
      return new Response(JSON.stringify({ sent: 0, skipped: "empty" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Agrupa por instância (número de WhatsApp) — o intervalo entre mensagens
    // só se aplica dentro do mesmo número, números diferentes não competem entre si.
    const byInstance = new Map<string, typeof pending>();
    for (const item of pending) {
      const list = byInstance.get(item.instance_name) || [];
      list.push(item);
      byInstance.set(item.instance_name, list);
    }

    let sent = 0;
    const results: any[] = [];

    async function processItem(item: (typeof pending)[number]) {
      // Visibilidade de fila acumulada: avisa no log quando uma mensagem esperou muito.
      const waitedMin = Math.round((Date.now() - new Date(item.scheduled_at).getTime()) / 60000);
      if (waitedMin >= 30) {
        console.warn(`[fila atrasada] item ${item.id} (${item.instance_name} -> ${item.phone}) esperou ${waitedMin} min`);
      }
      const result = await sendWhatsApp(item.instance_name, item.phone, item.message);

      if (result.ok) {
        await supabase.from("whatsapp_send_queue")
          .update({ status: "sent", sent_at: new Date().toISOString(), attempts: item.attempts + 1, error: null })
          .eq("id", item.id);

        if (item.recipient_user_id) {
          await supabase.from("agency_task_notifications").insert({
            task_id: item.task_id,
            recipient_user_id: item.recipient_user_id,
            kind: item.event_type,
            message: item.message.slice(0, 500),
            channel: "whatsapp",
            sent_at: new Date().toISOString(),
          });
        }
        sent++;
        results.push({ id: item.id, status: "sent" });
      } else if (result.transient) {
        // Instância fora do ar: reagenda sem consumir tentativa.
        const next = new Date(Date.now() + TRANSIENT_RETRY_SECONDS * 1000).toISOString();
        await supabase.from("whatsapp_send_queue")
          .update({ error: result.error, scheduled_at: next })
          .eq("id", item.id);
        results.push({ id: item.id, status: "deferred", error: result.error });
      } else {
        const attempts = (item.attempts || 0) + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await supabase.from("whatsapp_send_queue")
            .update({ status: "failed", attempts, error: result.error })
            .eq("id", item.id);
          results.push({ id: item.id, status: "failed", error: result.error });
        } else {
          const delay = RETRY_BACKOFF_SECONDS[Math.min(attempts - 1, RETRY_BACKOFF_SECONDS.length - 1)];
          const next = new Date(Date.now() + delay * 1000).toISOString();
          await supabase.from("whatsapp_send_queue")
            .update({ attempts, error: result.error, scheduled_at: next })
            .eq("id", item.id);
          results.push({ id: item.id, status: "retry", attempts, error: result.error });
        }
      }
    }

    // Cada instância processa sua fatia em série (com gap aleatório entre envios);
    // instâncias diferentes rodam em paralelo, já que são números distintos.
    await Promise.all(
      Array.from(byInstance.values()).map(async (items) => {
        const batch = items.slice(0, MAX_PER_INSTANCE_PER_RUN);
        for (let i = 0; i < batch.length; i++) {
          if (i > 0) await sleep(randomGapMs());
          await processItem(batch[i]);
        }
      }),
    );

    return new Response(JSON.stringify({ sent, processed: results.length, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error: any) {
    console.error("whatsapp-queue-worker error:", error);
    return new Response(JSON.stringify({ error: error?.message || "Unknown error" }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
