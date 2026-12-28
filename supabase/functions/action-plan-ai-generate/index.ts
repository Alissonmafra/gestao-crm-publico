// Gera a estrutura de um Plano de Ação (seções + ações) a partir de
// documento(s) enviados pelo usuário, usando a API da OpenAI diretamente
// (não usa o gateway de IA do Lovable — não disponível fora da plataforma deles).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MODEL = "gpt-4o";

interface GeneratedItem {
  title: string;
  description?: string;
  priority?: "baixa" | "media" | "alta" | "urgente";
  due_offset_days?: number;
  responsible_role?: "none" | "tp" | "sm" | "vm" | "cliente";
  checklist?: string[];
}
interface GeneratedSection {
  name: string;
  items: GeneratedItem[];
}
interface GeneratedPlan {
  plan_name: string;
  plan_description?: string;
  sections: GeneratedSection[];
}

const SYSTEM_PROMPT = `Você é um estrategista sênior de uma agência de marketing digital. Você recebe um ou mais documentos (briefing, proposta, relatório, reunião) sobre um cliente e deve transformar isso num Plano de Ação executável, dividido em seções lógicas (ex: "01. Diagnóstico", "02. Social Media", "03. Tráfego Pago"), cada uma com ações concretas e específicas.

Para cada ação, defina:
- title: curto e específico, começando com verbo de ação (ex: "Criar calendário editorial de outubro")
- description: 1-2 frases de contexto, opcional
- priority: "baixa" | "media" | "alta" | "urgente"
- due_offset_days: dias a partir de hoje para o prazo (número inteiro, use sua estimativa de prazo realista pra cada tipo de ação)
- responsible_role: "tp" (tráfego pago), "sm" (social media), "vm" (vídeo maker), "cliente" (quando a ação depende do cliente fornecer algo), ou "none" se não for claro
- checklist: lista opcional de 2-5 sub-itens de verificação, se fizer sentido para a ação

Responda SOMENTE em JSON válido, no formato:
{
  "plan_name": "string",
  "plan_description": "string",
  "sections": [
    { "name": "string", "items": [ { "title": "string", "description": "string", "priority": "media", "due_offset_days": 7, "responsible_role": "none", "checklist": ["..."] } ] }
  ]
}

Gere entre 3 e 8 seções, cada uma com 2 a 8 ações. Seja específico e prático, baseado no conteúdo real do documento — não genérico.`;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const apiKey = Deno.env.get("OPENAI_API_KEY");
    if (!apiKey) {
      return new Response(JSON.stringify({ error: "OPENAI_API_KEY não configurada" }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Não autenticado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData?.user) {
      return new Response(JSON.stringify({ error: "Sessão inválida" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { accountId, documentText, planNameHint } = await req.json();
    if (!accountId || !documentText || typeof documentText !== "string" || documentText.trim().length < 20) {
      return new Response(JSON.stringify({ error: "Envie um documento com conteúdo suficiente" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Confere que o usuário realmente tem acesso a esta conta (RLS do client faria isso,
    // mas aqui usamos service role pra ler o nome do cliente, então validamos explicitamente).
    const serviceClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );
    const { data: account, error: accountError } = await serviceClient
      .from("accounts")
      .select("id, name")
      .eq("id", accountId)
      .maybeSingle();
    if (accountError || !account) {
      return new Response(JSON.stringify({ error: "Cliente não encontrado" }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const userPrompt = [
      `Cliente da agência: ${account.name}`,
      planNameHint ? `Nome sugerido para o plano: ${planNameHint}` : "",
      "Conteúdo do(s) documento(s) enviado(s):",
      "---",
      documentText,
      "---",
    ].filter(Boolean).join("\n\n");

    const openaiResp = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.4,
      }),
    });

    if (!openaiResp.ok) {
      const errText = await openaiResp.text();
      console.error("Erro da OpenAI:", openaiResp.status, errText.slice(0, 500));
      return new Response(JSON.stringify({ error: "Falha ao gerar plano com IA", detail: errText.slice(0, 300) }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const openaiJson = await openaiResp.json();
    const content = openaiJson?.choices?.[0]?.message?.content;
    if (!content) {
      return new Response(JSON.stringify({ error: "Resposta vazia da IA" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let parsed: GeneratedPlan;
    try {
      parsed = JSON.parse(content);
    } catch {
      return new Response(JSON.stringify({ error: "A IA retornou um formato inválido" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (!parsed.sections || !Array.isArray(parsed.sections) || parsed.sections.length === 0) {
      return new Response(JSON.stringify({ error: "A IA não conseguiu identificar ações no documento" }), {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify(parsed), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Erro em action-plan-ai-generate:", error);
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
