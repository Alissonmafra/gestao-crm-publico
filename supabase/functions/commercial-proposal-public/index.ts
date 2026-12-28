// PROPOSTA PÚBLICA — o link que o comercial manda ao lead (/proposta/:token).
//
// Quem abre não tem login: a página chama esta função com o token. Ela
// confere o link (commercial_docs colecao='links', id=token: propostaId,
// expiraEm, revogado) e devolve SÓ o que o deck mostra ao cliente.
//
// Lista de PERMITIDOS (não de proibidos): campo novo no cadastro fica de fora
// até alguém decidir que ele vai ao cliente. Nunca sai daqui: alvo/piso,
// verba mínima, observações internas da linha; valor mínimo e custos do
// catálogo; status, autoria e diagnóstico da proposta.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// nome-do-cliente-<10 caracteres>
const TOKEN_VALIDO = /^(?:[a-z0-9]+-)*[a-z2-9]{10}$/;

type Obj = Record<string, any>;
const pegar = (obj: Obj | undefined, campos: string[]) =>
  Object.fromEntries(campos.filter((c) => obj && obj[c] !== undefined).map((c) => [c, obj![c]]));

const CAMPOS_LINHA = ['id', 'ordem', 'nome', 'nivelAlvo', 'promessa', 'base', 'projeto', 'duracaoTexto', 'mesesAncoragem', 'meses',
  'precoSeparado', 'descontoPix', 'ancoragemMensal', 'bulletsOnboarding', 'bulletsAcompanhamento', 'bulletsMensuracao'];
const CAMPOS_ITEM = ['id', 'servicoId', 'rotulo', 'tipo', 'delta', 'ancora', 'bulletsOn', 'bulletsOff', 'acompanha', 'bulletsServico', 'deltaSeparado'];
const CAMPOS_ALAVANCA_LEGADA = ['id', 'rotulo', 'padrao', 'delta'];
const CAMPOS_SERVICO = ['id', 'ordem', 'categoria', 'sigla', 'nome', 'nomeApresentacao', 'entregaveis', 'variacoes', 'valorIdeal', 'cobranca',
  'pilar', 'bullets', 'bulletsOnboarding', 'resumo', 'arquivado'];

function linhaPublica(linha: Obj) {
  const publica: Obj = pegar(linha, CAMPOS_LINHA);
  if (Array.isArray(linha.itens)) publica.itens = linha.itens.map((i: Obj) => pegar(i, CAMPOS_ITEM));
  if (Array.isArray(linha.alavancas)) publica.alavancas = linha.alavancas.map((a: Obj) => pegar(a, CAMPOS_ALAVANCA_LEGADA));
  return publica;
}

export function dadosPublicos(p: Obj) {
  const linha = p.linhaSnapshot;
  if (!linha) return null;
  const publica = linhaPublica(linha);
  if (Array.isArray(linha.planosDaOferta)) publica.planosDaOferta = linha.planosDaOferta.map(linhaPublica);
  if (Array.isArray(linha.bonus)) publica.bonus = linha.bonus.map((b: Obj) => pegar(b, ['t', 'd']));
  if (linha.ajuste && typeof linha.ajuste === 'object') publica.ajuste = pegar(linha.ajuste, ['descontoPct', 'precoFinal']);
  return {
    linha: publica,
    on: p.alavancas && typeof p.alavancas === 'object' ? p.alavancas : {},
    meses: Number(p.meses) || null,
    decisor: typeof p.decisor === 'string' ? p.decisor : '',
    restaurante: typeof p.restaurante === 'string' ? p.restaurante : '',
    nivel: typeof p.nivel === 'string' ? p.nivel : '',
    observacoes: typeof p.observacoes === 'string' ? p.observacoes : '',
    exibirBoleto: !!p.exibirBoleto,
    destaquePreco: p.destaquePreco === 'parcelado' ? 'parcelado' : 'total',
    exibirPix: p.exibirPix === undefined ? true : !!p.exibirPix,
    catalogo: Array.isArray(p.servicosSnapshot) ? p.servicosSnapshot.map((s: Obj) => pegar(s, CAMPOS_SERVICO)) : [],
  };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  try {
    const body = await req.json().catch(() => ({}));
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!TOKEN_VALIDO.test(token) || token.length > 60) return json({ erro: 'Este link não existe.' }, 404);

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: link } = await db.from('commercial_docs').select('data').eq('colecao', 'links').eq('id', token).maybeSingle();
    if (!link) return json({ erro: 'Este link não existe.' }, 404);
    const l = (link.data || {}) as Obj;
    if (l.revogado) return json({ erro: 'Este link foi desativado. Peça um novo a quem te enviou a proposta.' }, 410);
    const expira = Date.parse(String(l.expiraEm || ''));
    if (!expira || expira <= Date.now()) return json({ erro: 'Este link expirou. Peça um novo a quem te enviou a proposta.' }, 410);

    const { data: prop } = await db.from('commercial_docs').select('data').eq('colecao', 'propostas').eq('id', String(l.propostaId || '')).maybeSingle();
    const dados = prop ? dadosPublicos((prop.data || {}) as Obj) : null;
    if (!dados) return json({ erro: 'A proposta deste link não está mais disponível.' }, 404);

    // contador de visualizações (a equipe vê na lista de propostas)
    await db.from('commercial_docs')
      .update({ data: { ...l, visualizacoes: (Number(l.visualizacoes) || 0) + 1, ultimaVisualizacao: new Date().toISOString() } })
      .eq('colecao', 'links').eq('id', token);

    return json({ dados, expiraEm: new Date(expira).toISOString() });
  } catch (e) {
    console.error('commercial-proposal-public', e);
    return json({ erro: 'Não deu para abrir a proposta agora.' }, 500);
  }
});
