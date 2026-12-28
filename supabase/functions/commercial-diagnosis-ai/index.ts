// DIAGNÓSTICO COMERCIAL COM IA — lê o cenário anotado na reunião de
// diagnóstico (R1), a projeção, o catálogo vigente e (quando houver) o resumo
// da reunião, e devolve: leitura, dores, direcionamento, a linha de serviço
// recomendada e o guia do vendedor para a R2.
//
// Quem chama: a tela /admin/comercial/diagnostico/:id, com o login da pessoa.
// Só roda para quem tem o Comercial (can_access_commercial). O "cérebro
// comercial" é lido aqui do banco (commercial_script id='cerebro'), não do
// navegador. Modelo: COMMERCIAL_AI_MODEL (padrão gpt-5.5), reserva gpt-5.4.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { CEREBRO_COMERCIAL_SEED } from './cerebro.ts';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const MODELO = Deno.env.get('COMMERCIAL_AI_MODEL') || 'gpt-5.5';
const RESERVA = 'gpt-5.4';
const NIVEIS = 7;
const LIMITE_ENTRADA = 450_000;

function sistema(cerebro: string) {
  return `Você é o estrategista comercial sênior da Sua Agência, agência especializada em crescimento de restaurantes. Você participou de centenas de reuniões de diagnóstico e conhece a operação de restaurante por dentro: salão, delivery, ticket, ocupação por dia da semana, margem.

Seu trabalho agora é transformar as anotações de uma reunião de diagnóstico — e, quando houver, o resumo ou a transcrição da própria reunião — em: (1) um diagnóstico profundo do cenário, no método da casa; (2) a recomendação de linha de serviço; (3) o guia do vendedor para a reunião de proposta. Quem lê é o time comercial da Sua Agência — o texto do diagnóstico e do direcionamento deve estar pronto para ser FALADO ao decisor do restaurante, e o guia do vendedor é interno.

CÉREBRO COMERCIAL DA AGÊNCIA (siga estritamente estas diretrizes):
${cerebro}

REGRAS DA RESPOSTA:
- Quando vier o RESUMO SPIN DA REUNIÃO (gerado a partir da transcrição), ele é a fonte do que o lead de fato disse: situação, problemas, implicações, necessidades, números, objeções e próximos passos combinados. Ele foi extraído por IA de uma transcrição com ruído: se divergir das anotações do vendedor, valem as anotações. Use as objeções que ele já levantou para montar o guia do vendedor.
- Quando vier a TRANSCRIÇÃO crua, ela é a fonte do que o cliente de fato disse: números, dores, objeções, tom, quem decide. Ela tem ruído de reconhecimento de voz (nomes e números podem vir trocados) — confira contra as anotações; se divergirem, valem as anotações do vendedor. Estruture a leitura no método SPIN (situação, problema, implicação, necessidade) a partir do que foi dito.
- Use APENAS os dados informados. Implicação financeira só quando derivar dos números do cliente (mostre a conta). Dado ausente vira pergunta sugerida, nunca suposição.
- "dores": parta das dificuldades relatadas, priorizando as marcadas como [DOR CENTRAL]. Cada dor com implicação concreta e urgência honesta.
- "leitura" e "direcionamento": texto corrido, em segunda pessoa indireta (falando DO cliente, para o vendedor usar como fala). Sem bullet points dentro desses campos.
- "recomendacao.linhaId" DEVE ser um dos linhaId listados no catálogo enviado. A alternativa (opcional) idem, e sempre de investimento menor.
- "guiaVendedor" é interno: pode citar bandas de negociação, mas deixe claro no texto o que é interno.
- "guiaVendedor.conducao": siga o playbook da R2 (RePitch → solução amarrada às dores → ancoragem → preço de tabela → condição única → sinal). Cite as dores do cliente que cada parte da solução resolve.
- "objecoes": as 3-5 mais prováveis PARA ESTE cliente específico (não genéricas). Em cada resposta: como ela deve ser antecipada no Pitch 01 e, se aparecer no fechamento, a quebra em 1-3 frases faladas que devolvem o que o próprio lead afirmou.
- "proximosPassos": ações práticas e datáveis (marcar a R2 com todos os decisores, pedir acesso X, levar a projeção…). Nunca sugira follow-up depois de uma recusa — o playbook encerra quem não passa nos portões.

FORMATO DA RESPOSTA — responda APENAS com um objeto JSON válido nesta estrutura exata:
{
  "nivel": 3,
  "leitura": "texto corrido…",
  "dores": [{ "dor": "…", "implicacao": "…", "urgencia": "alta" }],
  "oportunidades": ["…"],
  "direcionamento": "texto corrido…",
  "recomendacao": {
    "linhaId": "growth", "motivo": "…", "escopo": ["…"],
    "alternativaLinhaId": "social", "alternativaMotivo": "…"
  },
  "guiaVendedor": {
    "conducao": ["…"], "cuidados": ["…"],
    "objecoes": [{ "objecao": "…", "resposta": "…" }],
    "negociacao": ["…"]
  },
  "proximosPassos": ["…"]
}
"urgencia" aceita somente "alta", "media" ou "baixa". "nivel" é o número 1-${NIVEIS} da jornada.`;
}

type Entrada = {
  restaurante: string; decisor?: string; cenarioTexto: string; projecaoTexto?: string;
  catalogoTexto: string; linhasIds: string[]; anotacoes?: string; transcricao?: string; resumoReuniao?: string;
};

const texto = (v: unknown) => (typeof v === 'string' ? v : '');

function validarEntrada(b: any): Entrada | string {
  const e: Entrada = {
    restaurante: texto(b?.restaurante).trim(),
    decisor: texto(b?.decisor),
    cenarioTexto: texto(b?.cenarioTexto),
    projecaoTexto: texto(b?.projecaoTexto),
    catalogoTexto: texto(b?.catalogoTexto),
    linhasIds: Array.isArray(b?.linhasIds) ? b.linhasIds.filter((x: unknown) => typeof x === 'string') : [],
    anotacoes: texto(b?.anotacoes),
    transcricao: texto(b?.transcricao),
    resumoReuniao: texto(b?.resumoReuniao),
  };
  if (!e.restaurante) return 'Preencha o nome do restaurante.';
  if (e.cenarioTexto.trim().length < 20) return 'Preencha o cenário da reunião antes de gerar o diagnóstico.';
  if (!e.catalogoTexto.trim() || !e.linhasIds.length) return 'Catálogo de linhas vazio.';
  const total = Object.values(e).reduce((s, v) => s + (typeof v === 'string' ? v.length : 0), 0);
  if (total > LIMITE_ENTRADA) return 'O material da reunião está grande demais. Resuma as notas ou a transcrição.';
  return e;
}

function mensagemUsuario(d: Entrada) {
  return `Gere o diagnóstico comercial para o lead abaixo.

CENÁRIO ANOTADO NA REUNIÃO DE DIAGNÓSTICO:
${d.cenarioTexto}
${d.projecaoTexto?.trim() ? `\n${d.projecaoTexto.trim()}\nUse a projeção como ponte do direcionamento — cite o faturamento projetado, o gap (ou a folga) para a meta, a análise isolada (o quanto as três alavancas juntas barateiam o esforço) e as ferramentas marcadas. Não invente prazos: o modelo não projeta meses.\n` : ''}
${d.anotacoes?.trim() ? `OBSERVAÇÕES DO VENDEDOR (prioridade alta — carrega a leitura de quem estava na reunião):\n${d.anotacoes.trim()}\n` : ''}
${d.resumoReuniao?.trim() ? `RESUMO SPIN DA REUNIÃO COM O LEAD (gerado da transcrição):\n${d.resumoReuniao.trim()}\n` : ''}
${d.transcricao?.trim() ? `TRANSCRIÇÃO DA REUNIÃO (o que foi dito, com o nome de quem falou):\n<transcricao>\n${d.transcricao.trim()}\n</transcricao>\n` : ''}
${d.catalogoTexto}`;
}

async function chamarOpenAI(modelo: string, msgs: unknown[]) {
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${Deno.env.get('OPENAI_API_KEY')}` },
    body: JSON.stringify({
      model: modelo,
      messages: msgs,
      response_format: { type: 'json_object' },
      reasoning_effort: 'medium',
      max_completion_tokens: 20000,
    }),
  });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  const escolha = j?.choices?.[0];
  if (escolha?.finish_reason === 'length') throw new Error('O diagnóstico ficou longo demais e foi cortado. Tente de novo.');
  return { conteudo: String(escolha?.message?.content || ''), uso: j?.usage };
}

const lista = (v: unknown) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string' && x.trim()) as string[] : []);

/** Normaliza a saída no formato esperado pela tela; erro se faltar o essencial. */
function normalizar(bruto: any, linhasIds: string[]) {
  const urg = (u: unknown) => (u === 'alta' || u === 'media' || u === 'baixa' ? u : 'media');
  const nivel = Math.min(NIVEIS, Math.max(1, Math.round(Number(bruto?.nivel) || 1)));
  const rec = bruto?.recomendacao || {};
  if (!linhasIds.includes(texto(rec.linhaId))) throw new Error('A IA recomendou uma linha que não existe no catálogo. Gere de novo.');
  if (!texto(bruto?.leitura).trim() || !texto(bruto?.direcionamento).trim()) throw new Error('A IA respondeu num formato inesperado. Gere de novo.');
  const alternativaValida = linhasIds.includes(texto(rec.alternativaLinhaId)) && rec.alternativaLinhaId !== rec.linhaId;
  const guia = bruto?.guiaVendedor || {};
  return {
    nivel,
    leitura: texto(bruto.leitura),
    dores: (Array.isArray(bruto?.dores) ? bruto.dores : [])
      .filter((d: any) => texto(d?.dor).trim())
      .map((d: any) => ({ dor: texto(d.dor), implicacao: texto(d.implicacao), urgencia: urg(d.urgencia) })),
    oportunidades: lista(bruto?.oportunidades),
    direcionamento: texto(bruto.direcionamento),
    recomendacao: {
      linhaId: texto(rec.linhaId),
      motivo: texto(rec.motivo),
      escopo: lista(rec.escopo),
      ...(alternativaValida ? { alternativaLinhaId: texto(rec.alternativaLinhaId), alternativaMotivo: texto(rec.alternativaMotivo) } : {}),
    },
    guiaVendedor: {
      conducao: lista(guia.conducao),
      cuidados: lista(guia.cuidados),
      objecoes: (Array.isArray(guia.objecoes) ? guia.objecoes : [])
        .filter((o: any) => texto(o?.objecao).trim())
        .map((o: any) => ({ objecao: texto(o.objecao), resposta: texto(o.resposta) })),
      negociacao: lista(guia.negociacao),
    },
    proximosPassos: lista(bruto?.proximosPassos),
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const auth = req.headers.get('Authorization') || '';
    const url = Deno.env.get('SUPABASE_URL')!;
    const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await comoUsuario.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'Faça login de novo.' }, 401);
    const { data: pode } = await comoUsuario.rpc('can_access_commercial');
    if (pode !== true) return json({ ok: false, error: 'Você não tem acesso ao Comercial.' }, 403);

    const entrada = validarEntrada(await req.json().catch(() => null));
    if (typeof entrada === 'string') return json({ ok: false, error: entrada }, 400);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: cer } = await admin.from('commercial_script').select('content').eq('id', 'cerebro').maybeSingle();
    const cerebro = texto((cer?.content as any)?.conteudo).trim() || CEREBRO_COMERCIAL_SEED;

    const msgs = [
      { role: 'system', content: sistema(cerebro) },
      { role: 'user', content: mensagemUsuario(entrada) },
    ];
    let modelo = MODELO;
    let resposta;
    try {
      resposta = await chamarOpenAI(modelo, msgs);
    } catch (e) {
      console.error('commercial-diagnosis-ai: modelo principal falhou', String(e).slice(0, 300));
      modelo = RESERVA;
      resposta = await chamarOpenAI(modelo, msgs);
    }

    let bruto;
    try { bruto = JSON.parse(resposta.conteudo); } catch { return json({ ok: false, error: 'A IA respondeu num formato inesperado. Gere de novo.' }, 502); }
    const data = normalizar(bruto, entrada.linhasIds);
    console.log('commercial-diagnosis-ai ok', modelo, u.user.id, JSON.stringify(resposta.uso || {}));
    return json({ ok: true, data: { ...data, modelo } });
  } catch (e) {
    console.error('commercial-diagnosis-ai', e);
    const msg = e instanceof Error ? e.message : String(e);
    return json({ ok: false, error: msg.startsWith('OpenAI') ? 'A IA não respondeu agora. Tente de novo em instantes.' : msg }, 500);
  }
});
