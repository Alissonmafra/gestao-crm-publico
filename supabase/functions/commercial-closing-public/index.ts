// CADASTRO PÚBLICO DO FECHAMENTO — o link que o comercial manda depois do
// "sim" (/cadastro/:token), sem login.
//
//  { token }          → devolve SÓ { nome, linha, jaEnviado } (nada do cadastro)
//  { token, dados }   → valida e grava o cadastro em commercial_closing_private
//                       (só gestor do Comercial lê) e marca o fechamento como
//                       'cadastro-recebido'. Dá para reenviar até concluir.
//
// 404 link desconhecido · 410 vencido, cancelado ou já concluído.
// Lista de PERMITIDOS: só os campos do formulário passam (espelho de
// src/lib/comercial/fechamento.ts — ao mexer lá, mexa aqui).
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

// nome-do-cliente-<16 caracteres>
const TOKEN_VALIDO = /^(?:[a-z0-9]+-)*[a-z2-9]{16}$/;
const LIMITE_CORPO = 20_000;
const LIMITE_TEXTO = 200;
const LIMITE_TEXTAREA = 1500;

type Tipo = 'texto' | 'textarea' | 'email' | 'telefone' | 'cpf' | 'documento' | 'cep' | 'uf';
const CAMPOS: { id: string; tipo: Tipo; obrigatorio?: boolean }[] = [
  { id: 'razaoSocial', tipo: 'texto', obrigatorio: true },
  { id: 'nomeFantasia', tipo: 'texto' },
  { id: 'documento', tipo: 'documento', obrigatorio: true },
  { id: 'instagram', tipo: 'texto' },
  { id: 'cep', tipo: 'cep', obrigatorio: true },
  { id: 'logradouro', tipo: 'texto', obrigatorio: true },
  { id: 'numero', tipo: 'texto', obrigatorio: true },
  { id: 'complemento', tipo: 'texto' },
  { id: 'bairro', tipo: 'texto', obrigatorio: true },
  { id: 'cidade', tipo: 'texto', obrigatorio: true },
  { id: 'estado', tipo: 'uf', obrigatorio: true },
  { id: 'repNome', tipo: 'texto', obrigatorio: true },
  { id: 'repCpf', tipo: 'cpf', obrigatorio: true },
  { id: 'repCargo', tipo: 'texto' },
  { id: 'repEmail', tipo: 'email', obrigatorio: true },
  { id: 'repTelefone', tipo: 'telefone', obrigatorio: true },
  { id: 'emailFinanceiro', tipo: 'email' },
  { id: 'telefoneFinanceiro', tipo: 'telefone' },
  { id: 'inscricaoMunicipal', tipo: 'texto' },
  { id: 'observacoes', tipo: 'textarea' },
];
const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];

const so = (v: string) => v.replace(/\D/g, '');
function cpfValido(v: string) {
  const d = so(v);
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false;
  const dv = (ate: number) => {
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * (ate + 1 - i);
    const r = (soma * 10) % 11;
    return r === 10 ? 0 : r;
  };
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10]);
}
function cnpjValido(v: string) {
  const d = so(v);
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false;
  const dv = (ate: number) => {
    const pesos = ate === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    let soma = 0;
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * pesos[i];
    const r = soma % 11;
    return r < 2 ? 0 : 11 - r;
  };
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13]);
}

function erroDoCampo(tipo: Tipo, obrigatorio: boolean | undefined, v: string): string | null {
  if (!v) return obrigatorio ? 'Preencha este campo.' : null;
  if (v.length > (tipo === 'textarea' ? LIMITE_TEXTAREA : LIMITE_TEXTO)) return 'Texto longo demais.';
  switch (tipo) {
    case 'cpf': return cpfValido(v) ? null : 'CPF inválido — confira os números.';
    case 'documento': {
      const n = so(v).length;
      if (n === 14) return cnpjValido(v) ? null : 'CNPJ inválido — confira os números.';
      if (n === 11) return cpfValido(v) ? null : 'CPF inválido — confira os números.';
      return 'Informe o CNPJ (14 dígitos) ou o CPF (11 dígitos).';
    }
    case 'email': return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 160 ? null : 'E-mail inválido.';
    case 'telefone': return [10, 11].includes(so(v).length) ? null : 'Telefone incompleto — com DDD.';
    case 'cep': return so(v).length === 8 ? null : 'CEP incompleto.';
    case 'uf': return UFS.includes(v.toUpperCase()) ? null : 'Estado inválido.';
    default: return null;
  }
}

/** Só os campos conhecidos, como texto aparado; devolve os erros por campo. */
function validar(bruto: unknown): { dados: Record<string, string>; erros: Record<string, string> } {
  const entrada = bruto && typeof bruto === 'object' && !Array.isArray(bruto) ? bruto as Record<string, unknown> : {};
  const dados: Record<string, string> = {};
  const erros: Record<string, string> = {};
  for (const c of CAMPOS) {
    const valor = entrada[c.id];
    const v = typeof valor === 'string' ? valor.trim() : '';
    const erro = erroDoCampo(c.tipo, c.obrigatorio, v);
    if (erro) erros[c.id] = erro;
    else if (v) dados[c.id] = c.tipo === 'uf' ? v.toUpperCase() : v;
  }
  return { dados, erros };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ erro: 'Método não permitido.' }, 405);
  try {
    const texto = await req.text();
    if (texto.length > LIMITE_CORPO) return json({ erro: 'Envio grande demais.' }, 413);
    let body: Record<string, unknown> = {};
    try { body = JSON.parse(texto || '{}'); } catch { return json({ erro: 'Envio inválido.' }, 400); }
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (token.length > 70 || !TOKEN_VALIDO.test(token)) return json({ erro: 'Este link não existe.' }, 404);

    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { data: linha } = await db.from('commercial_docs').select('id, data')
      .eq('colecao', 'fechamentos').eq('data->>cadastroToken', token).maybeSingle();
    if (!linha) return json({ erro: 'Este link não existe. Confira o endereço com quem te enviou.' }, 404);
    const f = (linha.data || {}) as Record<string, any>;
    if (f.status === 'cancelado') return json({ erro: 'Este cadastro foi cancelado. Fale com a equipe Sua Agência.' }, 410);
    if (f.status === 'concluido') return json({ erro: 'Este cadastro já foi concluído. Se precisar mudar algum dado, fale com a equipe Sua Agência.' }, 410);
    const expira = Date.parse(String(f.cadastroExpiraEm || ''));
    if (!expira || expira <= Date.now()) return json({ erro: 'Este link expirou. Peça um novo a quem te enviou.' }, 410);

    // só abrir: o mínimo para a página se apresentar
    if (body.dados === undefined) {
      return json({
        nome: typeof f.nome === 'string' ? f.nome.slice(0, 120) : '',
        linha: typeof f.linhaNome === 'string' ? f.linhaNome.slice(0, 120) : '',
        jaEnviado: !!f.cadastroRecebidoEm,
      });
    }

    const { dados, erros } = validar(body.dados);
    if (Object.keys(erros).length) return json({ ok: false, erro: 'Confira os campos destacados.', erros });

    const agora = new Date().toISOString();
    const { error: errPriv } = await db.from('commercial_closing_private').upsert({
      fechamento_id: linha.id,
      data: { ...dados, enviadoEm: agora },
      origem: 'link',
      updated_by: null,
    }, { onConflict: 'fechamento_id' });
    if (errPriv) throw errPriv;

    const { error: errDoc } = await db.rpc('commercial_doc_patch', {
      p_colecao: 'fechamentos',
      p_id: linha.id,
      p_patch: {
        status: 'cadastro-recebido',
        cadastroRecebidoEm: agora,
        cadastroNome: (dados.nomeFantasia || dados.razaoSocial || '').slice(0, 120),
        atualizadoEm: agora,
      },
    });
    if (errDoc) throw errDoc;

    return json({ ok: true });
  } catch (e) {
    console.error('commercial-closing-public', e);
    return json({ erro: 'Não conseguimos processar agora. Tente de novo em instantes.' }, 500);
  }
});
