// FECHAMENTOS — as ações que a tela /admin/comercial/fechamentos não pode
// fazer sozinha (escrevem em tabelas de outros módulos ou falam com outro
// sistema). A tela manda o JWT da pessoa; aqui conferimos:
//   modelos   (can_access_commercial)  → lista os modelos do sistema de contratos
//   concluir  (is_commercial_manager)  → vira cliente: cria (ou vincula a um
//             existente) agency_clients + o contrato atual em
//             agency_client_contracts, do mesmo jeito que Clientes Agência faz.
//             NÃO cria login. Idempotente: com agencyClientId gravado, só devolve.
//   contrato  (is_commercial_manager)  → cria o RASCUNHO no sistema de contratos
//             (CONTRATOS_URL + CONTRATOS_API_KEY) e guarda {id, url, modelo}.
//             Nunca envia para assinatura.
// As escritas usam a service role, depois da conferência.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';

type Obj = Record<string, any>;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

const SEM_INTEGRACAO = 'Integração com o sistema de contratos ainda não configurada';
const texto = (v: unknown, max = 300) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const numero = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null; };
const dataISO = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');
const so = (v: unknown) => String(v ?? '').replace(/\D/g, '');

/** Início + meses, mesmo dia (31/01 + 1 = 28/02) — como a Gestão conta a vigência. */
function mesesDepois(iso: string, meses: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const alvo = new Date(Date.UTC(y, m - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

const brl = (n: number) => 'R$ ' + n.toLocaleString('pt-BR', { minimumFractionDigits: Math.round(n * 100) % 100 ? 2 : 0, maximumFractionDigits: 2 });

/** Espelho de resumoPagamento em src/lib/comercial/fechamento.ts — ao mexer lá, mexa aqui. */
function resumoPagamento(c?: Obj | null): string {
  if (!c || !c.forma) return '';
  const total = Number(c.valorTotal) || 0;
  if (c.forma === 'avista') return `${brl(total)} à vista (PIX ou boleto)`;
  if (c.forma === 'cartao') { const n = Number(c.parcelasCartao) || 1; return `${brl(total)} no cartão em ${n}x de ${brl((Number(c.valorCartao) || total) / n)}`; }
  if (c.forma === 'misto') return `${brl(Number(c.valorAvista) || 0)} à vista + ${brl(Number(c.valorCartao) || 0)} no cartão em ${Number(c.parcelasCartao) || 1}x`;
  if (c.forma === 'parcelado') {
    const ps = (Array.isArray(c.parcelas) ? c.parcelas : []).filter((p: Obj) => Number(p?.valor));
    if (!ps.length) return `${brl(total)} parcelado no boleto`;
    const valores = ps.map((p: Obj) => Number(p.valor));
    const iguais = valores.every((v: number) => Math.abs(v - valores[0]) < 0.02);
    return iguais ? `${brl(total)} em ${ps.length}x de ${brl(valores[0])} no boleto` : `${brl(total)} no boleto em ${ps.length} parcelas: ${valores.map(brl).join(' + ')}`;
  }
  return '';
}

/** O texto que vai em obs (cliente novo) e notes (contrato). */
function notasDoFechamento(id: string, f: Obj): string {
  const partes = [
    `Fechamento comercial${f.linhaNome ? ` — ${f.linhaNome}` : ''}${f.meses && !f.projeto ? `, ${f.meses} meses` : ''}.`,
    numero(f.implantacao?.valor) ? `Implantação: ${brl(numero(f.implantacao?.valor)!)} em ${Number(f.implantacao?.parcelas) || 1}x.` : '',
    resumoPagamento(f.cobranca) ? `Pagamento: ${resumoPagamento(f.cobranca)}.` : '',
    texto(f.servicos, 600) ? `Serviços: ${texto(f.servicos, 600)}.` : '',
    texto(f.notas, 800),
    `Fechamento ${id}.`,
  ];
  return partes.filter(Boolean).join('\n').slice(0, 2000);
}

function urlInstagram(v: unknown): string | null {
  const t = texto(v, 120);
  if (!t) return null;
  if (/instagram\.com/i.test(t)) return t.startsWith('http') ? t : `https://${t}`;
  const handle = t.replace(/^@/, '').replace(/[^\w.]/g, '');
  return handle ? `https://www.instagram.com/${handle}` : null;
}

async function patchDoc(admin: SupabaseClient, id: string, patch: Obj) {
  const { data, error } = await admin.rpc('commercial_doc_patch', { p_colecao: 'fechamentos', p_id: id, p_patch: patch });
  if (error) throw error;
  if (data !== true) throw new Error('Fechamento não encontrado.');
}

// ---------------------------------------------------------------------------
// Sistema de contratos
// ---------------------------------------------------------------------------

function integracao() {
  const url = (Deno.env.get('CONTRATOS_URL') || '').replace(/\/+$/, '');
  const chave = Deno.env.get('CONTRATOS_API_KEY') || '';
  return url && chave ? { url, chave } : null;
}

async function chamarContratos(caminho: string, init: RequestInit = {}) {
  const cfg = integracao();
  if (!cfg) throw Object.assign(new Error(SEM_INTEGRACAO), { status: 503 });
  const r = await fetch(`${cfg.url}${caminho}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.chave}`, ...(init.headers || {}) },
    signal: AbortSignal.timeout(15000),
  }).catch(() => { throw Object.assign(new Error('O sistema de contratos não respondeu. Tente de novo em instantes.'), { status: 502 }); });
  const corpo = await r.json().catch(() => ({}));
  if (r.status === 401) throw Object.assign(new Error('O sistema de contratos recusou a chave da integração. Avise o administrador.'), { status: 502 });
  if (r.status === 404 && corpo?.error === 'Integração desligada.') {
    throw Object.assign(new Error('A integração está desligada no sistema de contratos (falta GESTAO_API_KEY lá). Avise o administrador.'), { status: 502 });
  }
  if (!r.ok) throw Object.assign(new Error(corpo?.error ? `Sistema de contratos: ${corpo.error}` : `O sistema de contratos respondeu ${r.status}.`), { status: 502 });
  return corpo;
}

function payloadDoContrato(id: string, f: Obj, cad: Obj, modelo: string, opcoes: Obj) {
  const doc = so(cad.documento);
  const parcelado = f.cobranca?.forma === 'parcelado' && Array.isArray(f.cobranca?.parcelas);
  return {
    modelo,
    origem: 'gestao',
    referenciaExterna: id,
    gestaoClienteId: texto(f.agencyClientId, 60) || undefined,
    cliente: {
      razaoSocial: texto(cad.razaoSocial, 160),
      nomeFantasia: texto(cad.nomeFantasia, 120) || texto(f.nome, 120),
      cnpj: doc.length === 14 ? doc : '',
      cpf: doc.length === 11 ? doc : '',
      email: texto(cad.repEmail, 160),
      telefone: texto(cad.repTelefone, 30),
      endereco: {
        cep: texto(cad.cep, 10), logradouro: texto(cad.logradouro, 200), numero: texto(cad.numero, 20),
        complemento: texto(cad.complemento, 80), bairro: texto(cad.bairro, 80), cidade: texto(cad.cidade, 80), uf: texto(cad.estado, 2),
      },
      representante: {
        nome: texto(cad.repNome, 120), cpf: so(cad.repCpf), email: texto(cad.repEmail, 160),
        telefone: texto(cad.repTelefone, 30), cargo: texto(cad.repCargo, 60),
      },
    },
    valorMensal: numero(f.valorMensal),
    diaVencimento: Number(f.diaVencimento) || null,
    inicio: dataISO(f.inicio) || undefined,
    vigenciaMeses: !f.projeto && Number(f.meses) ? Number(f.meses) : undefined,
    // sempre explícito: zerado = sem implantação (o modelo não põe a dele)
    implantacao: {
      valor: f.projeto ? 0 : numero(f.implantacao?.valor) || 0,
      parcelas: Number(f.implantacao?.parcelas) || 1,
      primeiroVencimento: dataISO(f.implantacao?.primeiroVencimento) || undefined,
    },
    valorTotal: numero(f.cobranca?.valorTotal) || numero(f.implantacao?.valor) || undefined,
    parcelasProjeto: parcelado
      ? f.cobranca.parcelas.map((p: Obj) => ({ valor: numero(p?.valor), vencimento: dataISO(p?.vencimento) }))
      : undefined,
    condicoesPagamento: resumoPagamento(f.cobranca),
    emailBoleto: texto(cad.emailFinanceiro, 160) || texto(cad.repEmail, 160),
    modoCobranca: texto(opcoes.modoCobranca, 20) || undefined,
    extra: opcoes.extra && typeof opcoes.extra === 'object' ? opcoes.extra : undefined,
  };
}

// ---------------------------------------------------------------------------
// Conclusão: vira cliente da agência
// ---------------------------------------------------------------------------

async function concluir(admin: SupabaseClient, userId: string, b: Obj) {
  const id = texto(b.fechamentoId, 80);
  if (!id) return json({ ok: false, error: 'Fechamento não informado.' }, 400);
  const { data: linha } = await admin.from('commercial_docs').select('data, updated_at').eq('colecao', 'fechamentos').eq('id', id).maybeSingle();
  if (!linha) return json({ ok: false, error: 'Fechamento não encontrado.' }, 404);
  const f = (linha.data || {}) as Obj;
  if (f.agencyClientId) return json({ ok: true, agencyClientId: f.agencyClientId, jaConcluido: true });
  if (f.status === 'cancelado') return json({ ok: false, error: 'Este fechamento está cancelado. Reabra antes de concluir.' }, 400);
  if (f.concluindoEm && Date.now() - Date.parse(f.concluindoEm) < 120_000) {
    return json({ ok: false, error: 'Já existe uma conclusão em andamento para este fechamento. Aguarde um instante.' }, 409);
  }
  const inicio = dataISO(f.inicio);
  if (!inicio) return json({ ok: false, error: 'Preencha a data de início antes de concluir.' }, 400);

  const { data: priv } = await admin.from('commercial_closing_private').select('data').eq('fechamento_id', id).maybeSingle();
  const cad = (priv?.data || {}) as Obj;
  const nome = texto(f.nome, 120) || texto(cad.nomeFantasia, 120) || texto(cad.razaoSocial, 120);
  if (!nome || ['undefined', 'null', '-'].includes(nome.toLowerCase())) return json({ ok: false, error: 'Dê um nome ao cliente antes de concluir.' }, 400);

  const vincularA = texto(b.agencyClientId, 60);
  let existente: Obj | null = null;
  if (vincularA) {
    const { data } = await admin.from('agency_clients').select('id, name, account_id').eq('id', vincularA).maybeSingle();
    if (!data) return json({ ok: false, error: 'O cliente escolhido não existe mais.' }, 404);
    existente = data;
  } else if (!b.criarMesmoAssim) {
    // nome igual (sem diferenciar maiúsculas): devolve a decisão para a equipe
    const { data: iguais } = await admin.from('agency_clients').select('id, name, status')
      .ilike('name', nome.replace(/[%_\\]/g, '\\$&')).limit(1);
    if (iguais?.length) {
      return json({ ok: false, codigo: 'nome-duplicado', clienteExistente: iguais[0],
        error: `Já existe um cliente chamado "${iguais[0].name}". Vincule a ele ou confirme que é outro cliente.` }, 409);
    }
  }

  // reserva: só passa quem gravar em cima da versão que leu (compare-and-swap)
  const agora = new Date().toISOString();
  const { data: reservou } = await admin.from('commercial_docs')
    .update({ data: { ...f, concluindoEm: agora } })
    .eq('colecao', 'fechamentos').eq('id', id).eq('updated_at', linha.updated_at)
    .select('id');
  if (!reservou?.length) return json({ ok: false, error: 'O fechamento acabou de mudar. Tente de novo.' }, 409);
  const liberar = () => patchDoc(admin, id, { concluindoEm: null }).catch(() => {});

  const meses = f.projeto ? null : Number(f.meses) || null;
  const valores = {
    start_date: inicio,
    end_date: meses ? mesesDepois(inicio, meses) : null,
    contract_months: meses,
    monthly_value: numero(f.valorMensal),
    monthly_value_tp: numero(f.valorMensalTp),
    monthly_value_sm: numero(f.valorMensalSm),
  };
  const notas = notasDoFechamento(id, f);
  let criadoId: string | null = null;
  let eramAtuais: string[] = [];

  try {
    let cliente: Obj;
    if (existente) {
      // renovação / novo contrato de quem já é cliente: igual ao "Renovar contrato" de Clientes Agência
      cliente = existente;
      const { data: atuais, error: e1 } = await admin.from('agency_client_contracts').update({ is_current: false })
        .eq('client_id', cliente.id).eq('is_current', true).select('id');
      if (e1) throw e1;
      eramAtuais = (atuais || []).map((k: Obj) => k.id);
    } else {
      const op = (f.operacao || {}) as Obj;
      const { data: novo, error } = await admin.from('agency_clients').insert({
        name: nome,
        status: 'ativo',
        ...valores,
        due_day: Number(f.diaVencimento) >= 1 && Number(f.diaVencimento) <= 31 ? Number(f.diaVencimento) : null,
        has_contract: false,
        has_traffic_paid: !!op.has_traffic_paid,
        has_social_media: !!op.has_social_media,
        has_google_meu_negocio: !!op.has_google_meu_negocio,
        has_video_maker: !!op.has_video_maker,
        instagram_url: urlInstagram(cad.instagram),
        obs: notas,
      }).select('id, name, account_id').single();
      if (error) throw error;
      cliente = novo;
      criadoId = novo.id;
    }

    const { error: e2 } = await admin.from('agency_client_contracts').insert({
      client_id: cliente.id,
      account_id: cliente.account_id ?? null,
      ...valores,
      notes: notas,
      is_current: true,
    });
    if (e2) throw e2;

    if (existente) {
      const { error: e3 } = await admin.from('agency_clients').update(valores).eq('id', cliente.id);
      if (e3) throw e3;
    }

    await patchDoc(admin, id, {
      status: 'concluido',
      agencyClientId: cliente.id,
      agencyClientNome: cliente.name,
      clienteVinculado: !!existente,
      concluidoEm: agora,
      concluidoPor: userId,
      concluindoEm: null,
      atualizadoEm: agora,
    });
    console.log('commercial-closing concluir', id, cliente.id, existente ? 'vinculado' : 'criado', userId);
    return json({ ok: true, agencyClientId: cliente.id, accountId: cliente.account_id ?? null, criado: !existente });
  } catch (e) {
    // desfaz o cliente criado agora (o contrato dele cai junto, ON DELETE CASCADE)
    if (criadoId) await admin.from('agency_clients').delete().eq('id', criadoId);
    // renovação que falhou no meio: o contrato que era o atual volta a ser
    if (eramAtuais.length) {
      await admin.from('agency_client_contracts').delete().eq('client_id', existente!.id).eq('is_current', true).eq('notes', notas);
      await admin.from('agency_client_contracts').update({ is_current: true }).in('id', eramAtuais);
    }
    await liberar();
    throw e;
  }
}

async function contrato(admin: SupabaseClient, userId: string, b: Obj) {
  if (!integracao()) return json({ ok: false, error: SEM_INTEGRACAO }, 503);
  const id = texto(b.fechamentoId, 80);
  const modelo = texto(b.modelo, 40);
  if (!id || !modelo) return json({ ok: false, error: 'Escolha o modelo do contrato.' }, 400);
  const { data: linha } = await admin.from('commercial_docs').select('data').eq('colecao', 'fechamentos').eq('id', id).maybeSingle();
  if (!linha) return json({ ok: false, error: 'Fechamento não encontrado.' }, 404);
  const f = (linha.data || {}) as Obj;
  if (f.status === 'cancelado') return json({ ok: false, error: 'Este fechamento está cancelado.' }, 400);
  const { data: priv } = await admin.from('commercial_closing_private').select('data').eq('fechamento_id', id).maybeSingle();
  const cad = (priv?.data || {}) as Obj;
  if (!texto(cad.razaoSocial) || !so(cad.documento)) {
    return json({ ok: false, error: 'Falta o cadastro do cliente (razão social e CNPJ/CPF). Mande o link de cadastro ou preencha à mão.' }, 400);
  }

  const r = await chamarContratos('/api/externo/rascunhos', { method: 'POST', body: JSON.stringify(payloadDoContrato(id, f, cad, modelo, b)) });
  if (!r?.id || !r?.url) throw new Error('O sistema de contratos não devolveu o rascunho.');
  const registro = {
    id: r.id, url: String(r.url), modelo, modeloNome: texto(b.modeloNome, 120),
    geradoEm: new Date().toISOString(), geradoPor: userId,
  };
  // rascunho que já existia (idempotente): mantém o modelo registrado da primeira vez
  const contratoFinal = r.existente && f.contrato?.id === r.id ? { ...registro, modelo: f.contrato.modelo, modeloNome: f.contrato.modeloNome } : registro;
  await patchDoc(admin, id, { contrato: contratoFinal, atualizadoEm: new Date().toISOString() });
  return json({ ok: true, contrato: contratoFinal, existente: !!r.existente, validacao: r.validacao || null });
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

    const b = (await req.json().catch(() => null)) as Obj | null;
    const acao = texto(b?.acao, 20);
    if (acao === 'modelos') {
      if (!integracao()) return json({ ok: false, error: SEM_INTEGRACAO }, 503);
      const r = await chamarContratos('/api/externo/modelos');
      return json({ ok: true, modelos: Array.isArray(r?.modelos) ? r.modelos : [], modos: r?.modos || {} });
    }
    if (acao !== 'concluir' && acao !== 'contrato') return json({ ok: false, error: 'Ação desconhecida.' }, 400);

    const { data: gestor } = await comoUsuario.rpc('is_commercial_manager');
    if (gestor !== true) return json({ ok: false, error: 'Só Owner e Admin concluem fechamentos e geram contratos.' }, 403);

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    return acao === 'concluir' ? await concluir(admin, u.user.id, b!) : await contrato(admin, u.user.id, b!);
  } catch (e) {
    console.error('commercial-closing', e);
    const status = (e as { status?: number })?.status;
    const msg = e instanceof Error ? e.message : (e as { message?: string })?.message || String(e);
    return json({ ok: false, error: status ? msg : `Não deu para concluir agora: ${msg}` }, status || 500);
  }
});
