import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.39.3";
import { chatJson, transcribeAudio } from "../_shared/openai.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TASK_AREAS = ["trafego_pago","social_media","video_maker","designer","site","onboarding","comercial","administrativo","sdr","design","outro"];
const TASK_PRIORITIES = ["baixa","media","alta","urgente"];

async function getAudioBase64FromEvolution(instanceName: string, msg: any): Promise<string | null> {
  const evoUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "").replace(/\/(manager|api)$/, "");
  const evoKey = Deno.env.get("EVOLUTION_API_KEY") || "";
  if (!evoUrl || !evoKey || !msg?.key) return null;
  try {
    const resp = await fetch(`${evoUrl}/chat/getBase64FromMediaMessage/${instanceName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evoKey },
      body: JSON.stringify({ message: { key: msg.key }, convertToMp4: false }),
    });
    if (!resp.ok) return null;
    const json = await resp.json().catch(() => null);
    return json?.base64 || json?.media || json?.data || null;
  } catch { return null; }
}

async function transcribeWithWhisper(base64Audio: string, mimeType: string): Promise<string | null> {
  try {
    const binary = atob(base64Audio);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return await transcribeAudio(bytes, mimeType);
  } catch { return null; }
}

async function sendWhatsAppReply(instanceName: string, phone: string, message: string): Promise<void> {
  const evoUrl = (Deno.env.get("EVOLUTION_API_URL") || "").replace(/\/+$/, "").replace(/\/(manager|api)$/, "");
  const evoKey = Deno.env.get("EVOLUTION_API_KEY") || "";
  if (!evoUrl || !evoKey) return;
  try {
    await fetch(`${evoUrl}/message/sendText/${instanceName}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: evoKey },
      body: JSON.stringify({ number: phone, text: message }),
    });
  } catch (err) { console.error("Erro ao enviar WhatsApp:", err); }
}

async function callOpenAI(model: string, messages: any[], jsonMode = false): Promise<string> {
  try { return await chatJson(model, messages, jsonMode); }
  catch (err) { console.error(err); return ""; }
}

async function classifyIntent(text: string, model: string) {
  const content = await callOpenAI(model, [
    { role: "system", content: `Classifique a intenção da mensagem em um CRM/Gestão via WhatsApp. Retorne JSON: { "intent": "create_lead"|"update_lead"|"create_task"|"complete_task"|"query_tasks"|"log_activity"|"other", "extracted": { "nome": string|null, "telefone": string|null, "instagram": string|null, "interesse": string|null, "stage_name": string|null, "task_title": string|null, "client_name": string|null, "responsible_name": string|null, "area": string|null, "priority": "baixa"|"media"|"alta"|"urgente"|null, "due_date_text": string|null, "description": string|null, "activity_kind": "indicacao_recebida"|"reuniao_agendada"|"reuniao_realizada"|"reuniao_lead_anuncio"|"reuniao_lead_organico"|"reuniao_lead_indicacao"|"reuniao_lead_social_selling"|"follow_up"|"social_selling"|"contrato_fechado_indicacao"|null, "quantity": number|null, "referrer_name": string|null, "referred_name": string|null, "contract_value": number|null, "activity_date_text": string|null, "activity_time_text": string|null, "notes": string|null, "scope": "today"|"overdue"|"tomorrow"|"this_week"|"pending"|"completed_today"|"all_open"|null, "count_only": boolean|null, "assignee_scope": "me"|"team"|null } }. IMPORTANTE: extraia TODOS os campos visíveis na mensagem em uma única passada (data, hora, origem do lead, cliente, responsável, prioridade, prazo, descrição, etc.) — não deixe nulo o que estiver explícito. create_lead: adicionar lead. update_lead: mover/editar lead. create_task: criar tarefa/cartão NOVA. complete_task: marcar uma tarefa existente como CONCLUÍDA/finalizada/feita/pronta (ex: "concluir tarefa gravar reels", "finalizei a tarefa de edição", "tarefa Y feita") — coloque o título em task_title. query_tasks: PERGUNTAR/CONSULTAR/LISTAR tarefas (NÃO concluir, NÃO criar) — ex: "minhas tarefas", "quais tarefas tenho hoje?", "tenho algo atrasado?", "o que vence amanhã?", "tarefas dessa semana", "tarefas pendentes", "tarefas do cliente Sua Agência", "tarefas de tráfego pago", "quantas tarefas tenho?", "tarefas da equipe", "tarefas do João". Use scope=today/overdue/tomorrow/this_week/pending/completed_today/all_open conforme a pergunta (default pending). count_only=true para "quantas". assignee_scope="team" se mencionar equipe/time/todos; "me" caso contrário. responsible_name se perguntar sobre pessoa específica. client_name e area se filtrar. NUNCA classifique perguntas como complete_task. log_activity: registrar atividade comercial (indicação, reunião agendada/realizada, reunião com lead de anúncio/orgânico/indicação/social selling, follow-up, social selling, contrato fechado por indicação). Se mencionar reunião com origem do lead, use o kind específico: "reuniao_lead_anuncio" (lead de anúncio/ads/tráfego pago), "reuniao_lead_organico" (lead orgânico), "reuniao_lead_indicacao" (lead vindo de indicação), "reuniao_lead_social_selling" (lead de social selling/prospecção ativa). activity_time_text: horário se mencionado (ex: "06h", "14:30"). "follow-up" em log_activity é prospecção comercial, não tem relação com tarefas. area pode ser: ${TASK_AREAS.join(", ")}. Responda APENAS JSON.` },
    { role: "user", content: text },
  ], true);
  try { return JSON.parse(content); } catch { return { intent: "other", extracted: {} }; }
}

async function resolveStage(supabase: any, accountId: string, stageName: string | null) {
  const { data: stages } = await supabase.from("pipeline_stages").select("id, name").eq("account_id", accountId).order("order_index", { ascending: true });
  if (!stages?.length) return { stageId: null, stageName: null, stages: [] };
  let match = null;
  if (stageName) {
    const needle = stageName.toLowerCase().trim();
    match = stages.find((s: any) => s.name.toLowerCase() === needle) || stages.find((s: any) => s.name.toLowerCase().includes(needle) || needle.includes(s.name.toLowerCase()));
  }
  if (!match) match = stages[0];
  return { stageId: match.id, stageName: match.name, stages };
}

async function createOrUpdateLead(supabase: any, accountId: string, data: Record<string, any>, stageName: string | null) {
  const { stageId, stageName: resolvedStage } = await resolveStage(supabase, accountId, stageName);
  const isClosedStage = resolvedStage === "Ganho" || resolvedStage === "Perdido";
  const payload: Record<string, any> = {
    account_id: accountId, nome: data.nome || "Lead sem nome",
    telefone: data.telefone ? String(data.telefone) : null,
    instagram: data.instagram || null, email: data.email || null,
    interesse: data.interesse || null, nicho: data.nicho || null,
    observacoes: data.observacoes || null, valor: data.valor || null,
    cidade: data.cidade || null, uf: data.uf || null,
    stage_id: stageId, etapa_funil: resolvedStage, lead_source: "Direto",
    ultima_interacao_at: new Date().toISOString(),
    ...(isClosedStage ? { closed_at: new Date().toISOString(), follow_up_date: null } : { closed_at: null }),
  };
  if (data.telefone) {
    const { data: existing } = await supabase.from("leads").select("id, nome").eq("account_id", accountId).eq("telefone", String(data.telefone)).maybeSingle();
    if (existing) {
      const { data: updated } = await supabase.from("leads").update(payload).eq("id", existing.id).select().single();
      return { lead: updated || { ...payload, nome: existing.nome }, action: "updated" };
    }
  }
  payload.data_criacao = new Date().toISOString();
  if (!payload.telefone) payload.telefone = `agente_${Date.now()}`;
  const { data: created } = await supabase.from("leads").insert(payload).select().single();
  return { lead: created || payload, action: "created" };
}

function formatLeadSuccess(lead: any, action: string, isAudio: boolean): string {
  const verb = action === "updated" ? "♻️ *Lead atualizado!*" : "✅ *Lead adicionado ao Kanban!*";
  let msg = `${verb}\n\n👤 ${lead.nome || "—"}`;
  if (lead.telefone && !lead.telefone.startsWith("agente_")) msg += `\n📱 ${lead.telefone}`;
  if (lead.instagram) msg += `\n📸 @${lead.instagram}`;
  if (lead.interesse) msg += `\n💼 ${lead.interesse}`;
  if (lead.etapa_funil) msg += `\n📊 ${lead.etapa_funil}`;
  if (isAudio) msg += `\n\n🎵 _(via áudio)_`;
  return msg;
}

function isSkip(text: string): boolean {
  return /^(n[aã]o|nao|não|nope|skip|pular|sem|nenhum|0|—|-|não tem|nao tem)$/i.test(text.trim());
}

// ============== TASK HELPERS ==============

async function resolveClient(supabase: any, accountId: string, name: string) {
  // Procura em agency_clients vinculados à mesma agência (account_id do agente).
  // Como agency_clients tem seu próprio account_id (da agência), buscamos por nome diretamente.
  const needle = name.trim();
  const { data } = await supabase
    .from("agency_clients")
    .select("id, name, account_id")
    .ilike("name", `%${needle}%`)
    .limit(10);
  return data || [];
}

async function resolveStaff(supabase: any, name: string) {
  const { data } = await supabase
    .from("agency_staff")
    .select("id, name, role")
    .eq("is_active", true)
    .ilike("name", `%${name.trim()}%`)
    .limit(10);
  return data || [];
}

function parseArea(text: string): string | null {
  const t = text.toLowerCase().trim().replace(/\s+/g, "_");
  if (TASK_AREAS.includes(t)) return t;
  const map: Record<string,string> = {
    "trafego": "trafego_pago", "tráfego": "trafego_pago", "trafego_pago": "trafego_pago", "tráfego_pago": "trafego_pago", "ads": "trafego_pago",
    "social": "social_media", "social_media": "social_media", "sm": "social_media",
    "video": "video_maker", "vídeo": "video_maker", "video_maker": "video_maker", "vm": "video_maker",
    "design": "design", "designer": "designer",
    "site": "site", "onboarding": "onboarding",
    "comercial": "comercial", "vendas": "comercial",
    "admin": "administrativo", "administrativo": "administrativo", "financeiro": "administrativo",
    "sdr": "sdr", "outro": "outro", "outros": "outro",
  };
  return map[t] || null;
}

function parsePriority(text: string): string | null {
  const t = text.toLowerCase().trim();
  if (TASK_PRIORITIES.includes(t)) return t;
  if (/\b(baixa|low)\b/.test(t)) return "baixa";
  if (/\b(media|média|normal|medium)\b/.test(t)) return "media";
  if (/\b(alta|high)\b/.test(t)) return "alta";
  if (/\b(urgente|urgent|crítica|critica)\b/.test(t)) return "urgente";
  return null;
}

function parseDueDate(text: string): string | null {
  const t = text.toLowerCase().trim();
  if (!t || isSkip(t)) return null;
  const today = new Date();
  today.setHours(0,0,0,0);
  const fmt = (d: Date) => d.toISOString().slice(0,10);

  if (/^hoje$/.test(t)) return fmt(today);
  if (/^amanh[aã]$/.test(t)) { const d = new Date(today); d.setDate(d.getDate()+1); return fmt(d); }
  if (/^depois de amanh[aã]$/.test(t)) { const d = new Date(today); d.setDate(d.getDate()+2); return fmt(d); }

  const weekdays: Record<string,number> = {
    "domingo":0, "segunda":1, "segunda-feira":1, "terça":2, "terca":2, "terça-feira":2, "terca-feira":2,
    "quarta":3, "quarta-feira":3, "quinta":4, "quinta-feira":4, "sexta":5, "sexta-feira":5, "sabado":6, "sábado":6,
  };
  for (const [k, v] of Object.entries(weekdays)) {
    if (t === k || t === `na ${k}` || t === `próxima ${k}` || t === `proxima ${k}`) {
      const d = new Date(today);
      const diff = (v - d.getDay() + 7) % 7 || 7;
      d.setDate(d.getDate() + diff);
      return fmt(d);
    }
  }

  // dd/mm or dd/mm/yyyy
  const m1 = t.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?$/);
  if (m1) {
    const day = parseInt(m1[1]); const month = parseInt(m1[2]);
    let year = m1[3] ? parseInt(m1[3]) : today.getFullYear();
    if (year < 100) year += 2000;
    const d = new Date(year, month-1, day);
    if (!isNaN(d.getTime())) return fmt(d);
  }
  // yyyy-mm-dd
  const m2 = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m2) return `${m2[1]}-${m2[2].padStart(2,"0")}-${m2[3].padStart(2,"0")}`;

  // "em N dias"
  const m3 = t.match(/^em (\d+) dias?$/);
  if (m3) { const d = new Date(today); d.setDate(d.getDate()+parseInt(m3[1])); return fmt(d); }

  return null;
}

async function createTask(supabase: any, accountId: string, t: any) {
  const payload: Record<string, any> = {
    title: t.title,
    description: t.description || null,
    account_id: accountId,
    assigned_to_staff_id: t.assigned_to_staff_id,
    area: t.area || "outro",
    priority: t.priority || "media",
    status: "a_fazer",
    recurrence: "unica",
    due_date: t.due_date || null,
    start_date: t.due_date || null,
  };
  const { data, error } = await supabase.from("agency_tasks").insert(payload).select().single();
  if (error) throw error;
  return data;
}

function summarizeTask(p: any, clientName: string, staffName: string): string {
  const dueTxt = p.due_date ? new Date(p.due_date + "T00:00:00").toLocaleDateString("pt-BR") : "sem prazo";
  return `📋 *Confira a tarefa:*\n\n` +
    `📝 *Título:* ${p.title}\n` +
    `🏢 *Cliente:* ${clientName || "— (tarefa interna)"}\n` +
    `👤 *Responsável:* ${staffName}\n` +
    `📂 *Área:* ${p.area}\n` +
    `⚡ *Prioridade:* ${p.priority || "media"}\n` +
    `📅 *Prazo:* ${dueTxt}\n` +
    (p.description ? `🗒️ *Descrição:* ${p.description}\n` : "") +
    `\nConfirmar? Responda *sim* para criar ou *não* para cancelar.`;
}

// ========== SESSION ==========

async function loadSession(supabase: any, instanceId: string, senderPhone: string) {
  const { data } = await supabase.from("agent_sessions").select("*").eq("instance_id", instanceId).eq("sender_phone", senderPhone).maybeSingle();
  return data;
}

async function saveSession(supabase: any, instanceId: string, senderPhone: string, state: string, partialData: Record<string, any>) {
  await supabase.from("agent_sessions").upsert(
    { instance_id: instanceId, sender_phone: senderPhone, state, partial_data: partialData, updated_at: new Date().toISOString() },
    { onConflict: "instance_id,sender_phone" }
  );
}

async function deleteSession(supabase: any, instanceId: string, senderPhone: string) {
  await supabase.from("agent_sessions").delete().eq("instance_id", instanceId).eq("sender_phone", senderPhone);
}

// ========== TASK FLOW ==========

async function handleTaskFlow(supabase: any, session: any, text: string, instanceId: string, accountId: string, senderPhone: string): Promise<string> {
  const state: string = session.state;
  const partial: Record<string, any> = session.partial_data || {};
  const t = text.trim();

  if (state === "task_ask_title") {
    if (!t) return "📝 Qual é o *título* da tarefa?";
    partial.title = t;
    await saveSession(supabase, instanceId, senderPhone, "task_ask_client", partial);
    return `🏢 Para qual *cliente* é essa tarefa?\n_(digite parte do nome ou "nenhum" para tarefa interna)_`;
  }

  if (state === "task_ask_client") {
    // Pular cliente (tarefa interna)
    if (/^(nenhum|nenhuma|não|nao|sem cliente|sem|pular|-|n\/a|na)$/i.test(t)) {
      partial.client_id = null; partial.client_name = null; partial.client_account_id = null;
      delete partial._client_options;
      await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
      return `✅ Tarefa sem cliente vinculado.\n\n👤 Quem é o *responsável*? _(digite parte do nome)_`;
    }
    // se vier seleção numérica de lista prévia
    if (partial._client_options && /^\d+$/.test(t)) {
      const idx = parseInt(t) - 1;
      const opt = partial._client_options[idx];
      if (!opt) return `⚠️ Número inválido. Escolha um da lista, digite outro nome ou "nenhum" para tarefa interna.`;
      partial.client_id = opt.id; partial.client_name = opt.name; partial.client_account_id = opt.account_id || null;
      delete partial._client_options;
      await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
      return `👤 Quem é o *responsável* pela tarefa? _(digite parte do nome)_`;
    }
    const clients = await resolveClient(supabase, accountId, t);
    if (!clients.length) return `❌ Nenhum cliente encontrado com "${t}". Digite outro nome ou "nenhum" para criar sem cliente.`;
    if (clients.length === 1) {
      partial.client_id = clients[0].id; partial.client_name = clients[0].name; partial.client_account_id = clients[0].account_id || null;
      await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
      return `✅ Cliente: *${clients[0].name}*\n\n👤 Quem é o *responsável*? _(digite parte do nome)_`;
    }
    partial._client_options = clients.map((c: any) => ({ id: c.id, name: c.name, account_id: c.account_id }));
    await saveSession(supabase, instanceId, senderPhone, "task_ask_client", partial);
    return `Encontrei ${clients.length} clientes. Escolha pelo número ou digite "nenhum" para tarefa interna:\n\n` +
      clients.map((c: any, i: number) => `${i+1}. ${c.name}`).join("\n");
  }


  if (state === "task_ask_responsible") {
    if (partial._staff_options && /^\d+$/.test(t)) {
      const idx = parseInt(t) - 1;
      const opt = partial._staff_options[idx];
      if (!opt) return "⚠️ Número inválido. Escolha um da lista ou digite outro nome.";
      partial.assigned_to_staff_id = opt.id; partial.staff_name = opt.name;
      delete partial._staff_options;
      await saveSession(supabase, instanceId, senderPhone, "task_ask_area", partial);
      return `📂 Qual a *área*?\nOpções: ${TASK_AREAS.join(", ")}`;
    }
    const staff = await resolveStaff(supabase, t);
    if (!staff.length) return `❌ Nenhum responsável encontrado com "${t}". Tente outro nome.`;
    if (staff.length === 1) {
      partial.assigned_to_staff_id = staff[0].id; partial.staff_name = staff[0].name;
      await saveSession(supabase, instanceId, senderPhone, "task_ask_area", partial);
      return `✅ Responsável: *${staff[0].name}*\n\n📂 Qual a *área*?\nOpções: ${TASK_AREAS.join(", ")}`;
    }
    partial._staff_options = staff.map((s: any) => ({ id: s.id, name: s.name }));
    await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
    return `Encontrei ${staff.length} responsáveis. Escolha pelo número:\n\n` +
      staff.map((s: any, i: number) => `${i+1}. ${s.name}`).join("\n");
  }

  if (state === "task_ask_area") {
    const area = parseArea(t);
    if (!area) return `⚠️ Área inválida. Escolha entre: ${TASK_AREAS.join(", ")}`;
    partial.area = area;
    await saveSession(supabase, instanceId, senderPhone, "task_ask_priority", partial);
    return `⚡ Qual a *prioridade*? (baixa / media / alta / urgente)\n_(ou "pular" para usar média)_`;
  }

  if (state === "task_ask_priority") {
    if (isSkip(t)) partial.priority = "media";
    else {
      const p = parsePriority(t);
      if (!p) return `⚠️ Prioridade inválida. Use: baixa, media, alta, urgente.`;
      partial.priority = p;
    }
    await saveSession(supabase, instanceId, senderPhone, "task_ask_due_date", partial);
    return `📅 Qual o *prazo*? (ex: hoje, amanhã, sexta, 25/06)\n_(ou "pular" para sem prazo)_`;
  }

  if (state === "task_ask_due_date") {
    if (isSkip(t)) partial.due_date = null;
    else {
      const d = parseDueDate(t);
      if (!d) return `⚠️ Data não reconhecida. Tente: hoje, amanhã, sexta, 25/06, 2026-07-01.`;
      partial.due_date = d;
    }
    await saveSession(supabase, instanceId, senderPhone, "task_ask_description", partial);
    return `🗒️ Quer adicionar uma *descrição*? _(ou "pular")_`;
  }

  if (state === "task_ask_description") {
    partial.description = isSkip(t) ? null : t;
    await saveSession(supabase, instanceId, senderPhone, "task_confirm", partial);
    return summarizeTask(partial, partial.client_name, partial.staff_name);
  }

  if (state === "task_confirm") {
    if (/^(sim|s|ok|confirmar|confirma|yes|y)$/i.test(t)) {
      try {
        const created = await createTask(supabase, partial.client_account_id || accountId, {
          title: partial.title,
          description: partial.description,
          assigned_to_staff_id: partial.assigned_to_staff_id,
          area: partial.area,
          priority: partial.priority,
          due_date: partial.due_date,
        });
        await deleteSession(supabase, instanceId, senderPhone);
        return `✅ *Tarefa criada!*\n\n📝 ${created.title}\n🏢 ${partial.client_name || "— (tarefa interna)"}\n👤 ${partial.staff_name}`;
      } catch (e: any) {
        await deleteSession(supabase, instanceId, senderPhone);
        return `❌ Erro ao criar tarefa: ${e.message || e}`;
      }
    }
    if (/^(n|não|nao|cancelar|cancel)$/i.test(t)) {
      await deleteSession(supabase, instanceId, senderPhone);
      return "❌ Tarefa cancelada.";
    }
    return "Responda *sim* para criar ou *não* para cancelar.";
  }

  await deleteSession(supabase, instanceId, senderPhone);
  return "Sessão reiniciada. Como posso ajudar?";
}

// ========== COMPLETE TASK FLOW ==========

function normalizeBRPhone(raw: string): string {
  let d = (raw || "").replace(/\D/g, "");
  if (!d) return "";
  // remove country code 55 se vier com 12 ou 13 dígitos começando com 55
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) d = d.slice(2);
  // 11 dígitos = DDD(2) + 9 + número(8) → remove o 9 móvel
  if (d.length === 11 && d[2] === "9") d = d.slice(0, 2) + d.slice(3);
  return d; // ideal: 10 dígitos (DDD + 8). Se não, retorna o que tem.
}

async function findStaffByPhone(supabase: any, senderPhone: string) {
  const digits = (senderPhone || "").replace(/\D/g, "");
  if (!digits) return null;
  const senderShort = normalizeBRPhone(senderPhone);
  const senderTail = digits.slice(-10);
  const { data: exact } = await supabase
    .from("agency_staff")
    .select("id, name, whatsapp_phone")
    .eq("is_active", true);
  if (!exact?.length) return null;
  return exact.find((s: any) => {
    const d = (s.whatsapp_phone || "").replace(/\D/g, "");
    if (!d) return false;
    const staffShort = normalizeBRPhone(s.whatsapp_phone || "");
    if (senderShort && staffShort && senderShort === staffShort) return true;
    // fallback bruto (números não-BR)
    return d === digits || d.endsWith(senderTail) || digits.endsWith(d.slice(-10));
  }) || null;
}


async function searchPendingTasks(supabase: any, staffId: string, title: string | null) {
  let q = supabase
    .from("agency_tasks")
    .select("id, title, status, account_id, due_date")
    .eq("assigned_to_staff_id", staffId)
    .neq("status", "concluido")
    .order("due_date", { ascending: true, nullsFirst: false })
    .limit(10);
  if (title && title.trim()) q = q.ilike("title", `%${title.trim()}%`);
  const { data } = await q;
  return data || [];
}

async function completeTaskById(supabase: any, taskId: string, title: string): Promise<string> {
  const { error } = await supabase
    .from("agency_tasks")
    .update({ status: "concluido", completed_at: new Date().toISOString() })
    .eq("id", taskId);
  if (error) return `❌ Erro ao concluir tarefa: ${error.message}`;
  return `✅ Tarefa *${title}* marcada como concluída!`;
}

// ========== QUERY TASKS FLOW ==========

function todayBR(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
}

function addDaysISO(iso: string, days: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

const PENDING_STATUSES = ["a_fazer", "em_andamento", "aguardando_cliente", "em_revisao", "atrasado"];

function resolveScopeDates(scope: string | null): { from: string | null; to: string | null; statuses: string[]; label: string } {
  const today = todayBR();
  switch (scope) {
    case "today":
      return { from: null, to: today, statuses: PENDING_STATUSES, label: "hoje" };
    case "overdue":
      return { from: null, to: addDaysISO(today, -1), statuses: PENDING_STATUSES, label: "atrasadas" };
    case "tomorrow": {
      const tm = addDaysISO(today, 1);
      return { from: tm, to: tm, statuses: PENDING_STATUSES, label: "amanhã" };
    }
    case "this_week": {
      const d = new Date(today + "T00:00:00");
      const dow = d.getDay(); // 0=dom
      const daysToSun = 7 - dow;
      return { from: today, to: addDaysISO(today, daysToSun), statuses: PENDING_STATUSES, label: "essa semana" };
    }
    case "completed_today":
      return { from: today, to: today, statuses: ["concluido"], label: "concluídas hoje" };
    case "all_open":
      return { from: null, to: null, statuses: PENDING_STATUSES, label: "abertas" };
    case "pending":
    default: {
      // Sem escopo explícito: até o fim desta semana, sem limite pra trás
      // (atrasadas continuam aparecendo, vêm do período todo de propósito).
      const d = new Date(today + "T00:00:00");
      const dow = d.getDay(); // 0=dom
      const daysToSun = 7 - dow;
      return { from: null, to: addDaysISO(today, daysToSun), statuses: PENDING_STATUSES, label: "pendentes desta semana (+ atrasadas)" };
    }
  }
}

async function queryTasks(supabase: any, opts: { staffId: string | null; scope: string | null; clientName: string | null; area: string | null; priority: string | null; limit: number; offset: number; }) {
  const { from, to, statuses, label } = resolveScopeDates(opts.scope);
  let q = supabase
    .from("agency_tasks")
    .select("id, title, status, due_date, priority, account_id, assigned_to_staff_id, account:accounts(name)", { count: "exact" })
    .in("status", statuses as any);

  if (opts.staffId) q = q.eq("assigned_to_staff_id", opts.staffId);
  if (opts.area) q = q.eq("area", opts.area);
  if (opts.priority) q = q.eq("priority", opts.priority);

  if (opts.scope === "completed_today") {
    q = q.gte("completed_at", from + "T00:00:00").lte("completed_at", to + "T23:59:59");
  } else {
    if (to) q = q.lte("due_date", to);
    if (from) q = q.gte("due_date", from);
  }

  q = q.order("due_date", { ascending: true, nullsFirst: false }).range(opts.offset, opts.offset + opts.limit - 1);
  const { data, count, error } = await q;
  if (error) { console.error("queryTasks error:", error); return { tasks: [], total: 0, label }; }

  let tasks = data || [];

  // Filtro por cliente (depois do fetch para permitir matching parcial)
  if (opts.clientName) {
    const needle = opts.clientName.toLowerCase().trim();
    tasks = tasks.filter((t: any) => (t.account?.name || "").toLowerCase().includes(needle));
  }

  // Enriquecer nomes via agency_clients quando join falhar
  const missingIds = Array.from(new Set(tasks.filter((r: any) => !r.account?.name && r.account_id).map((r: any) => r.account_id as string)));
  if (missingIds.length > 0) {
    const { data: clients } = await supabase.from("agency_clients").select("account_id, name").in("account_id", missingIds);
    const nameMap = new Map<string, string>();
    (clients || []).forEach((c: any) => { if (c.account_id) nameMap.set(c.account_id, c.name); });
    tasks = tasks.map((t: any) => t.account?.name ? t : { ...t, account: { name: nameMap.get(t.account_id) || null } });
  }

  return { tasks, total: count ?? tasks.length, label };
}

function formatTaskList(tasks: any[], label: string, total: number, scopeOwner: string, offset: number): string {
  if (!tasks.length) {
    return scopeOwner === "me"
      ? `🎉 Você não tem tarefas ${label}.`
      : `🎉 Nenhuma tarefa ${label} encontrada.`;
  }
  const today = todayBR();
  const t0 = new Date(today + "T00:00:00").getTime();
  const header = scopeOwner === "me"
    ? `📋 *Suas tarefas* (${label} · ${total})`
    : `📋 *Tarefas* (${label} · ${total})`;

  const lines = tasks.map((t: any, i: number) => {
    const num = offset + i + 1;
    const cliente = t.account?.name || "—";
    let prazo = "sem prazo";
    let badge = "";
    if (t.due_date) {
      const due = new Date(t.due_date + "T00:00:00").getTime();
      const diff = Math.round((due - t0) / 86400000);
      if (diff === 0) prazo = "hoje";
      else if (diff === 1) prazo = "amanhã";
      else if (diff === -1) prazo = "ontem";
      else if (diff < 0) { prazo = `há ${-diff}d`; badge = ` · 🔴 atrasada ${-diff}d`; }
      else prazo = `em ${diff}d`;
    }
    const prio = t.priority && t.priority !== "media" ? ` · ⚡ ${t.priority}` : "";
    return `${num}. *${t.title}*\n   🏢 ${cliente} · 📅 ${prazo}${prio}${badge}`;
  });

  let out = `${header}\n\n${lines.join("\n\n")}`;
  const shown = offset + tasks.length;
  if (shown < total) out += `\n\n…e mais ${total - shown}. Diga *"próximas"* para ver o resto.`;
  out += `\n\n_Responda *"concluir N"* para finalizar uma._`;
  return out;
}

async function startQueryTasksFlow(supabase: any, instanceId: string, senderPhone: string, extracted: any): Promise<string> {
  const staff = await findStaffByPhone(supabase, senderPhone);
  if (!staff) return "⚠️ Seu número não está vinculado à equipe. Peça ao admin para cadastrar seu WhatsApp em Equipe da Agência.";

  // Buscar role completo
  const { data: staffFull } = await supabase
    .from("agency_staff")
    .select("id, name, role")
    .eq("id", staff.id)
    .maybeSingle();
  const role = staffFull?.role || "colaborador";
  const isAdmin = role === "owner" || role === "admin";

  let scope: string | null = extracted?.scope || "pending";
  const clientName: string | null = extracted?.client_name || null;
  const area: string | null = extracted?.area ? parseArea(extracted.area) : null;
  const priority: string | null = extracted?.priority ? parsePriority(extracted.priority) : null;
  const countOnly: boolean = !!extracted?.count_only;
  let assigneeScope: string = extracted?.assignee_scope || "me";
  if (!isAdmin) assigneeScope = "me";

  // Resolver responsável específico (admin perguntando por outro)
  let targetStaffId: string | null = staff.id;
  let targetStaffName: string = staffFull?.name || "você";
  if (isAdmin && extracted?.responsible_name) {
    const found = await resolveStaff(supabase, extracted.responsible_name);
    if (found.length === 1) {
      targetStaffId = found[0].id;
      targetStaffName = found[0].name;
      assigneeScope = "specific";
    } else if (found.length > 1) {
      return `Encontrei ${found.length} pessoas com esse nome. Seja mais específico:\n\n` +
        found.slice(0, 5).map((s: any, i: number) => `${i+1}. ${s.name}`).join("\n");
    } else {
      return `❌ Não encontrei responsável com "${extracted.responsible_name}".`;
    }
  }
  if (assigneeScope === "team") targetStaffId = null;

  const limit = 10;
  const offset = 0;
  const { tasks, total, label } = await queryTasks(supabase, {
    staffId: targetStaffId, scope, clientName, area, priority, limit, offset,
  });

  if (countOnly) {
    const owner = assigneeScope === "me" ? "Você tem" : assigneeScope === "specific" ? `${targetStaffName} tem` : "A equipe tem";
    // contar atrasadas separado
    const today = todayBR();
    const overdueCount = tasks.filter((t: any) => t.due_date && t.due_date < today).length;
    const filterTxt = [
      clientName ? `do cliente "${clientName}"` : "",
      area ? `da área ${area}` : "",
      priority ? `prioridade ${priority}` : "",
    ].filter(Boolean).join(", ");
    let msg = `📊 ${owner} *${total} tarefa(s) ${label}*`;
    if (filterTxt) msg += ` ${filterTxt}`;
    if (overdueCount > 0 && scope !== "overdue" && scope !== "completed_today") msg += ` (${overdueCount} atrasada${overdueCount>1?"s":""})`;
    msg += ".";
    return msg;
  }

  const owner = assigneeScope === "me" ? "me" : assigneeScope === "specific" ? targetStaffName : "team";
  const reply = formatTaskList(tasks, label + (clientName ? ` · cliente "${clientName}"` : "") + (area ? ` · área ${area}` : ""), total, owner, offset);

  // Salva sessão para "concluir N" e "próximas"
  if (tasks.length > 0) {
    await saveSession(supabase, instanceId, senderPhone, "query_tasks_listed", {
      staff_id: staff.id,
      target_staff_id: targetStaffId,
      assignee_scope: assigneeScope,
      scope, client_name: clientName, area, priority,
      offset,
      options: tasks.map((t: any) => ({ id: t.id, title: t.title })),
    });
  }
  return reply;
}

async function handleQueryTasksFollowUp(supabase: any, session: any, text: string, instanceId: string, senderPhone: string): Promise<string> {
  const partial: Record<string, any> = session.partial_data || {};
  const t = text.trim().toLowerCase();

  // "próximas" / "mais"
  if (/^(pr[oó]ximas?|mais|continuar|seguinte)/i.test(t)) {
    const newOffset = (partial.offset || 0) + 10;
    const { tasks, total, label } = await queryTasks(supabase, {
      staffId: partial.target_staff_id ?? partial.staff_id,
      scope: partial.scope, clientName: partial.client_name, area: partial.area, priority: partial.priority,
      limit: 10, offset: newOffset,
    });
    if (!tasks.length) {
      await deleteSession(supabase, instanceId, senderPhone);
      return "✅ Fim da lista.";
    }
    const owner = partial.assignee_scope === "team" ? "team" : "me";
    await saveSession(supabase, instanceId, senderPhone, "query_tasks_listed", {
      ...partial, offset: newOffset, options: tasks.map((x: any) => ({ id: x.id, title: x.title })),
    });
    return formatTaskList(tasks, label, total, owner, newOffset);
  }

  // "concluir N" ou só "N"
  const m = t.match(/^(?:concluir|finalizar|feita|marcar|conclui[ru]?|terminar)\s*(\d+)$/i) || t.match(/^(\d+)$/);
  if (m) {
    const idx = parseInt(m[1]) - (partial.offset || 0) - 1;
    const opt = (partial.options || [])[idx];
    if (!opt) return `⚠️ Número ${m[1]} fora da lista atual.`;
    await deleteSession(supabase, instanceId, senderPhone);
    return await completeTaskById(supabase, opt.id, opt.title);
  }

  // qualquer outra coisa: encerra a sessão e deixa o serve reclassificar
  await deleteSession(supabase, instanceId, senderPhone);
  return "__FALLTHROUGH__";
}

async function startCompleteTaskFlow(supabase: any, instanceId: string, senderPhone: string, extracted: any): Promise<string> {
  const staff = await findStaffByPhone(supabase, senderPhone);
  if (!staff) return "⚠️ Não encontrei seu cadastro em Equipe da Agência. Peça ao admin para cadastrar seu WhatsApp.";

  const title = (extracted?.task_title || "").trim();
  if (!title) {
    await saveSession(supabase, instanceId, senderPhone, "complete_task_ask_title", { staff_id: staff.id });
    return "✅ Qual é o *título* da tarefa que você quer concluir?";
  }

  const tasks = await searchPendingTasks(supabase, staff.id, title);
  if (!tasks.length) {
    return `❌ Não encontrei tarefa pendente com "${title}". Tente outro título ou digite "minhas tarefas".`;
  }
  if (tasks.length === 1) {
    return await completeTaskById(supabase, tasks[0].id, tasks[0].title);
  }
  const options = tasks.slice(0, 5).map((t: any) => ({ id: t.id, title: t.title }));
  await saveSession(supabase, instanceId, senderPhone, "complete_task_pick", { staff_id: staff.id, options });
  return `Encontrei ${tasks.length} tarefas pendentes. Escolha pelo número:\n\n` +
    options.map((o: any, i: number) => `${i+1}. ${o.title}`).join("\n");
}

async function handleCompleteTaskFlow(supabase: any, session: any, text: string, instanceId: string, senderPhone: string): Promise<string> {
  const state: string = session.state;
  const partial: Record<string, any> = session.partial_data || {};
  const t = text.trim();

  if (state === "complete_task_ask_title") {
    if (!t) return "📝 Qual o título da tarefa para concluir?";
    const tasks = await searchPendingTasks(supabase, partial.staff_id, t);
    if (!tasks.length) {
      await deleteSession(supabase, instanceId, senderPhone);
      return `❌ Não encontrei tarefa pendente com "${t}".`;
    }
    if (tasks.length === 1) {
      await deleteSession(supabase, instanceId, senderPhone);
      return await completeTaskById(supabase, tasks[0].id, tasks[0].title);
    }
    const options = tasks.slice(0, 5).map((x: any) => ({ id: x.id, title: x.title }));
    await saveSession(supabase, instanceId, senderPhone, "complete_task_pick", { ...partial, options });
    return `Encontrei ${tasks.length} tarefas. Escolha pelo número:\n\n` +
      options.map((o: any, i: number) => `${i+1}. ${o.title}`).join("\n");
  }

  if (state === "complete_task_pick") {
    if (!/^\d+$/.test(t)) return "⚠️ Responda com o número da tarefa.";
    const idx = parseInt(t) - 1;
    const opt = (partial.options || [])[idx];
    if (!opt) return "⚠️ Número inválido. Escolha um da lista.";
    await deleteSession(supabase, instanceId, senderPhone);
    return await completeTaskById(supabase, opt.id, opt.title);
  }

  await deleteSession(supabase, instanceId, senderPhone);
  return "Sessão reiniciada. Como posso ajudar?";
}

// ========== LEAD FLOW ==========


async function handleConversation(supabase: any, session: any, text: string, instanceId: string, accountId: string, senderPhone: string, isAudio: boolean): Promise<string> {
  const state: string = session.state;
  const partial: Record<string, any> = session.partial_data || {};

  if (/^(cancelar|cancel|sair|parar|não quero|nao quero|recomeçar|recomecar)/i.test(text.trim())) {
    await deleteSession(supabase, instanceId, senderPhone);
    return "❌ Operação cancelada.\n\nQuando precisar, é só falar! 😊";
  }

  // Rota fluxo tarefa
  if (state.startsWith("task_")) {
    return handleTaskFlow(supabase, session, text, instanceId, accountId, senderPhone);
  }

  // Rota fluxo conclusão de tarefa
  if (state.startsWith("complete_task_")) {
    return handleCompleteTaskFlow(supabase, session, text, instanceId, senderPhone);
  }

  // Follow-up de listagem de tarefas ("concluir N", "próximas")
  if (state === "query_tasks_listed") {
    const r = await handleQueryTasksFollowUp(supabase, session, text, instanceId, senderPhone);
    if (r !== "__FALLTHROUGH__") return r;
    // se caiu fora, deixa a classificação normal acontecer chamando recursivamente sem sessão
    return "Como posso ajudar?";
  }

  // Rota fluxo atividade comercial
  if (state.startsWith("act_")) {
    return handleActivityFlow(supabase, session, text, instanceId, accountId, senderPhone);
  }

  if (state === "ask_name") {
    const nome = text.trim();
    await saveSession(supabase, instanceId, senderPhone, "ask_phone", { ...partial, nome });
    return `Qual é o *telefone* de ${nome}? 📱\n_(Só os números, ex: 11999999999)_`;
  }

  if (state === "ask_phone") {
    const digits = text.replace(/\D/g, "");
    if (digits.length < 8) return `⚠️ Telefone inválido. Envie só os números:\n_(ex: 11999999999)_`;
    await saveSession(supabase, instanceId, senderPhone, "ask_instagram", { ...partial, telefone: digits });
    return `${partial.nome} tem *Instagram*? 📸\nEnvie o @ ou *"não"* para pular.`;
  }

  if (state === "ask_instagram") {
    const instagram = isSkip(text) ? null : text.trim().replace(/^@/, "");
    await saveSession(supabase, instanceId, senderPhone, "ask_interest", { ...partial, instagram });
    return `Qual o *interesse ou serviço* que ${partial.nome || "o lead"} está buscando? 💼\n_(ex: tráfego pago, social media, site...)_`;
  }

  if (state === "ask_interest") {
    const leadData = { ...partial, interesse: text.trim() };
    await deleteSession(supabase, instanceId, senderPhone);
    const { lead, action } = await createOrUpdateLead(supabase, accountId, leadData, null);
    return formatLeadSuccess(lead, action, isAudio);
  }

  await deleteSession(supabase, instanceId, senderPhone);
  return "Sessão reiniciada. Como posso ajudar?";
}

// ========== TASK INITIAL DISPATCH ==========

async function startTaskFlow(supabase: any, instanceId: string, senderPhone: string, accountId: string, extracted: any): Promise<string> {
  const partial: Record<string, any> = { flow: "task" };

  if (extracted.task_title) partial.title = extracted.task_title;
  if (extracted.area) {
    const a = parseArea(extracted.area);
    if (a) partial.area = a;
  }
  if (extracted.priority) {
    const p = parsePriority(extracted.priority);
    if (p) partial.priority = p;
  }
  if (extracted.due_date_text) {
    const d = parseDueDate(extracted.due_date_text);
    if (d) partial.due_date = d;
  }
  if (extracted.description) partial.description = extracted.description;

  // Tenta resolver cliente
  if (extracted.client_name) {
    const clients = await resolveClient(supabase, accountId, extracted.client_name);
    if (clients.length === 1) {
      partial.client_id = clients[0].id; partial.client_name = clients[0].name; partial.client_account_id = clients[0].account_id || null;
    } else if (clients.length > 1) {
      partial._client_options = clients.map((c: any) => ({ id: c.id, name: c.name, account_id: c.account_id }));
    }
  }

  // Tenta resolver responsável
  if (extracted.responsible_name) {
    const staff = await resolveStaff(supabase, extracted.responsible_name);
    if (staff.length === 1) {
      partial.assigned_to_staff_id = staff[0].id; partial.staff_name = staff[0].name;
    } else if (staff.length > 1) {
      partial._staff_options = staff.map((s: any) => ({ id: s.id, name: s.name }));
    }
  }

  // Fast-path one-shot: se já temos título + decisão de cliente + responsável + área + prazo,
  // aplica defaults nos opcionais e pula direto pra confirmação.
  const clientDecided = partial.client_id !== undefined || extracted.client_name === null ||
    (typeof extracted.client_name === "string" && /^(nenhum|sem|nao|n[aã]o|pular|interna?)$/i.test(extracted.client_name.trim()));
  if (clientDecided && partial.client_id === undefined) {
    partial.client_id = null; partial.client_name = null; partial.client_account_id = null;
  }
  if (
    partial.title &&
    partial.client_id !== undefined &&
    partial.assigned_to_staff_id &&
    partial.area &&
    partial.due_date !== undefined &&
    !partial._client_options &&
    !partial._staff_options
  ) {
    if (!partial.priority) partial.priority = "media";
    if (partial.description === undefined) partial.description = null;
  }

  // Próximo passo
  if (!partial.title) {
    await saveSession(supabase, instanceId, senderPhone, "task_ask_title", partial);
    return "📋 Vamos criar uma tarefa!\n\n📝 Qual o *título* da tarefa?";
  }
  if (partial.client_id === undefined) {
    if (partial._client_options) {
      await saveSession(supabase, instanceId, senderPhone, "task_ask_client", partial);
      return `Encontrei vários clientes. Escolha pelo número ou digite "nenhum" para tarefa interna:\n\n` +
        partial._client_options.map((c: any, i: number) => `${i+1}. ${c.name}`).join("\n");
    }
    await saveSession(supabase, instanceId, senderPhone, "task_ask_client", partial);
    return `📋 Tarefa: *${partial.title}*\n\n🏢 Para qual *cliente*? _(digite parte do nome ou "nenhum" para tarefa interna)_`;
  }
  if (!partial.assigned_to_staff_id) {
    if (partial._staff_options) {
      await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
      return `Encontrei vários responsáveis. Escolha pelo número:\n\n` +
        partial._staff_options.map((s: any, i: number) => `${i+1}. ${s.name}`).join("\n");
    }
    await saveSession(supabase, instanceId, senderPhone, "task_ask_responsible", partial);
    return `👤 Quem é o *responsável*? _(digite parte do nome)_`;
  }
  if (!partial.area) {
    await saveSession(supabase, instanceId, senderPhone, "task_ask_area", partial);
    return `📂 Qual a *área*?\nOpções: ${TASK_AREAS.join(", ")}`;
  }
  if (!partial.priority) {
    await saveSession(supabase, instanceId, senderPhone, "task_ask_priority", partial);
    return `⚡ Qual a *prioridade*? (baixa / media / alta / urgente) _(ou "pular")_`;
  }
  if (partial.due_date === undefined) {
    await saveSession(supabase, instanceId, senderPhone, "task_ask_due_date", partial);
    return `📅 Qual o *prazo*? (ex: hoje, amanhã, sexta, 25/06) _(ou "pular")_`;
  }
  if (partial.description === undefined) {
    await saveSession(supabase, instanceId, senderPhone, "task_ask_description", partial);
    return `🗒️ Quer adicionar uma *descrição*? _(ou "pular")_`;
  }
  await saveSession(supabase, instanceId, senderPhone, "task_confirm", partial);
  return summarizeTask(partial, partial.client_name, partial.staff_name);
}

// ========== COMMERCIAL ACTIVITY ==========

const ACTIVITY_KINDS = ["indicacao_recebida","reuniao_agendada","reuniao_realizada","reuniao_lead_anuncio","reuniao_lead_organico","reuniao_lead_indicacao","reuniao_lead_social_selling","follow_up","social_selling","contrato_fechado_indicacao"];
const ACTIVITY_LABELS: Record<string,string> = {
  indicacao_recebida: "Indicação recebida",
  reuniao_agendada: "Reunião agendada",
  reuniao_realizada: "Reunião realizada",
  reuniao_lead_anuncio: "Reunião — Lead de Anúncio",
  reuniao_lead_organico: "Reunião — Lead Orgânico",
  reuniao_lead_indicacao: "Reunião — Lead de Indicação",
  reuniao_lead_social_selling: "Reunião — Lead de Social Selling",
  follow_up: "Follow-up",
  social_selling: "Social selling",
  contrato_fechado_indicacao: "Contrato fechado via indicação",
};

function parseActivityKind(text: string): string | null {
  const t = text.toLowerCase().trim();
  if (ACTIVITY_KINDS.includes(t)) return t;
  // Reuniões segmentadas por origem do lead (checar antes dos genéricos)
  if (/reuni[aã]o.*(lead.*an[uú]ncio|lead.*ads|lead.*tr[aá]fego|an[uú]ncio|ads\b|tr[aá]fego pago)/i.test(t)) return "reuniao_lead_anuncio";
  if (/reuni[aã]o.*(lead.*org[aâ]nico|org[aâ]nico)/i.test(t)) return "reuniao_lead_organico";
  if (/reuni[aã]o.*(lead.*indica|indica[cç][aã]o|indicad)/i.test(t)) return "reuniao_lead_indicacao";
  if (/reuni[aã]o.*(lead.*social.?selling|social.?selling|prospec)/i.test(t)) return "reuniao_lead_social_selling";
  if (/indica[cç][aã]o.*(recebid|nova)|nova indica/i.test(t) || /^indica/i.test(t)) return "indicacao_recebida";
  if (/contrato.*fechad|fechei.*contrato|contrato.*indica/i.test(t)) return "contrato_fechado_indicacao";
  if (/reuni[aã]o.*agenda|agend.*reuni|marcad/i.test(t)) return "reuniao_agendada";
  if (/reuni[aã]o.*realiz|reuni[aã]o.*feit|fiz.*reuni/i.test(t)) return "reuniao_realizada";
  if (/follow.?up|fup/i.test(t)) return "follow_up";
  if (/social.?selling|prospec.*social|intera[cç][aã]o.*(insta|linkedin|dm)/i.test(t)) return "social_selling";
  // Map number prefixes (ordem precisa bater com a lista do menu)
  const numMap: Record<string,string> = {
    "1": "indicacao_recebida", "2": "reuniao_agendada", "3": "reuniao_realizada",
    "4": "reuniao_lead_anuncio", "5": "reuniao_lead_organico", "6": "reuniao_lead_indicacao",
    "7": "reuniao_lead_social_selling", "8": "follow_up", "9": "social_selling",
    "10": "contrato_fechado_indicacao",
  };
  if (numMap[t]) return numMap[t];
  return null;
}

async function resolveStaffByPhone(_supabase: any, _phone: string) {
  // profiles não tem coluna phone — sem auto-resolução por enquanto
  return null;
}

async function createActivity(supabase: any, accountId: string, payload: any) {
  const { data, error } = await supabase.from("commercial_activities").insert({
    account_id: accountId,
    staff_id: payload.staff_id || null,
    activity_date: payload.activity_date || new Date().toISOString().slice(0,10),
    kind: payload.kind,
    quantity: payload.quantity || 1,
    referrer_name: payload.referrer_name || null,
    referred_name: payload.referred_name || null,
    client_name: payload.client_name || null,
    contract_value: payload.contract_value || null,
    notes: payload.notes || null,
    source: "whatsapp_agent",
  }).select().single();
  if (error) throw error;
  return data;
}

function summarizeActivity(p: any): string {
  const dt = new Date((p.activity_date || new Date().toISOString().slice(0,10)) + "T00:00:00").toLocaleDateString("pt-BR");
  let s = `📋 *Confira o registro:*\n\n📌 *Tipo:* ${ACTIVITY_LABELS[p.kind]}\n📅 *Data:* ${dt}\n🔢 *Quantidade:* ${p.quantity || 1}`;
  if (p.staff_name) s += `\n👤 *Responsável:* ${p.staff_name}`;
  if (p.referrer_name) s += `\n🤝 *Indicador:* ${p.referrer_name}`;
  if (p.referred_name) s += `\n👥 *Indicado:* ${p.referred_name}`;
  if (p.client_name) s += `\n🏢 *Cliente:* ${p.client_name}`;
  if (p.contract_value) s += `\n💰 *Valor:* R$ ${Number(p.contract_value).toLocaleString("pt-BR")}`;
  if (p.notes) s += `\n🗒️ *Notas:* ${p.notes}`;
  s += `\n\nConfirmar? *sim* / *não*`;
  return s;
}

async function handleActivityFlow(supabase: any, session: any, text: string, instanceId: string, accountId: string, senderPhone: string): Promise<string> {
  const state: string = session.state;
  const partial: Record<string, any> = session.partial_data || {};
  const t = text.trim();

  if (state === "act_ask_kind") {
    const kind = parseActivityKind(t);
    if (!kind) return `⚠️ Tipo inválido. Escolha:\n1. Indicação recebida\n2. Reunião agendada\n3. Reunião realizada\n4. Follow-up\n5. Social selling\n6. Contrato fechado por indicação`;
    partial.kind = kind;
    await saveSession(supabase, instanceId, senderPhone, "act_ask_quantity", partial);
    return `🔢 *Quantidade?* (número, ex: 3) — ou "pular" para 1`;
  }

  if (state === "act_ask_quantity") {
    if (isSkip(t)) partial.quantity = 1;
    else {
      const n = parseInt(t.replace(/\D/g, ""));
      if (!n || n < 1) return "⚠️ Envie um número válido (ex: 3).";
      partial.quantity = n;
    }
    await saveSession(supabase, instanceId, senderPhone, "act_ask_date", partial);
    return `📅 *Data?* (hoje, ontem, dd/mm) — ou "pular" para hoje`;
  }

  if (state === "act_ask_date") {
    if (isSkip(t) || /^hoje$/i.test(t)) partial.activity_date = new Date().toISOString().slice(0,10);
    else if (/^ontem$/i.test(t)) { const d = new Date(); d.setDate(d.getDate()-1); partial.activity_date = d.toISOString().slice(0,10); }
    else { const d = parseDueDate(t); if (!d) return "⚠️ Data não reconhecida. Tente: hoje, ontem, 25/06."; partial.activity_date = d; }

    if (partial.kind === "indicacao_recebida" || partial.kind === "contrato_fechado_indicacao") {
      await saveSession(supabase, instanceId, senderPhone, "act_ask_referrer", partial);
      return `🤝 *Quem indicou?* (nome)`;
    }
    await saveSession(supabase, instanceId, senderPhone, "act_ask_notes", partial);
    return `🗒️ *Observações?* — ou "pular"`;
  }

  if (state === "act_ask_referrer") {
    partial.referrer_name = t;
    if (partial.kind === "indicacao_recebida") {
      await saveSession(supabase, instanceId, senderPhone, "act_ask_referred", partial);
      return `👥 *Quem é o indicado?* (nome) — ou "pular"`;
    }
    // contrato_fechado_indicacao → cliente + valor
    await saveSession(supabase, instanceId, senderPhone, "act_ask_client", partial);
    return `🏢 *Qual o cliente que fechou?*`;
  }

  if (state === "act_ask_referred") {
    partial.referred_name = isSkip(t) ? null : t;
    await saveSession(supabase, instanceId, senderPhone, "act_ask_notes", partial);
    return `🗒️ *Observações?* — ou "pular"`;
  }

  if (state === "act_ask_client") {
    partial.client_name = t;
    await saveSession(supabase, instanceId, senderPhone, "act_ask_value", partial);
    return `💰 *Valor do contrato (R$)?* — ou "pular"`;
  }

  if (state === "act_ask_value") {
    if (!isSkip(t)) {
      const v = parseFloat(t.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, ""));
      if (!isNaN(v) && v > 0) partial.contract_value = v;
    }
    await saveSession(supabase, instanceId, senderPhone, "act_ask_notes", partial);
    return `🗒️ *Observações?* — ou "pular"`;
  }

  if (state === "act_ask_notes") {
    partial.notes = isSkip(t) ? null : t;
    await saveSession(supabase, instanceId, senderPhone, "act_confirm", partial);
    return summarizeActivity(partial);
  }

  if (state === "act_confirm") {
    if (/^(sim|s|ok|confirmar|confirma|yes|y)$/i.test(t)) {
      try {
        await createActivity(supabase, accountId, partial);
        await deleteSession(supabase, instanceId, senderPhone);
        return `✅ *Atividade registrada!*\n\n📌 ${ACTIVITY_LABELS[partial.kind]}\n🔢 Qtd: ${partial.quantity || 1}`;
      } catch (e: any) {
        await deleteSession(supabase, instanceId, senderPhone);
        return `❌ Erro: ${e.message || e}`;
      }
    }
    if (/^(n|não|nao|cancelar|cancel)$/i.test(t)) {
      await deleteSession(supabase, instanceId, senderPhone);
      return "❌ Registro cancelado.";
    }
    return "Responda *sim* ou *não*.";
  }

  await deleteSession(supabase, instanceId, senderPhone);
  return "Sessão reiniciada.";
}

async function startActivityFlow(supabase: any, instanceId: string, senderPhone: string, accountId: string, extracted: any): Promise<string> {
  const partial: Record<string, any> = {};

  // Identifica responsável pelo telefone do remetente
  const staff = await resolveStaffByPhone(supabase, senderPhone);
  if (staff) { partial.staff_id = staff.id; partial.staff_name = staff.name; }

  if (extracted.activity_kind) {
    const k = parseActivityKind(extracted.activity_kind);
    if (k) partial.kind = k;
  }
  if (extracted.quantity && Number(extracted.quantity) > 0) partial.quantity = Number(extracted.quantity);
  if (extracted.referrer_name) partial.referrer_name = extracted.referrer_name;
  if (extracted.referred_name) partial.referred_name = extracted.referred_name;
  if (extracted.client_name) partial.client_name = extracted.client_name;
  if (extracted.contract_value && Number(extracted.contract_value) > 0) partial.contract_value = Number(extracted.contract_value);
  if (extracted.notes) partial.notes = extracted.notes;
  if (extracted.activity_date_text) {
    const t = String(extracted.activity_date_text).toLowerCase();
    if (/hoje/.test(t)) partial.activity_date = new Date().toISOString().slice(0,10);
    else if (/ontem/.test(t)) { const d = new Date(); d.setDate(d.getDate()-1); partial.activity_date = d.toISOString().slice(0,10); }
    else { const d = parseDueDate(t); if (d) partial.activity_date = d; }
  }
  // Horário vai para as observações (a tabela não tem campo de hora)
  if (extracted.activity_time_text) {
    const timeNote = `Horário: ${String(extracted.activity_time_text).trim()}`;
    partial.notes = partial.notes ? `${partial.notes} | ${timeNote}` : timeNote;
  }

  // Fast-path one-shot: se o kind foi identificado, aplica defaults nos opcionais
  // e pula direto para a confirmação. Só pergunta o que for OBRIGATÓRIO.
  if (partial.kind) {
    if (!partial.quantity) partial.quantity = 1;
    if (!partial.activity_date) partial.activity_date = new Date().toISOString().slice(0,10);
  }

  // Próximo passo
  if (!partial.kind) {
    await saveSession(supabase, instanceId, senderPhone, "act_ask_kind", partial);
    return "📊 Vamos registrar uma atividade!\n\nEscolha o tipo:\n1. Indicação recebida\n2. Reunião agendada\n3. Reunião realizada\n4. Reunião — Lead de Anúncio\n5. Reunião — Lead Orgânico\n6. Reunião — Lead de Indicação\n7. Reunião — Lead de Social Selling\n8. Follow-up\n9. Social selling\n10. Contrato fechado por indicação";
  }
  if ((partial.kind === "indicacao_recebida" || partial.kind === "contrato_fechado_indicacao") && !partial.referrer_name) {
    await saveSession(supabase, instanceId, senderPhone, "act_ask_referrer", partial);
    return `🤝 Quem indicou? (nome)`;
  }
  if (partial.kind === "contrato_fechado_indicacao" && !partial.client_name) {
    await saveSession(supabase, instanceId, senderPhone, "act_ask_client", partial);
    return `🏢 Qual o cliente?`;
  }
  if (partial.kind === "contrato_fechado_indicacao" && partial.contract_value === undefined) {
    await saveSession(supabase, instanceId, senderPhone, "act_ask_value", partial);
    return `💰 Valor do contrato? — ou "pular"`;
  }
  await saveSession(supabase, instanceId, senderPhone, "act_confirm", partial);
  return summarizeActivity(partial);
}



serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const payload = await req.json();
    const event = payload.event as string;
    if (event !== "MESSAGES_UPSERT" && event !== "messages.upsert") return new Response(JSON.stringify({ skip: "not_message" }), { headers: corsHeaders });

    const instanceName = (payload.instance || "").toLowerCase().trim().replace(/\s+/g, "-");
    if (!instanceName) return new Response(JSON.stringify({ skip: "no_instance" }), { headers: corsHeaders });

    const { data: instanceRow } = await supabase.from("whatsapp_instances").select("id, account_id, is_agent_instance, openai_model").eq("instance_name", instanceName).maybeSingle();
    if (!instanceRow?.account_id || !instanceRow.is_agent_instance) return new Response(JSON.stringify({ skip: "not_agent" }), { headers: corsHeaders });

    const accountId = instanceRow.account_id;
    const instanceId = instanceRow.id;
    const model = instanceRow.openai_model || "gpt-4o-mini";

    const data = payload.data;
    const messages: any[] = Array.isArray(data) ? data : data?.messages && Array.isArray(data.messages) ? data.messages : data ? [data] : [];

    for (const msg of messages) {
      if (msg?.key?.fromMe === true) continue;
      const remoteJid = msg?.key?.remoteJid || "";
      if (remoteJid.includes("@g.us") || remoteJid.includes("@broadcast")) continue;
      const senderPhone = remoteJid.includes("@s.whatsapp.net") ? remoteJid.replace("@s.whatsapp.net", "") : null;
      if (!senderPhone || !/^\d+$/.test(senderPhone)) continue;

      const message = msg?.message || {};
      let textToProcess: string | null = null;
      let isAudio = false;

      if (message.conversation) textToProcess = message.conversation;
      else if (message.extendedTextMessage?.text) textToProcess = message.extendedTextMessage.text;
      else if (message.audioMessage) {
        isAudio = true;
        const base64 = await getAudioBase64FromEvolution(instanceName, msg);
        if (!base64) { await sendWhatsAppReply(instanceName, senderPhone, "❌ Não consegui acessar o áudio. Tente como texto."); continue; }
        textToProcess = await transcribeWithWhisper(base64, message.audioMessage.mimetype || "audio/ogg");
        if (!textToProcess) { await sendWhatsAppReply(instanceName, senderPhone, "❌ Não consegui transcrever. Envie como texto."); continue; }
      }

      if (!textToProcess?.trim()) continue;

      // Sessão ativa?
      const session = await loadSession(supabase, instanceId, senderPhone);
      if (session) {
        const reply = await handleConversation(supabase, session, textToProcess, instanceId, accountId, senderPhone, isAudio);
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      // Classifica intenção
      const { intent, extracted } = await classifyIntent(textToProcess, model);
      console.log("Intent:", intent, "| Extracted:", JSON.stringify(extracted));

      if (intent === "complete_task") {
        const reply = await startCompleteTaskFlow(supabase, instanceId, senderPhone, extracted || {});
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      if (intent === "query_tasks") {
        const reply = await startQueryTasksFlow(supabase, instanceId, senderPhone, extracted || {});
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      if (intent === "create_task") {
        const reply = await startTaskFlow(supabase, instanceId, senderPhone, accountId, extracted || {});
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      if (intent === "log_activity") {
        const reply = await startActivityFlow(supabase, instanceId, senderPhone, accountId, extracted || {});
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      if (intent === "update_lead") {
        const updateContent = await callOpenAI(model, [
          { role: "system", content: `Extraia info de atualização de lead. Retorne JSON: { "search": string, "stage_name": string|null, "valor": number|null, "observacao": string|null, "instagram": string|null }` },
          { role: "user", content: textToProcess },
        ], true);
        let updateData: any = {};
        try { updateData = JSON.parse(updateContent); } catch { /* empty */ }

        if (!updateData.search) { await sendWhatsAppReply(instanceName, senderPhone, "⚠️ Não identifiquei qual lead atualizar. Informe o nome ou telefone.\n\nEx: _mover João Silva para Proposta Enviada_"); continue; }

        const onlyDigits = updateData.search.replace(/\D/g, "");
        let query = supabase.from("leads").select("id, nome, telefone, instagram, etapa_funil").eq("account_id", accountId);
        if (onlyDigits.length >= 8) query = query.eq("telefone", onlyDigits);
        else query = query.ilike("nome", `%${updateData.search}%`);
        const { data: found } = await query.limit(1).maybeSingle();

        if (!found) { await sendWhatsAppReply(instanceName, senderPhone, `❌ Lead "${updateData.search}" não encontrado.`); continue; }

        const updatePayload: Record<string, any> = { ultima_interacao_at: new Date().toISOString() };
        if (updateData.instagram) updatePayload.instagram = updateData.instagram.replace(/^@/, "");
        if (updateData.valor) updatePayload.valor = updateData.valor;
        if (updateData.observacao) updatePayload.observacoes = updateData.observacao;

        let movedStageName: string | null = null;
        if (updateData.stage_name) {
          const { stageId, stageName } = await resolveStage(supabase, accountId, updateData.stage_name);
          if (stageId) {
            updatePayload.stage_id = stageId; updatePayload.etapa_funil = stageName; movedStageName = stageName;
            if (stageName === "Ganho" || stageName === "Perdido") { updatePayload.closed_at = new Date().toISOString(); updatePayload.follow_up_date = null; }
            else updatePayload.closed_at = null;
          }
        }
        await supabase.from("leads").update(updatePayload).eq("id", found.id);
        let reply = `♻️ *Lead atualizado!*\n\n👤 ${found.nome}`;
        if (movedStageName) reply += `\n📊 Movido para: *${movedStageName}*`;
        if (updateData.instagram) reply += `\n📸 @${updateData.instagram.replace(/^@/, "")}`;
        await sendWhatsAppReply(instanceName, senderPhone, reply);
        continue;
      }

      if (intent === "create_lead") {
        if (extracted.nome && extracted.telefone) {
          const { lead, action } = await createOrUpdateLead(supabase, accountId, extracted, extracted.stage_name || null);
          await sendWhatsAppReply(instanceName, senderPhone, formatLeadSuccess(lead, action, isAudio));
          continue;
        }
        if (extracted.nome) {
          await saveSession(supabase, instanceId, senderPhone, "ask_phone", { nome: extracted.nome });
          await sendWhatsAppReply(instanceName, senderPhone, `Qual é o *telefone* de ${extracted.nome}? 📱\n_(Só os números, ex: 11999999999)_`);
          continue;
        }
        await saveSession(supabase, instanceId, senderPhone, "ask_name", {});
        await sendWhatsAppReply(instanceName, senderPhone, "👤 Ótimo! Qual é o *nome* do lead?");
        continue;
      }

      await sendWhatsAppReply(instanceName, senderPhone, `Olá! 👋 Posso te ajudar com:\n\n• *Adicionar lead* — "quero adicionar um lead"\n• *Mover card* — "mover João para Proposta"\n• *Criar tarefa* — "cria uma tarefa pro João de gravar reels amanhã"\n• *Concluir tarefa* — "concluir tarefa gravar reels" ou "concluir 2" após listar\n• *Minhas tarefas* — "minhas tarefas hoje", "tenho algo atrasado?", "o que vence amanhã?", "tarefas dessa semana"\n• *Filtros* — "tarefas do cliente X", "tarefas de tráfego pago", "quantas tarefas tenho?"\n• *Registrar atividade* — "fiz 5 follow-ups hoje", "indicação do Pedro: João"\n• *Áudio* — grave um áudio com as informações\n\nComo posso ajudar?`);
    }

    return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Erro no agente CRM:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : "Unknown error" }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
