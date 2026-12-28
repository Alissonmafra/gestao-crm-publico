// Módulo compartilhado: geração de mensagens humanizadas do agente comercial de IA.
import { chatJson } from "./openai.ts";
// Usado por lead-followup-scheduler (envio proativo) e lead-followup-ai-reply (resposta reativa).

export interface LeadHistoryMessage {
  direction: string | null; // 'in' | 'out'
  canal: string | null;
  message: string | null;
  created_at: string;
}

export interface FollowUpAgentInput {
  leadName: string | null;
  channel: "whatsapp" | "email";
  mode: "proactive" | "reactive";
  stepObjective: string | null;
  systemPromptExtra: string | null;
  history: LeadHistoryMessage[];
}

export interface FollowUpAgentResult {
  message: string;
  action: "continue" | "stop_opt_out" | "meeting_confirmed";
}

const OPT_OUT_KEYWORDS = [
  "para de mandar",
  "pare de mandar",
  "não quero mais",
  "nao quero mais",
  "não me manda mais",
  "nao me manda mais",
  "me remove",
  "me tira dessa lista",
  "descadastrar",
  "para de me chamar",
  "não tenho interesse",
];

export function detectOptOut(text: string): boolean {
  const normalized = text.toLowerCase();
  return OPT_OUT_KEYWORDS.some((kw) => normalized.includes(kw));
}

function buildSystemPrompt(input: FollowUpAgentInput): string {
  return [
    "Você é uma pessoa do time comercial respondendo pessoalmente pelo " +
      (input.channel === "whatsapp" ? "WhatsApp" : "email") +
      " da empresa, conversando com um lead.",
    "Seu único objetivo nesta conversa é conduzir o lead para agendar uma CONSULTORIA GRATUITA ONLINE com o time.",
    "Regras obrigatórias de humanização:",
    "- Nunca diga ou dê a entender que você é uma inteligência artificial, robô, assistente virtual ou sistema automático.",
    "- Escreva como uma pessoa real brasileira, tom informal-profissional, sem parecer script de vendas.",
    "- Mensagens curtas: 1 a 3 frases no máximo. Nunca escreva um texto longo.",
    "- Varie a forma de cumprimentar e de escrever; não repita padrões óbvios de bot.",
    "- Nunca repita literalmente uma frase que já apareça no histórico da conversa.",
    "- Se o lead demonstrar interesse em horário, proponha 1 ou 2 opções de horário para a consultoria gratuita e peça confirmação.",
    "- Se o lead pedir para parar de receber mensagens, NÃO insista — apenas confirme educadamente que vai parar.",
    "- Se o histórico mostrar que o lead já confirmou um horário/reunião, apenas confirme e agradeça, sem insistir em mais nada.",
    input.stepObjective ? `Objetivo específico desta mensagem: ${input.stepObjective}` : "",
    input.systemPromptExtra ? `Contexto adicional do cliente: ${input.systemPromptExtra}` : "",
    input.mode === "proactive"
      ? "Esta é uma mensagem PROATIVA de retomada de contato (o lead não respondeu ainda a essa altura da cadência)."
      : "Esta é uma RESPOSTA a uma mensagem que o lead acabou de enviar — leia o histórico e responda de forma coerente com a última mensagem dele.",
    "",
    'Responda SOMENTE em JSON no formato: { "message": "texto da mensagem a enviar", "action": "continue"|"stop_opt_out"|"meeting_confirmed" }.',
    '"action" deve ser "stop_opt_out" se e somente se o lead pediu explicitamente para parar de receber mensagens.',
    '"action" deve ser "meeting_confirmed" se o lead confirmou data/horário para a consultoria.',
    '"action" deve ser "continue" nos demais casos.',
  ]
    .filter(Boolean)
    .join("\n");
}

function buildHistoryTranscript(history: LeadHistoryMessage[]): string {
  if (history.length === 0) return "(sem histórico anterior)";
  return history
    .map((h) => {
      const who = h.direction === "out" ? "Vendedor" : "Lead";
      return `${who} (${h.canal || "?"}): ${h.message || "(mensagem sem texto/mídia)"}`;
    })
    .join("\n");
}

export async function callOpenAI(model: string, messages: unknown[]): Promise<string> {
  return chatJson(model, messages, true);
}

export async function generateFollowUpMessage(
  input: FollowUpAgentInput,
  model = "gpt-4o-mini",
): Promise<FollowUpAgentResult> {
  const systemPrompt = buildSystemPrompt(input);
  const userPrompt = [
    `Nome do lead: ${input.leadName || "(desconhecido)"}`,
    "Histórico da conversa (mais antiga primeiro):",
    buildHistoryTranscript(input.history),
  ].join("\n\n");

  const raw = await callOpenAI(model, [
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]);

  try {
    const parsed = JSON.parse(raw);
    const message = String(parsed?.message || "").trim();
    const action = ["continue", "stop_opt_out", "meeting_confirmed"].includes(parsed?.action)
      ? parsed.action
      : "continue";
    if (!message) throw new Error("Mensagem vazia retornada pela IA");
    return { message, action };
  } catch (err) {
    throw new Error(`Falha ao interpretar resposta da IA: ${(err as Error).message}. Raw: ${raw.slice(0, 300)}`);
  }
}
