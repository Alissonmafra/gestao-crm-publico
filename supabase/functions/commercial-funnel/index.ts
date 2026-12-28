// FUNIL COMERCIAL (Fase 5 do Comercial) — lê o "Funil Agência" da Central de
// Ads (PostgREST em FUNIL_AGÊNCIA_URL, papel só-leitura em FUNIL_AGÊNCIA_JWT) e
// devolve à tela /admin/comercial/funil os números no modelo semanal do
// Agência Hub (chave 'AAAA-MM-S1..S5'; S1=1–7 … S5=29–fim).
//
// Quem chama: a tela, com o login da pessoa. Só roda para quem tem o
// Comercial (can_access_commercial). O token da Central NUNCA sai daqui.
//
// Ações (POST, JSON):
//   { acao: 'semanas', ano, forcar? }          → { ok, ano, semanas, fontes, atualizadoEm, cache }
//   { acao: 'origem', inicio, fim, nivel, forcar? } → { ok, linhas } (funnel_agencia_report)
//   { acao: 'leads', inicio, fim, forcar? }    → { ok, leads } (funnel_agencia_leads, só campos da tela)
//
// Regras (iguais às da página Funil Agência da Central, para os números baterem):
//   - investimento/impressões/cliques: funnel_agencia_report no nível campanha,
//     somado, uma chamada por semana (só campanhas de lead "Umami");
//   - leads/MQL/reuniões/vendas/faturamento: funnel_agencia_leads do ano, sem os
//     excluídos, cada lead na semana em que ENTROU (coorte — é o mesmo corte
//     do relatório da Central, que filtra por created_at do lead). MQL =
//     is_mql (a Central já grava ali a marcação manual); faturamento =
//     venda_valor (a Central já leva para ali o valor manual).
//   - campos sem fonte aqui (pv, pitch, caixa, reuProp, perdas, implantacao,
//     contatosCrm) ficam AUSENTES — o lançamento manual preenche.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const CACHE_MS = 5 * 60_000;
const CONCORRENCIA = 6;
const TEMPO_LIMITE_MS = 25_000;
const NIVEIS = new Set(['campaign', 'adset', 'ad']);

class ErroCentral extends Error {}

// ---------------------------------------------------------------- Central de Ads

function configCentral() {
  const url = (Deno.env.get('FUNIL_AGÊNCIA_URL') || '').replace(/\/+$/, '');
  const jwt = Deno.env.get('FUNIL_AGÊNCIA_JWT') || '';
  if (!url || !jwt) {
    throw new ErroCentral('A ligação com a Central de Ads não está configurada (FUNIL_AGÊNCIA_URL / FUNIL_AGÊNCIA_JWT). Avise o administrador.');
  }
  return { url, jwt };
}

async function rpc<T>(nome: string, corpo: Record<string, unknown>): Promise<T> {
  const { url, jwt } = configCentral();
  let r: Response;
  try {
    r = await fetch(`${url}/rpc/${nome}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', Authorization: `Bearer ${jwt}` },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
  } catch (e) {
    console.error(`commercial-funnel: ${nome} sem resposta`, String(e).slice(0, 300));
    throw new ErroCentral('A Central de Ads não respondeu. Tente de novo em alguns minutos.');
  }
  if (!r.ok) {
    const txt = (await r.text().catch(() => '')).slice(0, 300);
    console.error(`commercial-funnel: ${nome} HTTP ${r.status}`, txt);
    if (r.status === 401 || r.status === 403) {
      throw new ErroCentral('A Central de Ads recusou o acesso (token vencido ou sem permissão). Avise o administrador.');
    }
    throw new ErroCentral(`A Central de Ads respondeu com erro (${r.status}). Tente de novo em alguns minutos.`);
  }
  return await r.json() as T;
}

// ---------------------------------------------------------------- datas (São Paulo, UTC-3)

const BRT_MS = 3 * 3_600_000;
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (a: number, m: number, d: number) => `${a}-${pad(m)}-${pad(d)}`;
const diasNoMes = (a: number, m: number) => new Date(Date.UTC(a, m, 0)).getUTCDate();

function hojeSP() {
  const d = new Date(Date.now() - BRT_MS);
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1, dia: d.getUTCDate() };
}

function semanaDoDia(dia: number) {
  return dia <= 7 ? 1 : dia <= 14 ? 2 : dia <= 21 ? 3 : dia <= 28 ? 4 : 5;
}

/** Chave da semana de um instante, no fuso de São Paulo. */
function chaveDaSemana(instante: string | null | undefined): string | null {
  if (!instante) return null;
  const t = Date.parse(instante);
  if (Number.isNaN(t)) return null;
  const d = new Date(t - BRT_MS);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-S${semanaDoDia(d.getUTCDate())}`;
}

/** As semanas do ano que já começaram (as futuras ficam de fora). */
function semanasDoAno(ano: number) {
  const hoje = hojeSP();
  const saida: { chave: string; inicio: string; fim: string }[] = [];
  for (let mes = 1; mes <= 12; mes++) {
    const ultimo = diasNoMes(ano, mes);
    for (let s = 1; s <= 5; s++) {
      const di = (s - 1) * 7 + 1;
      if (di > ultimo) break;
      const df = s === 5 ? ultimo : s * 7;
      const comecou = ano < hoje.ano || (ano === hoje.ano && (mes < hoje.mes || (mes === hoje.mes && di <= hoje.dia)));
      if (!comecou) return saida;
      saida.push({ chave: `${ano}-${pad(mes)}-S${s}`, inicio: iso(ano, mes, di), fim: iso(ano, mes, df) });
    }
  }
  return saida;
}

const dataValida = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));

// ---------------------------------------------------------------- cache em memória

const cache = new Map<string, { em: number; valor: unknown }>();
async function comCache<T>(chave: string, forcar: boolean, buscar: () => Promise<T>): Promise<{ valor: T; doCache: boolean }> {
  const hit = cache.get(chave);
  if (!forcar && hit && Date.now() - hit.em < CACHE_MS) return { valor: hit.valor as T, doCache: true };
  const valor = await buscar();
  cache.set(chave, { em: Date.now(), valor });
  if (cache.size > 200) {
    const antigos = [...cache.entries()].sort((a, b) => a[1].em - b[1].em).slice(0, 50);
    for (const [k] of antigos) cache.delete(k);
  }
  return { valor, doCache: false };
}

async function emLotes<T, R>(itens: T[], limite: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const saida = new Array<R>(itens.length);
  let i = 0;
  const trabalhador = async () => {
    while (i < itens.length) {
      const k = i++;
      saida[k] = await fn(itens[k]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limite, itens.length) }, trabalhador));
  return saida;
}

// ---------------------------------------------------------------- tipos da Central

type LinhaRelatorio = {
  entity_id: number | null; name: string | null; campaign_name: string | null; adset_name: string | null; status: string | null;
  spend: number | string; impressions: number | string; link_clicks: number | string;
  video_plays: number | string; video_thruplay: number | string; video_p100: number | string;
  leads: number | string; mql: number | string; agendadas: number | string; realizadas: number | string;
  vendas: number | string; faturamento: number | string; mql_agendadas: number | string;
};

type LeadCentral = {
  id: number; created_at: string | null; name?: string | null; source: string | null; faturamento?: string | null;
  is_mql: boolean | null; campaign_name: string | null; adset_name: string | null; ad_name: string | null;
  crm_stage_label?: string | null; agendada: boolean; realizada: boolean; venda: boolean; venda_valor: number | string | null;
  utm_source: string | null; utm_medium: string | null; utm_campaign: string | null; utm_content: string | null; utm_term: string | null;
  identity?: string; mql_manual?: boolean; has_crm?: boolean; manual_stage?: string | null; manual_from_page?: boolean;
  manual_valor?: number | string | null; excluded: boolean; venda_at: string | null;
};

const num = (v: unknown) => { const n = Number(v ?? 0); return Number.isFinite(n) ? n : 0; };

/** Só os campos que a tela usa — sem nome, contato ou identidade do lead. */
function leadParaTela(l: LeadCentral) {
  return {
    id: l.id, created_at: l.created_at, source: l.source, is_mql: l.is_mql,
    campaign_name: l.campaign_name, adset_name: l.adset_name, ad_name: l.ad_name,
    agendada: !!l.agendada, realizada: !!l.realizada, venda: !!l.venda,
    venda_valor: l.venda_valor == null ? null : num(l.venda_valor), venda_at: l.venda_at,
    utm_source: l.utm_source, utm_medium: l.utm_medium, utm_campaign: l.utm_campaign,
    utm_content: l.utm_content, utm_term: l.utm_term,
  };
}

function buscarLeads(inicio: string, fim: string, forcar: boolean) {
  return comCache(`leads:${inicio}:${fim}`, forcar, async () => {
    const linhas = await rpc<LeadCentral[]>('funnel_agencia_leads', { p_start: inicio, p_end: fim });
    return (Array.isArray(linhas) ? linhas : []).filter((l) => !l.excluded).map(leadParaTela);
  });
}

function buscarRelatorio(nivel: string, inicio: string, fim: string, forcar: boolean) {
  return comCache(`rel:${nivel}:${inicio}:${fim}`, forcar, async () => {
    const linhas = await rpc<LinhaRelatorio[]>('funnel_agencia_report', { p_level: nivel, p_start: inicio, p_end: fim });
    return Array.isArray(linhas) ? linhas : [];
  });
}

// ---------------------------------------------------------------- ações

type Bruto = Partial<Record<'invest' | 'impr' | 'cliq' | 'leads' | 'mql' | 'reuAg' | 'reuReal' | 'vendas' | 'mrr', number>>;

async function semanas(ano: number, forcar: boolean) {
  return comCache(`semanas:${ano}`, forcar, async () => {
    const lista = semanasDoAno(ano);
    const porChave: Record<string, Bruto> = {};
    const fontes: Record<string, { ok: boolean; em: string; erro?: string }> = {};
    const em = new Date().toISOString();
    if (!lista.length) return { ano, semanas: porChave, fontes, atualizadoEm: em };

    const [midia, leads] = await Promise.allSettled([
      emLotes(lista, CONCORRENCIA, async (s) => {
        const { valor } = await buscarRelatorio('campaign', s.inicio, s.fim, forcar);
        return { chave: s.chave, linhas: valor };
      }),
      // O mesmo período que a tela pede na acao 'leads' — assim o cache serve aos dois.
      buscarLeads(`${ano}-01-01`, `${ano}-12-31`, forcar),
    ]);

    if (midia.status === 'fulfilled') {
      fontes.midia = { ok: true, em };
      for (const { chave, linhas } of midia.value) {
        const invest = linhas.reduce((s, r) => s + num(r.spend), 0);
        const impr = linhas.reduce((s, r) => s + num(r.impressions), 0);
        const cliq = linhas.reduce((s, r) => s + num(r.link_clicks), 0);
        if (invest || impr || cliq) porChave[chave] = { ...porChave[chave], invest: Math.round(invest * 100) / 100, impr, cliq };
      }
    } else {
      fontes.midia = { ok: false, em, erro: midia.reason instanceof ErroCentral ? midia.reason.message : 'falhou' };
    }

    if (leads.status === 'fulfilled') {
      fontes.leads = { ok: true, em };
      const vazio = (): Bruto => ({ leads: 0, mql: 0, reuAg: 0, reuReal: 0, vendas: 0, mrr: 0 });
      const acc = new Map<string, Bruto>();
      for (const l of leads.value.valor) {
        const chave = chaveDaSemana(l.created_at);
        if (!chave || !chave.startsWith(`${ano}-`)) continue;
        const b = acc.get(chave) || vazio();
        b.leads! += 1;
        if (l.is_mql === true) b.mql! += 1;
        if (l.agendada) b.reuAg! += 1;
        if (l.realizada) b.reuReal! += 1;
        if (l.venda) { b.vendas! += 1; b.mrr! += num(l.venda_valor); }
        acc.set(chave, b);
      }
      // Semana que já tem mídia mas nenhum lead: zero é dado (não "sem dado").
      for (const chave of Object.keys(porChave)) if (!acc.has(chave)) acc.set(chave, vazio());
      for (const [chave, b] of acc) {
        b.mrr = Math.round((b.mrr || 0) * 100) / 100;
        porChave[chave] = { ...porChave[chave], ...b };
      }
    } else {
      fontes.leads = { ok: false, em, erro: leads.reason instanceof ErroCentral ? leads.reason.message : 'falhou' };
    }

    if (!fontes.midia.ok && !fontes.leads.ok) {
      throw new ErroCentral(fontes.leads.erro || fontes.midia.erro || 'A Central de Ads não respondeu.');
    }
    return { ano, semanas: porChave, fontes, atualizadoEm: em };
  });
}

// ---------------------------------------------------------------- entrada

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ ok: false, error: 'Use POST.' }, 405);
  try {
    const auth = req.headers.get('Authorization') || '';
    const url = Deno.env.get('SUPABASE_URL')!;
    const comoUsuario = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: auth } } });
    const { data: u } = await comoUsuario.auth.getUser();
    if (!u?.user) return json({ ok: false, error: 'Faça login de novo.' }, 401);
    const { data: pode } = await comoUsuario.rpc('can_access_commercial');
    if (pode !== true) return json({ ok: false, error: 'Você não tem acesso ao Comercial.' }, 403);

    const b = await req.json().catch(() => null) as Record<string, unknown> | null;
    const acao = String(b?.acao || '');
    const forcar = b?.forcar === true;

    if (acao === 'semanas') {
      const ano = Number(b?.ano);
      const atual = hojeSP().ano;
      if (!Number.isInteger(ano) || ano < 2020 || ano > atual) return json({ ok: false, error: 'Ano inválido.' }, 400);
      const { valor, doCache } = await semanas(ano, forcar);
      // Resultado com fonte falhando não fica guardado: a próxima abertura tenta de novo.
      if (Object.values(valor.fontes).some((f) => !f.ok)) cache.delete(`semanas:${ano}`);
      return json({ ok: true, ...valor, cache: doCache });
    }

    if (acao === 'origem' || acao === 'leads') {
      const inicio = b?.inicio, fim = b?.fim;
      if (!dataValida(inicio) || !dataValida(fim) || inicio > fim) return json({ ok: false, error: 'Período inválido.' }, 400);
      if (Date.parse(fim) - Date.parse(inicio) > 400 * 86_400_000) return json({ ok: false, error: 'Escolha um período de até 1 ano.' }, 400);
      if (acao === 'origem') {
        const nivel = String(b?.nivel || 'campaign');
        if (!NIVEIS.has(nivel)) return json({ ok: false, error: 'Nível inválido (campanha, conjunto ou anúncio).' }, 400);
        const { valor, doCache } = await buscarRelatorio(nivel, inicio, fim, forcar);
        return json({ ok: true, linhas: valor, cache: doCache });
      }
      const { valor, doCache } = await buscarLeads(inicio, fim, forcar);
      return json({ ok: true, leads: valor, cache: doCache });
    }

    return json({ ok: false, error: 'Ação desconhecida.' }, 400);
  } catch (e) {
    if (e instanceof ErroCentral) return json({ ok: false, error: e.message }, 502);
    console.error('commercial-funnel: erro', String(e).slice(0, 500));
    return json({ ok: false, error: 'Erro inesperado ao montar o funil. Tente de novo.' }, 500);
  }
});
