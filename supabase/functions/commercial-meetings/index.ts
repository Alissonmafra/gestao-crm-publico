// REUNIÕES COMERCIAIS — o módulo de reuniões do Comercial (Fase 4, veio do
// Agência Hub: functions/reunioes-comerciais.js + reunioes.js).
//
// Toda reunião de venda é transcrita pelo Meet; aqui ela vira um resumo no
// método SPIN (situação, problema, implicação, necessidade) com os números, as
// objeções e os próximos passos. O diagnóstico puxa SÓ o resumo; a transcrição
// inteira fica em commercial_meeting_transcripts.
//
// QUAL REUNIÃO É COMERCIAL: o título. Toda reunião de venda tem "& Sua Agência"
// (é o nome que o agendamento gera) e nenhuma interna tem — as internas usam
// "- Sua Agência". Os padrões são editáveis (commercial_script 'reunioes-config');
// o que escapar se processa à mão pela tela ("Faltou alguma?").
//
// A MESMA reunião vem picada em vários registros do Meet (a sala esvazia e
// enche): agrupa-se por sala + dia e lê-se todas as partes, em ordem.
//
// UMA função, POST {acao, ...}:
//   varredura   (pg_cron, só com a service role key) todas as contas configuradas
//   listar      {dias, conta?}  as reuniões do Meet da conta do LOGIN de quem pede
//   processar   {registros, titulo, inicio, conta?}  resume um grupo (responde na hora)
//   sincronizar a varredura, só da conta de quem pede
//   colar       {texto, titulo, data}  resumo SPIN de um texto colado (sem Google)
//
// SEGURANÇA: a conta lida é sempre o e-mail do LOGIN (auth.users), nunca um
// campo que a pessoa edita. Gestor do Comercial pode ler outra conta, desde
// que ela esteja na configuração.
//
// ACESSO AO GOOGLE: conta de serviço com delegação em todo o domínio (só
// leitura), chave JSON em GOOGLE_MEET_SA_KEY_JSON. O JWT é assinado aqui
// (jose, RS256) e trocado por um token "agindo como" o usuário.
//
// LIMITES: o edge runtime self-hosted tem teto de CPU e de tempo de parede.
// Tudo aqui é rede (paginada, com concorrência limitada); o trabalho longo
// (IA) roda em EdgeRuntime.waitUntil com um orçamento de tempo.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { ErroGoogleAuth, tokenComoUsuario as tokenGoogleComoUsuario } from '../_shared/google-service-account.ts';

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void } | undefined;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

/** Erro com mensagem para a tela (pt-BR) e status HTTP. */
class ErroTela extends Error {
  constructor(msg: string, public status = 400) { super(msg); }
}

const DOMINIO = '@example.com';
const CONTAS_PADRAO = ['admin@example.com'];
const PADROES_PADRAO = ['& sua agência'];
/** Resumos por execução da varredura (cada um leva ~1 min de IA). */
const MAX_POR_EXECUCAO = 6;
/** Resumo que falha não fica tentando de hora em hora: depois disto, só pela tela. */
const MAX_TENTATIVAS = 3;
/** Teto de registros do Meet lidos numa listagem (60 dias de agenda cheia cabem). */
const MAX_REGISTROS = 600;
/** Orçamento de tempo do trabalho em segundo plano: depois disto não começa outro resumo. */
const ORCAMENTO_MS = 280_000;
/** "processando" há mais que isto = o trabalho morreu no meio (pode refazer). */
const PROCESSANDO_VENCE_MS = 10 * 60_000;
/** Texto que vai para a IA (uma reunião de 90 min tem ~85 mil caracteres). */
const LIMITE_IA = 400_000;
const LIMITE_GUARDADO = 900_000;
const MODELO = Deno.env.get('COMMERCIAL_MEETINGS_AI_MODEL') || 'gpt-5.5';
const RESERVA = 'gpt-5.4';
const ESCOPOS = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/meetings.space.readonly',
  'https://www.googleapis.com/auth/documents.readonly',
].join(' ');
const SEM_GOOGLE = 'Acesso ao Google ainda não liberado no Workspace: a leitura automática do Meet depende da autorização da conta de serviço (delegação em todo o domínio). Enquanto isso, use "Colar transcrição".';

const texto = (v: unknown): string => (typeof v === 'string' ? v : v == null ? '' : String(v));
const norm = (s: unknown) => texto(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const fmtDia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
const fmtHora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' });
const diaLocal = (iso: string) => fmtDia.format(new Date(iso));
const horaLocal = (iso: string) => fmtHora.format(new Date(iso));

// ---------------------------------------------------------------------------
// Google: token por delegação de domínio (mecânica em _shared/google-service-account.ts)
// ---------------------------------------------------------------------------

/** Token da conta de serviço AGINDO COMO `usuario`, pros escopos deste módulo. */
async function tokenComoUsuario(usuario: string): Promise<string> {
  try {
    return await tokenGoogleComoUsuario(usuario, ESCOPOS, SEM_GOOGLE);
  } catch (e) {
    if (e instanceof ErroGoogleAuth) throw new ErroTela(e.message, e.status);
    throw e;
  }
}

async function pegar(url: string, token: string): Promise<any> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) {
    const msg = texto(j?.error?.message) || `HTTP ${r.status}`;
    throw new Error(`${url.split('?')[0].split('/').slice(-1)[0]}: ${msg}`);
  }
  return j;
}

/** Roda `fn` em `itens` com no máximo `n` chamadas ao mesmo tempo. */
async function emLotes<T, R>(itens: T[], n: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const saida = new Array<R>(itens.length);
  let i = 0;
  const trabalhador = async () => { while (i < itens.length) { const k = i++; saida[k] = await fn(itens[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, itens.length) }, trabalhador));
  return saida;
}

/** Transcrição completa, já com o nome de quem falou. */
async function lerTranscricao(token: string, nomeTranscricao: string) {
  const falas: any[] = [];
  let pagina = '';
  let voltas = 0;
  do {
    const r = await pegar(
      `https://meet.googleapis.com/v2/${nomeTranscricao}/entries?pageSize=1000${pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''}`,
      token,
    );
    falas.push(...(r.transcriptEntries || []));
    pagina = r.nextPageToken || '';
  } while (pagina && ++voltas < 50);

  const nomes = new Map<string, string>();
  for (const p of new Set(falas.map((f) => texto(f.participant)).filter(Boolean))) nomes.set(p, 'Participante');
  await emLotes([...nomes.keys()], 6, async (participante) => {
    try {
      const p = await pegar(`https://meet.googleapis.com/v2/${participante}`, token);
      nomes.set(participante, texto(p.signedinUser?.displayName || p.anonymousUser?.displayName || p.phoneUser?.displayName) || 'Participante');
    } catch { /* fica "Participante" */ }
  });

  return {
    texto: falas.map((f) => `${nomes.get(texto(f.participant)) || '?'}: ${texto(f.text)}`).join('\n'),
    participantes: [...new Set(nomes.values())],
    falas: falas.length,
  };
}

// ---------------------------------------------------------------------------
// Agrupamento (puro — igual ao Hub)
// ---------------------------------------------------------------------------

type Registro = { nome: string; space: string; titulo: string; inicio: string; fim: string; transcritos: number; emPreparo: number };
type StatusGrupo = 'em-andamento' | 'pronta' | 'em-preparo' | 'sem-transcricao';
type Grupo = {
  chave: string; space: string; titulo: string; inicio: string; fim: string | null;
  registros: string[]; transcritos: number; emPreparo: number; emAndamento: boolean; status: StatusGrupo;
};

/** O título diz que é reunião de venda? */
function ehComercial(titulo: string, padroes: string[]) {
  const t = norm(titulo);
  return padroes.some((p) => p && t.includes(norm(p)));
}

/** Id estável do grupo: a sala + o dia. Reprocessar cai na mesma linha. */
function idDoGrupo(g: { space: string; inicio: string }) {
  return `${texto(g.space).split('/').pop()}_${diaLocal(g.inicio)}`;
}

function agruparReunioes(registros: Registro[]): Grupo[] {
  const grupos = new Map<string, Omit<Grupo, 'registros' | 'status'> & { registros: { nome: string; inicio: string }[] }>();
  for (const r of registros) {
    if (!r.inicio) continue;
    const chave = `${r.space}|${diaLocal(r.inicio)}`;
    const g = grupos.get(chave) || {
      chave, space: r.space, titulo: r.titulo, inicio: r.inicio, fim: r.fim || null,
      registros: [], transcritos: 0, emPreparo: 0, emAndamento: false,
    };
    g.registros.push({ nome: r.nome, inicio: r.inicio });
    if (r.inicio < g.inicio) g.inicio = r.inicio;
    if (!r.fim) g.emAndamento = true;
    else if (!g.fim || r.fim > g.fim) g.fim = r.fim;
    g.transcritos += r.transcritos;
    g.emPreparo += r.emPreparo;
    if (g.titulo.startsWith('(') && !r.titulo.startsWith('(')) g.titulo = r.titulo;
    grupos.set(chave, g);
  }
  return [...grupos.values()]
    .map((g) => ({
      ...g,
      registros: g.registros.sort((a, b) => a.inicio.localeCompare(b.inicio)).map((x) => x.nome),
      status: (g.emAndamento ? 'em-andamento'
        : g.transcritos ? (g.emPreparo ? 'em-preparo' : 'pronta')
        : g.emPreparo ? 'em-preparo' : 'sem-transcricao') as StatusGrupo,
    }))
    .sort((a, b) => b.inicio.localeCompare(a.inicio));
}

const contarTranscricoes = (ts: any[]) => ({
  transcritos: ts.filter((t) => !t.state || t.state === 'FILE_GENERATED').length,
  emPreparo: ts.filter((t) => t.state && t.state !== 'FILE_GENERATED').length,
});

/** As reuniões (agrupadas) de uma conta nos últimos `dias`. */
async function listarGrupos(token: string, dias: number) {
  const desde = new Date(Date.now() - dias * 864e5).toISOString();
  const porCodigo = new Map<string, string>();
  try {
    let pag = '';
    let voltas = 0;
    do {
      const cal = await pegar(
        'https://www.googleapis.com/calendar/v3/calendars/primary/events'
        + `?timeMin=${encodeURIComponent(desde)}&timeMax=${encodeURIComponent(new Date().toISOString())}&singleEvents=true&orderBy=startTime&maxResults=250`
        + (pag ? `&pageToken=${encodeURIComponent(pag)}` : ''),
        token,
      );
      for (const e of cal.items || []) {
        const cod = texto(e.conferenceData?.conferenceId) || texto(e.hangoutLink).split('/').pop();
        if (cod) porCodigo.set(cod, texto(e.summary));
      }
      pag = cal.nextPageToken || '';
    } while (pag && ++voltas < 12);
  } catch { /* sem agenda, títulos genéricos */ }

  const confs: any[] = [];
  let pagina = '';
  do {
    const r = await pegar(
      `https://meet.googleapis.com/v2/conferenceRecords?pageSize=100&filter=${encodeURIComponent(`start_time>="${desde}"`)}`
      + (pagina ? `&pageToken=${encodeURIComponent(pagina)}` : ''),
      token,
    );
    confs.push(...(r.conferenceRecords || []));
    pagina = r.nextPageToken || '';
  } while (pagina && confs.length < MAX_REGISTROS);
  const cortado = !!pagina;

  const codigoDaSala = new Map<string, string>();
  for (const space of new Set(confs.map((c) => texto(c.space)))) codigoDaSala.set(space, '');
  await emLotes([...codigoDaSala.keys()], 8, async (space) => {
    try { codigoDaSala.set(space, texto((await pegar(`https://meet.googleapis.com/v2/${space}`, token)).meetingCode)); }
    catch { /* sala sem código: título genérico */ }
  });
  const registros = await emLotes(confs, 8, async (c): Promise<Registro> => {
    let ts: any[] = [];
    try { ts = (await pegar(`https://meet.googleapis.com/v2/${c.name}/transcripts`, token)).transcripts || []; }
    catch { /* sem transcrição */ }
    return {
      nome: texto(c.name),
      space: texto(c.space),
      titulo: porCodigo.get(codigoDaSala.get(texto(c.space)) || '') || '(reunião fora da agenda)',
      inicio: texto(c.startTime),
      fim: texto(c.endTime),
      ...contarTranscricoes(ts),
    };
  });
  return { grupos: agruparReunioes(registros), cortado };
}

// ---------------------------------------------------------------------------
// O resumo SPIN
// ---------------------------------------------------------------------------

const SISTEMA = `Você é um analista comercial sênior da Sua Agência, agência de marketing para restaurantes. Lê a transcrição de uma reunião e resume, para alimentar o diagnóstico comercial e a gestão da conta do cliente.

A transcrição é automática e TEM RUÍDO: fala cruzada, palavras e números trocados. Trabalhe só com o que está claro. É melhor extrair pouco e certo do que muito e duvidoso.

PRIMEIRO decida o tipo da reunião:
- "diagnostico" (R1), "proposta" (R2) ou "retorno": é uma reunião de VENDA com um LEAD/prospect (ainda não é cliente fechado). Resuma no método SPIN Selling.
- "outra": qualquer outra coisa — inclusive reunião de ROTINA com um cliente que JÁ FECHOU contrato (onboarding, kick off, apresentação de resultados, alinhamento) ou uma reunião puramente interna da equipe. Nesses casos NÃO force o SPIN: preencha os campos de reunião de cliente abaixo em vez disso.

Regras:
- Nunca invente número, nome ou fato. Número só se foi dito; se soar duvidoso, diga "aprox." ou deixe de fora.
- SPIN (só quando tipo é diagnostico/proposta/retorno) pelo que o LEAD disse (não pelo que o vendedor ofereceu):
  · situação: como o restaurante é hoje (operação, canais, equipe, faturamento, ticket);
  · problema: o que trava, o que incomoda;
  · implicação: o que esse problema custa ou vai custar (dinheiro, tempo, risco);
  · necessidade: o que ele quer alcançar / o que resolveria.
- Objeções: dúvidas ou resistências do lead, nas palavras dele quando possível.
- Próximos passos (venda): o que ficou combinado (data, envio, nova reunião).
- Quando tipo é "outra" E é mesmo uma reunião com um cliente (ehReuniaoDeCliente=true): classifique subTipoCliente, escreva um resumo curto, o que ficou COMBINADO/decidido, PENDÊNCIAS (preocupações ou pontos em aberto do cliente) e, principalmente, as TAREFAS que surgiram na conversa (o que alguém da agência ou do cliente se comprometeu a fazer) — cada tarefa com título curto e, se der, uma descrição de 1 linha. Não invente tarefa que não foi dita.
- Se a reunião for puramente interna da equipe (só gente da Sua Agência, sem cliente nenhum presente ou relevante), marque ehReuniaoDeCliente=false, subTipoCliente="alinhamento_equipe" e PREENCHA os mesmos campos de reunião de rotina (resumo, combinados, pendências e tarefas sugeridas), só que sobre a própria equipe — não deixe vazio.
- Português do Brasil, direto, frases curtas.`;

const FORMATO = `Devolva APENAS um JSON:
{
  "tipo": "diagnostico" | "proposta" | "retorno" | "outra",
  "lead": { "nome": "quem é o lead ou null", "restaurante": "nome do negócio ou null", "cidade": "se dita, senão null" },
  "resumo": "3 a 5 linhas: quem é, o que busca e como a reunião terminou",
  "spin": {
    "situacao": ["…"], "problema": ["…"], "implicacao": ["…"], "necessidade": ["…"]
  },
  "numeros": [{ "rotulo": "Faturamento mensal", "valor": "R$ 120 mil" }],
  "objecoes": ["…"],
  "proximosPassos": ["…"],
  "temperatura": "quente" | "morna" | "fria",
  "temperaturaMotivo": "1 linha: por que essa temperatura",
  "ehReuniaoDeCliente": true | false,
  "subTipoCliente": "onboarding" | "kickoff" | "resultados" | "alinhamento" | "alinhamento_equipe" | "outra_rotina" | null,
  "clienteNome": "nome do cliente/empresa, se identificado, senão null",
  "combinados": ["…"],
  "pendencias": ["…"],
  "tarefasSugeridas": [{ "titulo": "…", "descricao": "1 linha ou null" }]
}`;

async function chamarOpenAI(modelo: string, transcricao: string) {
  const chave = Deno.env.get('OPENAI_API_KEY');
  if (!chave) throw new Error('OPENAI_API_KEY não configurada.');
  const r = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${chave}` },
    body: JSON.stringify({
      model: modelo,
      messages: [
        { role: 'system', content: SISTEMA },
        { role: 'user', content: `${FORMATO}\n\nTRANSCRIÇÃO:\n${transcricao}` },
      ],
      response_format: { type: 'json_object' },
      reasoning_effort: 'low',
      max_completion_tokens: 12000,
    }),
  });
  if (!r.ok) throw new Error(`OpenAI ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const j = await r.json();
  const escolha = j?.choices?.[0];
  if (escolha?.finish_reason === 'length') throw new Error('O resumo ficou longo demais e foi cortado.');
  return { conteudo: texto(escolha?.message?.content), modelo: texto(j?.model) || modelo };
}

async function resumirSpin(transcricao: string) {
  let out;
  try { out = await chamarOpenAI(MODELO, transcricao.slice(0, LIMITE_IA)); }
  catch (e) {
    console.error('commercial-meetings: modelo principal falhou', String(e).slice(0, 300));
    out = await chamarOpenAI(RESERVA, transcricao.slice(0, LIMITE_IA));
  }
  const bruto = out.conteudo;
  const i = bruto.indexOf('{');
  const f = bruto.lastIndexOf('}');
  if (i < 0 || f <= i) throw new Error('A IA não devolveu JSON válido.');
  const j = JSON.parse(bruto.slice(i, f + 1));
  const lista = (v: unknown) => (Array.isArray(v) ? v.map(texto).filter(Boolean) : []);
  return {
    tipo: ['diagnostico', 'proposta', 'retorno'].includes(j.tipo) ? j.tipo : 'outra',
    lead: { nome: texto(j.lead?.nome), restaurante: texto(j.lead?.restaurante), cidade: texto(j.lead?.cidade) },
    resumo: texto(j.resumo),
    spin: {
      situacao: lista(j.spin?.situacao), problema: lista(j.spin?.problema),
      implicacao: lista(j.spin?.implicacao), necessidade: lista(j.spin?.necessidade),
    },
    numeros: (Array.isArray(j.numeros) ? j.numeros : [])
      .map((n: any) => ({ rotulo: texto(n?.rotulo), valor: texto(n?.valor) })).filter((n: any) => n.rotulo && n.valor),
    objecoes: lista(j.objecoes),
    proximosPassos: lista(j.proximosPassos),
    temperatura: ['quente', 'morna', 'fria'].includes(j.temperatura) ? j.temperatura : null,
    temperaturaMotivo: texto(j.temperaturaMotivo),
    // reunião de rotina com cliente (tipo 'outra'): só populado quando a IA confirma que é
    ehReuniaoDeCliente: j.ehReuniaoDeCliente === true,
    subTipoCliente: ['onboarding', 'kickoff', 'resultados', 'alinhamento', 'alinhamento_equipe', 'outra_rotina'].includes(j.subTipoCliente) ? j.subTipoCliente : null,
    clienteNome: texto(j.clienteNome),
    combinados: lista(j.combinados),
    pendencias: lista(j.pendencias),
    tarefasSugeridas: (Array.isArray(j.tarefasSugeridas) ? j.tarefasSugeridas : [])
      .map((t: any) => ({ titulo: texto(t?.titulo).slice(0, 200), descricao: texto(t?.descricao).slice(0, 500) || null }))
      .filter((t: any) => t.titulo)
      .slice(0, 20),
    // quem resumiu de fato (pode ter sido a reserva)
    modelo: out.modelo,
  };
}

/** Reunião de rotina (com cliente ou puramente interna): some do Comercial, aparece nas Reuniões. */
function ehRotinaNaoComercial(resumo: { tipo?: string; ehReuniaoDeCliente?: boolean; subTipoCliente?: string | null }) {
  return resumo.tipo === 'outra' && (resumo.ehReuniaoDeCliente === true || resumo.subTipoCliente === 'alinhamento_equipe');
}

type TarefaSugerida = { titulo: string; descricao: string | null };
type TarefaSugeridaArmazenada = TarefaSugerida & {
  id: string; status: 'pendente' | 'aprovada' | 'rejeitada';
  accountId?: string | null; responsavelId?: string | null; taskId?: string | null;
};

/**
 * Tarefa já aprovada/rejeitada fica como está (a decisão não se mexe mais);
 * as pendentes são substituídas pelo que saiu deste resumo (reprocessar
 * atualiza as sugestões em aberto, sem duplicar o que já foi decidido).
 */
function mesclarTarefasSugeridas(atuais: unknown, novas: TarefaSugerida[]): TarefaSugeridaArmazenada[] {
  const existentes = Array.isArray(atuais) ? (atuais as TarefaSugeridaArmazenada[]) : [];
  const decididas = existentes.filter((t) => t?.status === 'aprovada' || t?.status === 'rejeitada');
  const jaDecididas = new Set(decididas.map((t) => norm(t.titulo)));
  const pendentesNovas = novas
    .filter((t) => !jaDecididas.has(norm(t.titulo)))
    .map((t): TarefaSugeridaArmazenada => ({ id: hexAleatorio(6), titulo: t.titulo, descricao: t.descricao, status: 'pendente' }));
  return [...decididas, ...pendentesNovas];
}

// ---------------------------------------------------------------------------
// Banco
// ---------------------------------------------------------------------------

type Linha = { id: string; data: Record<string, any>; inicio: string; ignorada: boolean; status: string; updated_at: string };

async function lerLinha(db: SupabaseClient, id: string): Promise<Linha | null> {
  const { data, error } = await db.from('commercial_meetings').select('id, data, inicio, ignorada, status, updated_at').eq('id', id).maybeSingle();
  if (error) throw error;
  return (data as Linha) || null;
}

/** Grava a reunião juntando com o que já existe (equivale ao set(..., {merge: true}) do Hub). */
async function gravar(
  db: SupabaseClient, id: string, atual: Linha | null,
  campos: { data?: Record<string, unknown>; remover?: string[]; status: string; ignorada?: boolean; inicio?: string },
) {
  const data: Record<string, unknown> = { ...(atual?.data || {}), ...(campos.data || {}), id };
  for (const k of campos.remover || []) delete data[k];
  delete data.status; delete data.ignorada;
  const linha: Record<string, unknown> = {
    id, data, status: campos.status,
    inicio: campos.inicio || texto(data.inicio) || atual?.inicio || new Date().toISOString(),
  };
  if (campos.ignorada !== undefined) linha.ignorada = campos.ignorada;
  const { error } = await db.from('commercial_meetings').upsert(linha, { onConflict: 'id' });
  if (error) throw new Error(`gravar reunião: ${error.message}`);
}

/** "processando" recente = alguém está resumindo agora. */
const processandoVivo = (a: Linha | null) =>
  !!a && a.status === 'processando' && Date.now() - Date.parse(a.updated_at) < PROCESSANDO_VENCE_MS;

/** O grupo precisa de (novo) resumo? */
function precisaResumir(a: Linha | null, grupo: Grupo, forcar: boolean) {
  if (forcar) return true;
  if (!a) return true;
  if (a.status === 'processando') return !processandoVivo(a);
  if (a.status === 'erro') return (Number(a.data?.tentativas) || 0) < MAX_TENTATIVAS;
  const vistos = Number(a.data?.transcritosVistos ?? a.data?.partes ?? 0);
  return !(a.status === 'processada' && vistos >= grupo.transcritos);
}

/**
 * Quando o Meet não gerou transcrição nativa, o Google Calendar às vezes
 * tem anexado ao evento as "Anotações do Gemini" (um Doc à parte, com abas
 * Notas rápidas / Notas completas / Transcrição) — acha o anexo certo pelo
 * horário do grupo (±2h) e, se tiver, pelo título batendo com a agenda.
 */
async function buscarAnexoGemini(token: string, grupo: Grupo): Promise<{ fileId: string; titulo: string } | null> {
  if (!grupo.inicio) return null;
  const desde = new Date(Date.parse(grupo.inicio) - 2 * 3600_000).toISOString();
  const ate = new Date(Date.parse(grupo.fim || grupo.inicio) + 2 * 3600_000).toISOString();
  let cal: any;
  try {
    cal = await pegar(
      'https://www.googleapis.com/calendar/v3/calendars/primary/events'
      + `?timeMin=${encodeURIComponent(desde)}&timeMax=${encodeURIComponent(ate)}&singleEvents=true&orderBy=startTime&maxResults=50`,
      token,
    );
  } catch { return null; }
  const alvo = norm(grupo.titulo);
  const semAgenda = !alvo || grupo.titulo.startsWith('(');
  for (const e of cal.items || []) {
    const anexo = ((e.attachments || []) as any[]).find((a) =>
      texto(a.mimeType) === 'application/vnd.google-apps.document' && norm(a.title).includes('gemini'));
    if (anexo && (semAgenda || norm(e.summary) === alvo)) {
      return { fileId: texto(anexo.fileId), titulo: texto(anexo.title) };
    }
  }
  return null;
}

/** Texto puro da aba "Transcrição" (ou a 1ª aba) de um Doc de Anotações do Gemini. */
async function lerAnotacoesGemini(token: string, fileId: string): Promise<string> {
  const doc = await pegar(`https://docs.googleapis.com/v1/documents/${fileId}?includeTabsContent=true`, token);
  const abas = (doc.tabs || []) as any[];
  const aba = abas.find((t) => norm(t.tabProperties?.title).includes('transcri')) || abas[0];
  if (!aba) return '';
  const extrairTexto = (content: any[]): string => {
    let saida = '';
    for (const el of content || []) {
      if (el.paragraph) {
        for (const pe of el.paragraph.elements || []) if (pe.textRun?.content) saida += pe.textRun.content;
      } else if (el.table) {
        for (const row of el.table.tableRows || []) {
          for (const cell of row.tableCells || []) saida += extrairTexto(cell.content) + '\t';
        }
        saida += '\n';
      }
    }
    return saida;
  };
  return extrairTexto(aba.documentTab?.body?.content || []).trim();
}

const baseDoGrupo = (g: Grupo, conta: string, a: Linha | null, origem: string) => ({
  id: idDoGrupo(g), titulo: g.titulo, inicio: g.inicio, fim: g.fim || null,
  conta, registros: g.registros, origem: texto(a?.data?.origem) || origem,
  ...(a ? {} : { criadoEm: new Date().toISOString() }),
  atualizadoEm: new Date().toISOString(),
});

/**
 * Lê todas as partes da transcrição de um grupo PRONTO, resume em SPIN e grava
 * a reunião + a transcrição. Em erro, marca status 'erro' e conta a tentativa.
 */
async function resumirGrupo(db: SupabaseClient, token: string, conta: string, grupo: Grupo, origem: string) {
  const id = idDoGrupo(grupo);
  const atual = await lerLinha(db, id);
  const base = baseDoGrupo(grupo, conta, atual, origem);
  try {
    const partes: { texto: string; participantes: string[]; falas: number; inicio: string }[] = [];
    let transcritosVistos = 0;
    for (const nome of grupo.registros) {
      const ts = ((await pegar(`https://meet.googleapis.com/v2/${nome}/transcripts`, token)).transcripts || []) as any[];
      for (const t of ts.filter((x) => !x.state || x.state === 'FILE_GENERATED')
        .sort((x, y) => texto(x.startTime).localeCompare(texto(y.startTime)))) {
        transcritosVistos++;
        const lida = await lerTranscricao(token, t.name);
        if (lida.falas) partes.push({ ...lida, inicio: t.startTime || grupo.inicio });
      }
    }
    let fonteGemini = false;
    if (!partes.length) {
      const anexo = await buscarAnexoGemini(token, grupo).catch(() => null);
      const textoGemini = anexo ? await lerAnotacoesGemini(token, anexo.fileId).catch(() => '') : '';
      if (textoGemini.length >= 200) {
        partes.push({ texto: textoGemini, participantes: [], falas: 0, inicio: grupo.inicio });
        fonteGemini = true;
      } else {
        await gravar(db, id, atual, {
          data: { ...base, erro: 'Nem o Meet nem as Anotações do Gemini têm transcrição desta reunião. Use "Colar transcrição".' },
          status: 'sem-transcricao',
        });
        return 'sem-transcricao';
      }
    }
    const varias = partes.length > 1;
    const corpo = partes
      .map((p, i) => (varias ? `— Parte ${i + 1} (${horaLocal(p.inicio)}) —\n` : '') + p.texto)
      .join('\n\n').slice(0, LIMITE_GUARDADO);
    const participantes = [...new Set(partes.flatMap((p) => p.participantes))];
    const falas = partes.reduce((s, p) => s + p.falas, 0);

    const resumo = await resumirSpin(corpo);

    // a linha da reunião já existe (quem chama grava 'processando' antes): a FK fica satisfeita
    const { error: eT } = await db.from('commercial_meeting_transcripts').upsert(
      { meeting_id: id, texto: corpo, falas, participantes },
      { onConflict: 'meeting_id' },
    );
    if (eT) throw new Error(`gravar transcrição: ${eT.message}`);
    const manterTipo = atual?.data?.tipoManual && atual?.data?.tipo ? { tipo: atual.data.tipo } : {};
    // sem título de agenda e ninguém renomeou à mão: usar quem apareceu no resumo em vez do placeholder
    // (nunca deixa o placeholder: se não achou lead/cliente, cai pros nomes de quem participou)
    const tituloAuto = (!atual?.data?.tituloManual && texto(base.titulo).startsWith('('))
      ? (() => {
          const nomes = [...new Set([resumo.lead.nome, resumo.lead.restaurante, resumo.lead.cidade, resumo.clienteNome].filter(Boolean))];
          if (nomes.length) return { titulo: nomes.join(' · ') };
          const pessoas = participantes.filter((p) => !/notetaker|fireflies/i.test(p));
          return pessoas.length ? { titulo: pessoas.slice(0, 4).join(', ') } : {};
        })()
      : {};
    // reunião de rotina com cliente (tipo 'outra' + confirmada pela IA): tira do radar do Comercial
    // (vira "não comercial") pra aparecer só nas Reuniões — a não ser que alguém já corrigiu à mão.
    const ignoradaAuto = atual?.data?.ignoradaManual ? {} : { ignorada: ehRotinaNaoComercial(resumo) };
    const tarefasSugeridas = { tarefasSugeridas: mesclarTarefasSugeridas(atual?.data?.tarefasSugeridas, resumo.tarefasSugeridas) };
    await gravar(db, id, await lerLinha(db, id), {
      data: {
        ...base, ...resumo, ...manterTipo, ...tituloAuto, ...tarefasSugeridas,
        participantes, falas, partes: partes.length, caracteres: corpo.length,
        transcritosVistos: Math.max(transcritosVistos, grupo.transcritos),
        processadaEm: new Date().toISOString(),
        ...(fonteGemini ? { fonteTranscricao: 'anotacoes-gemini' } : {}),
      },
      remover: ['erro', 'tentativas'],
      status: 'processada',
      ...ignoradaAuto,
    });
    return 'processada';
  } catch (e) {
    const msg = e instanceof ErroTela ? e.message : texto((e as Error)?.message || e);
    const agora = await lerLinha(db, id).catch(() => atual);
    await gravar(db, id, agora, {
      data: { ...base, erro: msg.slice(0, 300), tentativas: (Number(agora?.data?.tentativas) || 0) + 1 },
      status: 'erro',
    }).catch((e2) => console.error('commercial-meetings: não gravou o erro', String(e2)));
    throw e;
  }
}

async function lerConfig(db: SupabaseClient) {
  const { data } = await db.from('commercial_script').select('content').eq('id', 'reunioes-config').maybeSingle();
  const c = (data?.content || {}) as { contas?: unknown; padroes?: unknown };
  const contas = Array.isArray(c.contas) ? c.contas.map(texto).map((s) => s.trim().toLowerCase()).filter(Boolean) : [];
  const padroes = Array.isArray(c.padroes) ? c.padroes.map(texto).map((s) => s.trim()).filter(Boolean) : [];
  return { contas: contas.length ? contas : CONTAS_PADRAO, padroes: padroes.length ? padroes : PADROES_PADRAO };
}

/** `antes`: o status que a reunião tinha (volta para ele se o tempo acabar antes do resumo). */
type ItemFila = { conta: string; token: string; grupo: Grupo; origem: string; antes: string | null };

/**
 * Planeja a sincronização de uma conta: lista as reuniões comerciais dos
 * últimos `dias`, grava na hora as que não estão prontas (andamento, em
 * preparo, sem transcrição) e marca como 'processando' as que precisam de
 * resumo (até `vagas`). O resumo em si roda depois (executarFila).
 */
async function planejarConta(db: SupabaseClient, conta: string, padroes: string[], dias: number, vagas: number) {
  const token = await tokenComoUsuario(conta);
  const { grupos: todos } = await listarGrupos(token, dias);
  const grupos = todos.filter((g) => ehComercial(g.titulo, padroes));
  const fila: ItemFila[] = [];
  for (const g of grupos) {
    const id = idDoGrupo(g);
    const a = await lerLinha(db, id);
    // "não é comercial" vale até alguém processar à mão de novo
    if (a?.ignorada) continue;
    if (processandoVivo(a)) continue;
    if (g.status !== 'pronta') {
      const status = g.status === 'em-preparo' ? 'transcricao-em-preparo' : g.status;
      if (a?.status !== status || !a) await gravar(db, id, a, { data: baseDoGrupo(g, conta, a, 'auto'), status });
      continue;
    }
    if (fila.length >= vagas || !precisaResumir(a, g, false)) continue;
    await gravar(db, id, a, { data: baseDoGrupo(g, conta, a, 'auto'), status: 'processando' });
    fila.push({ conta, token, grupo: g, origem: 'auto', antes: a?.status || null });
  }
  return { vistas: grupos.length, fila };
}

/** Resume a fila em sequência, parando de começar novos quando o tempo acaba. */
async function executarFila(db: SupabaseClient, fila: ItemFila[], inicio: number) {
  const r = { processadas: 0, erros: [] as string[], adiadas: 0 };
  for (const item of fila) {
    const id = idDoGrupo(item.grupo);
    if (Date.now() - inicio > ORCAMENTO_MS) {
      // devolve para a próxima rodada com o status de antes (sem status = ainda não resumida)
      r.adiadas++;
      const a = await lerLinha(db, id).catch(() => null);
      const volta = item.antes && item.antes !== 'processando' ? item.antes : 'transcricao-em-preparo';
      await gravar(db, id, a, { data: {}, status: volta }).catch(() => {});
      continue;
    }
    try {
      if ((await resumirGrupo(db, item.token, item.conta, item.grupo, item.origem)) === 'processada') r.processadas++;
    } catch (e) { r.erros.push(`${item.grupo.titulo}: ${texto((e as Error)?.message || e)}`); }
  }
  return r;
}

/** Roda em segundo plano quando o runtime deixa; senão espera. */
async function emSegundoPlano(p: Promise<unknown>) {
  const seguro = p.catch((e) => console.error('commercial-meetings (segundo plano):', String(e).slice(0, 500)));
  if (typeof EdgeRuntime !== 'undefined' && EdgeRuntime && typeof EdgeRuntime.waitUntil === 'function') {
    EdgeRuntime.waitUntil(seguro);
    return;
  }
  await seguro;
}

function hexAleatorio(n = 8) {
  return Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------------------------------------------------------------------------
// HTTP
// ---------------------------------------------------------------------------

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);
  const inicio = Date.now();
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const chaveServico = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const db = createClient(url, chaveServico, { auth: { persistSession: false } });
    const auth = req.headers.get('Authorization') || '';
    const corpo = await req.json().catch(() => ({})) as Record<string, unknown>;
    const acao = texto(corpo.acao);

    // ----- pg_cron: varredura de todas as contas configuradas -----
    if (acao === 'varredura') {
      if (!chaveServico || auth !== `Bearer ${chaveServico}`) return json({ ok: false, error: 'Não autorizado.' }, 401);
      const trabalho = (async () => {
        const { contas, padroes } = await lerConfig(db);
        let vagas = MAX_POR_EXECUCAO;
        const fila: ItemFila[] = [];
        for (const conta of contas) {
          try {
            const p = await planejarConta(db, conta, padroes, 3, vagas);
            vagas -= p.fila.length;
            fila.push(...p.fila);
            console.log(`commercial-meetings ${conta}: ${p.vistas} comerciais, ${p.fila.length} para resumir`);
          } catch (e) { console.error(`commercial-meetings ${conta}:`, texto((e as Error)?.message || e)); }
        }
        const r = await executarFila(db, fila, inicio);
        console.log(`commercial-meetings varredura: ${r.processadas} resumidas, ${r.adiadas} adiadas`, r.erros.join(' | '));
      })();
      await emSegundoPlano(trabalho);
      return json({ ok: true, emSegundoPlano: true }, 202);
    }

    // ----- pedidos da tela: login + Comercial -----
    const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: auth } }, auth: { persistSession: false },
    });
    const { data: u } = await comoUsuario.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'Faça login de novo.' }, 401);
    const { data: pode } = await comoUsuario.rpc('can_access_commercial');
    if (pode !== true) return json({ ok: false, error: 'Só quem tem acesso ao Comercial pode ler reuniões comerciais.' }, 403);
    const login = texto(u.user.email).toLowerCase();

    // ----- colar: não precisa de Google -----
    if (acao === 'colar') {
      const t = texto(corpo.texto).trim();
      if (t.length < 200) throw new ErroTela('O texto colado é curto demais para ser uma transcrição.');
      if (t.length > 400_000) throw new ErroTela('O texto passa do limite (400 mil caracteres).');
      const dia = /^\d{4}-\d{2}-\d{2}$/.test(texto(corpo.data)) ? texto(corpo.data) : diaLocal(new Date().toISOString());
      const id = `colada-${hexAleatorio()}`;
      const nome = texto(corpo.titulo).trim().slice(0, 200) || 'Reunião colada';
      const agoraIso = new Date().toISOString();
      const base = {
        id, titulo: nome, inicio: `${dia}T12:00:00-03:00`, fim: null, conta: login, registros: [], origem: 'colada',
        participantes: [], falas: 0, partes: 1, caracteres: t.length, criadoEm: agoraIso, atualizadoEm: agoraIso,
      };
      await gravar(db, id, null, { data: base, status: 'processando', ignorada: false });
      const { error: eT } = await db.from('commercial_meeting_transcripts').upsert(
        { meeting_id: id, texto: t, falas: 0, participantes: [] }, { onConflict: 'meeting_id' },
      );
      if (eT) throw new Error(`gravar transcrição: ${eT.message}`);
      await emSegundoPlano((async () => {
        try {
          const resumo = await resumirSpin(t);
          // mesma regra do que entra sozinho pelo Meet: reunião de rotina com cliente
          // confirmada pela IA já nasce "não comercial" (some do Comercial, aparece nas Reuniões).
          await gravar(db, id, await lerLinha(db, id), {
            data: {
              ...resumo, tarefasSugeridas: mesclarTarefasSugeridas(undefined, resumo.tarefasSugeridas),
              atualizadoEm: new Date().toISOString(), processadaEm: new Date().toISOString(),
            },
            remover: ['erro'], status: 'processada',
            ignorada: ehRotinaNaoComercial(resumo),
          });
        } catch (e) {
          const msg = texto((e as Error)?.message || e);
          await gravar(db, id, await lerLinha(db, id), {
            data: { erro: msg.startsWith('OpenAI') ? 'A IA não respondeu agora. Cole de novo em instantes.' : msg.slice(0, 300) },
            status: 'erro',
          });
          throw e;
        }
      })());
      return json({ ok: true, id });
    }

    // ----- daqui em diante: leitura do Google como o login de quem pede -----
    if (!login.endsWith(DOMINIO)) {
      throw new ErroTela(`Seu login (${login || 'sem e-mail'}) não é uma conta ${DOMINIO} — só elas têm reuniões que o sistema consegue ler. Use "Colar transcrição".`, 403);
    }
    const config = await lerConfig(db);
    const pedida = texto(corpo.conta).trim().toLowerCase();
    let conta = login;
    if (pedida && pedida !== login) {
      if (acao === 'sincronizar') throw new ErroTela('"Sincronizar agora" lê só a sua agenda.', 403);
      const { data: gestor } = await comoUsuario.rpc('is_commercial_manager');
      if (gestor !== true) throw new ErroTela('Só o gestor do Comercial lê a agenda de outra conta.', 403);
      if (!pedida.endsWith(DOMINIO) || !config.contas.includes(pedida)) {
        throw new ErroTela('Essa conta não está na configuração das Reuniões comerciais.', 403);
      }
      conta = pedida;
    }

    if (acao === 'listar') {
      const dias = [14, 30, 60].includes(Number(corpo.dias)) ? Number(corpo.dias) : Math.min(60, Math.max(1, Number(corpo.dias) || 14));
      const token = await tokenComoUsuario(conta);
      const { grupos, cortado } = await listarGrupos(token, dias);
      const ids = grupos.map(idDoGrupo);
      const ja = new Set<string>();
      for (let i = 0; i < ids.length; i += 200) {
        const { data } = await db.from('commercial_meetings').select('id, status, ignorada').in('id', ids.slice(i, i + 200));
        for (const d of (data || []) as { id: string; status: string; ignorada: boolean }[]) {
          if (d.status === 'processada' && !d.ignorada) ja.add(d.id);
        }
      }
      const reunioes = grupos.map((g) => ({
        id: idDoGrupo(g), titulo: g.titulo, inicio: g.inicio, registros: g.registros,
        status: g.status, transcritos: g.transcritos, noModulo: ja.has(idDoGrupo(g)),
      }));
      return json({ ok: true, conta, dias, cortado, reunioes });
    }

    if (acao === 'processar') {
      const nomes = (Array.isArray(corpo.registros) ? corpo.registros : []).map(texto);
      if (!nomes.length || nomes.length > 20 || !nomes.every((n) => /^conferenceRecords\/[\w-]+$/.test(n))) {
        throw new ErroTela('Reunião inválida.');
      }
      const token = await tokenComoUsuario(conta);
      // reconstrói o grupo pelos registros, com o token da conta: registro que não é dela dá erro aqui
      const regs = await emLotes(nomes, 4, async (nome): Promise<Registro> => {
        const c = await pegar(`https://meet.googleapis.com/v2/${nome}`, token);
        const ts = (await pegar(`https://meet.googleapis.com/v2/${nome}/transcripts`, token)).transcripts || [];
        return {
          nome, space: texto(c.space), titulo: texto(corpo.titulo).trim().slice(0, 200) || '(reunião fora da agenda)',
          inicio: texto(c.startTime), fim: texto(c.endTime), ...contarTranscricoes(ts),
        };
      });
      const grupo = agruparReunioes(regs)[0];
      if (!grupo) throw new ErroTela('Reunião sem data.');
      if (grupo.status === 'em-andamento') throw new ErroTela('A reunião ainda está acontecendo — processe depois que ela terminar.');
      if (grupo.status === 'em-preparo') throw new ErroTela('O Google ainda está gerando a transcrição — tente em alguns minutos.');
      // "sem-transcricao" não bloqueia mais aqui: resumirGrupo ainda tenta achar
      // as Anotações do Gemini antes de desistir de vez.
      const id = idDoGrupo(grupo);
      const a = await lerLinha(db, id);
      if (processandoVivo(a)) return json({ ok: true, id, jaProcessando: true });
      // processar à mão tira o "não é comercial"
      await gravar(db, id, a, { data: baseDoGrupo(grupo, conta, a, 'manual'), status: 'processando', ignorada: false });
      await emSegundoPlano(resumirGrupo(db, token, conta, grupo, 'manual'));
      return json({ ok: true, id });
    }

    if (acao === 'sincronizar') {
      const p = await planejarConta(db, conta, config.padroes, 3, MAX_POR_EXECUCAO);
      if (p.fila.length) await emSegundoPlano(executarFila(db, p.fila, inicio));
      return json({ ok: true, conta, vistas: p.vistas, aResumir: p.fila.length });
    }

    return json({ ok: false, error: 'Pedido desconhecido.' }, 400);
  } catch (e) {
    if (e instanceof ErroTela) return json({ ok: false, error: e.message }, e.status);
    console.error('commercial-meetings', e);
    const msg = texto((e as Error)?.message || e);
    return json({ ok: false, error: msg.startsWith('OpenAI') ? 'A IA não respondeu agora. Tente de novo em instantes.' : `Não deu certo: ${msg.slice(0, 300)}` }, 500);
  }
});
