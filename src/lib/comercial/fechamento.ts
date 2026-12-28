/**
 * Fechamentos (Fase 6 do Comercial) — a ponte entre a proposta fechada e o
 * cliente da agência. Veio do Agência Hub (src/lib/fechamento.ts), enxugado:
 *
 *  - commercial_docs `fechamentos/{id}` → o caso: origem (proposta e
 *    diagnóstico), linha e serviços, valores, condições de pagamento, início,
 *    vencimento, status, token do link de cadastro, cliente criado e o
 *    rascunho do contrato. Todo mundo do Comercial lê.
 *  - commercial_closing_private `{fechamento_id}` → o CADASTRO (CNPJ/CPF,
 *    endereço, representante). Só gestor do Comercial lê; o link público grava
 *    pela função commercial-closing-public.
 *
 * O formulário é FIXO aqui (no Hub era editável por modelo). As regras de
 * validação têm espelho em supabase/functions/commercial-closing-public —
 * ao mexer aqui, mexa lá.
 */
import { brl, servicosAtivos, type Proposta } from "@/lib/comercial/comercial"

// ---------------------------------------------------------------------------
// Status
// ---------------------------------------------------------------------------

export type StatusFechamento = 'rascunho' | 'aguardando-cadastro' | 'cadastro-recebido' | 'concluido' | 'cancelado'

export const STATUS_FECHAMENTO: { id: StatusFechamento; rotulo: string; descricao: string; classe: string }[] = [
  { id: 'rascunho', rotulo: 'Rascunho', descricao: 'Fechamento aberto; falta mandar o link de cadastro.', classe: 'bg-slate-100 text-slate-600' },
  { id: 'aguardando-cadastro', rotulo: 'Aguardando cadastro', descricao: 'Link enviado; esperando o cliente preencher.', classe: 'bg-amber-50 text-amber-700' },
  { id: 'cadastro-recebido', rotulo: 'Cadastro recebido', descricao: 'O cliente preencheu; confira e conclua.', classe: 'bg-[#FFD3B0]/50 text-[#C2410C]' },
  { id: 'concluido', rotulo: 'Concluído', descricao: 'Virou cliente da agência.', classe: 'bg-emerald-50 text-emerald-700' },
  { id: 'cancelado', rotulo: 'Cancelado', descricao: 'O fechamento não seguiu.', classe: 'bg-slate-100 text-slate-400' },
]

export const rotuloStatus = (s?: string) => STATUS_FECHAMENTO.find((x) => x.id === s) || STATUS_FECHAMENTO[0]

// ---------------------------------------------------------------------------
// Pagamento — as quatro formas que a Sua Agência pratica (portado do Hub)
// ---------------------------------------------------------------------------

export type FormaPagamento = 'avista' | 'cartao' | 'misto' | 'parcelado'

export const FORMAS_PAGAMENTO: { id: FormaPagamento; rotulo: string; descricao: string }[] = [
  { id: 'avista', rotulo: 'À vista (PIX ou boleto)', descricao: 'O valor total do contrato pago de uma vez, na entrada.' },
  { id: 'cartao', rotulo: 'Cartão de crédito', descricao: 'O total no cartão, em até 12 vezes, cobrado na entrada.' },
  { id: 'misto', rotulo: 'Parte à vista + parte no cartão', descricao: 'Uma parte no PIX/boleto e o restante no cartão, tudo na entrada.' },
  { id: 'parcelado', rotulo: 'Parcelado no boleto', descricao: 'Parcelas mensais — iguais, com entrada maior ou crescentes.' },
]

export interface ParcelaCobranca {
  id: string
  valor: number | null
  /** Vencimento em ISO (YYYY-MM-DD). */
  vencimento: string
}

export interface CobrancaFechamento {
  /** Valor total do contrato — a base de tudo aqui. */
  valorTotal?: number | null
  forma?: FormaPagamento
  /** À vista, cartão e misto acontecem na entrada: a data do pagamento. */
  dataPagamento?: string
  valorCartao?: number | null
  parcelasCartao?: number
  valorAvista?: number | null
  parcelas?: ParcelaCobranca[]
  observacoes?: string
}

export function totalDistribuido(c?: CobrancaFechamento | null): number {
  if (!c) return 0
  if (c.forma === 'misto') return (c.valorAvista || 0) + (c.valorCartao || 0)
  if (c.forma === 'parcelado') return (c.parcelas || []).reduce((s, p) => s + (p.valor || 0), 0)
  if (c.forma === 'cartao') return c.valorCartao || c.valorTotal || 0
  return c.valorTotal || 0
}

/** Diferença entre o total e o distribuído; centavos de arredondamento não contam. */
export function diferencaCobranca(c?: CobrancaFechamento | null): number {
  const total = c?.valorTotal || 0
  if (!total) return 0
  const dif = total - totalDistribuido(c)
  return Math.abs(dif) < 0.02 ? 0 : dif
}

/** Soma meses a uma data ISO, preservando o dia quando possível (31/01 + 1 = 28/02). */
export function mesesDepois(iso: string, meses: number): string {
  const base = new Date(`${iso}T12:00:00`)
  if (isNaN(base.getTime())) return iso
  const dia = base.getDate()
  base.setMonth(base.getMonth() + meses)
  if (base.getDate() < dia) base.setDate(0)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${base.getFullYear()}-${p(base.getMonth() + 1)}-${p(base.getDate())}`
}

/** O carnê: N parcelas mensais; com `entrada`, a primeira leva esse valor e o resto divide igual. */
export function gerarParcelas(total: number, quantidade: number, primeiroVencimento: string, entrada?: number | null): ParcelaCobranca[] {
  const n = Math.max(1, Math.min(36, Math.round(quantidade || 1)))
  const primeira = entrada && entrada > 0 && n > 1 ? entrada : null
  const restante = primeira ? total - primeira : total
  const demais = primeira ? n - 1 : n
  const base = Math.floor((restante / demais) * 100) / 100
  const parcelas: ParcelaCobranca[] = []
  for (let i = 0; i < n; i++) {
    const ehPrimeira = i === 0 && !!primeira
    let valor = ehPrimeira ? primeira! : base
    if (i === n - 1 && !ehPrimeira) valor = Math.round((total - ((primeira || 0) + base * (demais - 1))) * 100) / 100
    parcelas.push({ id: `p${i + 1}-${Math.random().toString(36).slice(2, 6)}`, valor: Math.round(valor * 100) / 100, vencimento: mesesDepois(primeiroVencimento, i) })
  }
  return parcelas
}

/** Resumo em uma linha — vai para o contrato, para as notas do cliente e para o card. */
export function resumoPagamento(c?: CobrancaFechamento | null): string {
  if (!c || !c.forma) return ''
  const total = c.valorTotal || 0
  switch (c.forma) {
    case 'avista':
      return `${brl(total)} à vista (PIX ou boleto)`
    case 'cartao': {
      const n = c.parcelasCartao || 1
      return `${brl(total)} no cartão em ${n}x de ${brl((c.valorCartao || total) / n)}`
    }
    case 'misto':
      return `${brl(c.valorAvista || 0)} à vista + ${brl(c.valorCartao || 0)} no cartão em ${c.parcelasCartao || 1}x`
    case 'parcelado': {
      const ps = (c.parcelas || []).filter((p) => p.valor)
      if (!ps.length) return `${brl(total)} parcelado no boleto`
      const valores = ps.map((p) => p.valor || 0)
      const iguais = valores.every((v) => Math.abs(v - valores[0]) < 0.02)
      return iguais
        ? `${brl(total)} em ${ps.length}x de ${brl(valores[0])} no boleto`
        : `${brl(total)} no boleto em ${ps.length} parcelas: ${valores.map(brl).join(' + ')}`
    }
    default:
      return ''
  }
}

// ---------------------------------------------------------------------------
// O fechamento
// ---------------------------------------------------------------------------

/** Serviços que viram as marcações do cliente em Clientes Agência (colunas has_*). */
export const SERVICOS_OPERACAO: { id: 'has_traffic_paid' | 'has_social_media' | 'has_google_meu_negocio' | 'has_video_maker'; rotulo: string; servicos: string[] }[] = [
  { id: 'has_traffic_paid', rotulo: 'Tráfego pago', servicos: ['tp', 'tp-google'] },
  { id: 'has_social_media', rotulo: 'Social media', servicos: ['sm'] },
  { id: 'has_google_meu_negocio', rotulo: 'Google Meu Negócio', servicos: ['gmn'] },
  { id: 'has_video_maker', rotulo: 'Video maker (captação)', servicos: ['cp'] },
]
export type ServicoOperacao = typeof SERVICOS_OPERACAO[number]['id']

export interface ContratoFechamento {
  id: number | string
  url: string
  modelo: string
  modeloNome?: string
  geradoEm?: string
  geradoPor?: string
}

export interface Fechamento {
  id: string
  /** Nome de trabalho (o restaurante) — vira o nome do cliente. */
  nome: string
  decisor?: string
  telefone?: string
  status: StatusFechamento
  propostaId?: string
  diagnosticoId?: string
  linhaId?: string
  linhaNome?: string
  /** Projeto (valor fechado) ou recorrente. */
  projeto?: boolean
  meses?: number
  /** Ids do catálogo ativos na proposta. */
  servicosIds?: string[]
  /** Serviços e entregas combinados, em texto livre. */
  servicos?: string
  /** Marcações da operação (Clientes Agência). */
  operacao?: Partial<Record<ServicoOperacao, boolean>>
  valorMensal?: number | null
  /** Divisão opcional do mensal (colunas monthly_value_tp / monthly_value_sm). */
  valorMensalTp?: number | null
  valorMensalSm?: number | null
  implantacao?: { valor?: number | null; parcelas?: number; primeiroVencimento?: string }
  cobranca?: CobrancaFechamento
  /** Data de início (ISO). */
  inicio?: string
  diaVencimento?: number | null
  notas?: string
  // link de cadastro
  cadastroToken?: string
  cadastroExpiraEm?: string
  cadastroEnviadoEm?: string
  cadastroRecebidoEm?: string
  /** Nome que veio no cadastro (fantasia ou razão social) — o resto fica no privado. */
  cadastroNome?: string
  // conclusão
  agencyClientId?: string
  agencyClientNome?: string
  clienteVinculado?: boolean
  concluidoEm?: string
  concluidoPor?: string
  contrato?: ContratoFechamento
  criadoPor?: string
  criadoEm?: string
  atualizadoEm?: string
  [key: string]: any
}

/** Novo fechamento a partir de uma proposta salva (cópia leve: valores e serviços). */
export function fechamentoDaProposta(p: Proposta, nomesServicos: Map<string, string>): Omit<Fechamento, 'id' | 'status'> {
  const linha = p.linhaSnapshot
  const ativos = linha ? servicosAtivos(linha, p.alavancas || {}).map((s) => s.servicoId) : []
  const operacao = Object.fromEntries(SERVICOS_OPERACAO.map((s) => [s.id, s.servicos.some((id) => ativos.includes(id))]))
  const projeto = !!linha?.projeto
  const meses = projeto ? 1 : Number(p.meses) || 6
  const tcv = Number(p.tcv) || 0
  const precoMes = Number(p.precoMes) || (meses ? Math.round((tcv / meses) * 100) / 100 : 0)
  return {
    nome: (p.restaurante || p.decisor || '').trim(),
    decisor: p.decisor || '',
    propostaId: p.id,
    ...(p.diagnosticoId ? { diagnosticoId: String(p.diagnosticoId) } : {}),
    linhaId: p.linhaId,
    linhaNome: linha?.nome || p.linhaId,
    projeto,
    meses,
    servicosIds: ativos,
    servicos: ativos.map((id) => nomesServicos.get(id) || id).join(', '),
    operacao,
    valorMensal: projeto ? null : precoMes || null,
    cobranca: { valorTotal: tcv || null },
    implantacao: projeto ? { valor: tcv || null, parcelas: 1 } : { valor: p.valorImplantacao ?? null, parcelas: 1 },
  }
}

/** Data final do contrato como a Gestão conta (início + meses, mesmo dia). */
export const fimDoContrato = (inicio?: string, meses?: number) => (inicio && meses ? mesesDepois(inicio, meses) : '')

/** Modelo do sistema de contratos que mais combina com os serviços. */
export function modeloSugerido(f: Pick<Fechamento, 'operacao' | 'servicosIds' | 'projeto'>): string {
  const o = f.operacao || {}
  const ids = f.servicosIds || []
  if (ids.includes('agente-ia') && !o.has_traffic_paid && !o.has_social_media) return 'agente-ia'
  if (o.has_traffic_paid && o.has_social_media) return 'completo'
  if (o.has_traffic_paid) return 'trafego'
  if (o.has_social_media && o.has_google_meu_negocio) return 'social-gmn'
  if (o.has_social_media) return 'social'
  if (o.has_google_meu_negocio) return 'gmn'
  return f.projeto ? 'umami-entrada' : 'trafego'
}

// ---------------------------------------------------------------------------
// O cadastro (formulário fixo) — máscaras e validação
// ---------------------------------------------------------------------------

export type TipoCampo = 'texto' | 'textarea' | 'email' | 'telefone' | 'cpf' | 'documento' | 'cep' | 'numero' | 'uf'

export interface CampoCadastro {
  id: string
  rotulo: string
  tipo: TipoCampo
  obrigatorio?: boolean
  ajuda?: string
  placeholder?: string
  largo?: boolean
}

export interface SecaoCadastro { id: string; titulo: string; descricao?: string; campos: CampoCadastro[] }

export const SECOES_CADASTRO: SecaoCadastro[] = [
  {
    id: 'empresa',
    titulo: 'Dados da empresa',
    descricao: 'Como consta no CNPJ — é o que vai no contrato e na nota fiscal.',
    campos: [
      { id: 'razaoSocial', rotulo: 'Razão social', tipo: 'texto', obrigatorio: true, largo: true, ajuda: 'Pessoa física? Escreva o seu nome completo.' },
      { id: 'nomeFantasia', rotulo: 'Nome fantasia', tipo: 'texto', ajuda: 'O nome que aparece para o público.' },
      { id: 'documento', rotulo: 'CNPJ (ou CPF)', tipo: 'documento', obrigatorio: true, ajuda: 'CNPJ da empresa; CPF só se o contrato for em nome de pessoa física.' },
      { id: 'instagram', rotulo: 'Instagram', tipo: 'texto', placeholder: '@restaurante' },
      { id: 'cep', rotulo: 'CEP', tipo: 'cep', obrigatorio: true, ajuda: 'Preenchemos o endereço automaticamente.' },
      { id: 'logradouro', rotulo: 'Logradouro', tipo: 'texto', obrigatorio: true, largo: true },
      { id: 'numero', rotulo: 'Número', tipo: 'texto', obrigatorio: true, placeholder: 'Ex.: 123A' },
      { id: 'complemento', rotulo: 'Complemento', tipo: 'texto' },
      { id: 'bairro', rotulo: 'Bairro', tipo: 'texto', obrigatorio: true },
      { id: 'cidade', rotulo: 'Cidade', tipo: 'texto', obrigatorio: true },
      { id: 'estado', rotulo: 'Estado', tipo: 'uf', obrigatorio: true },
    ],
  },
  {
    id: 'representante',
    titulo: 'Quem assina o contrato',
    descricao: 'O representante legal da empresa.',
    campos: [
      { id: 'repNome', rotulo: 'Nome completo', tipo: 'texto', obrigatorio: true, largo: true },
      { id: 'repCpf', rotulo: 'CPF', tipo: 'cpf', obrigatorio: true },
      { id: 'repCargo', rotulo: 'Cargo na empresa', tipo: 'texto', placeholder: 'Sócio, gerente…' },
      { id: 'repEmail', rotulo: 'E-mail', tipo: 'email', obrigatorio: true, ajuda: 'Para onde vai o contrato para assinatura.' },
      { id: 'repTelefone', rotulo: 'Telefone / WhatsApp', tipo: 'telefone', obrigatorio: true },
    ],
  },
  {
    id: 'financeiro',
    titulo: 'Financeiro',
    descricao: 'Para a emissão das cobranças e da nota fiscal.',
    campos: [
      { id: 'emailFinanceiro', rotulo: 'E-mail do financeiro', tipo: 'email', ajuda: 'Preencha só se for diferente do representante.' },
      { id: 'telefoneFinanceiro', rotulo: 'Telefone do financeiro', tipo: 'telefone', ajuda: 'Preencha só se for diferente do representante.' },
      { id: 'inscricaoMunicipal', rotulo: 'Inscrição municipal', tipo: 'texto', ajuda: 'Se a prefeitura exigir na nota de serviço.' },
      { id: 'observacoes', rotulo: 'Alguma observação para a nossa equipe?', tipo: 'textarea', largo: true },
    ],
  },
]

export const CAMPOS_CADASTRO: CampoCadastro[] = SECOES_CADASTRO.flatMap((s) => s.campos)
export type DadosCadastro = Partial<Record<string, string>>

/** Limites do que o link público aceita (iguais na função). */
export const LIMITE_TEXTO = 200
export const LIMITE_TEXTAREA = 1500

export const so = (v: string) => String(v || '').replace(/\D/g, '')

export function mascaraCpf(v: string): string {
  return so(v).slice(0, 11).replace(/^(\d{3})(\d)/, '$1.$2').replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1-$2')
}
export function mascaraCnpj(v: string): string {
  return so(v).slice(0, 14).replace(/^(\d{2})(\d)/, '$1.$2').replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3').replace(/\.(\d{3})(\d)/, '.$1/$2').replace(/(\d{4})(\d)/, '$1-$2')
}
/** Até 11 dígitos formata como CPF; daí em diante, como CNPJ. */
export const mascaraDocumento = (v: string) => (so(v).length <= 11 ? mascaraCpf(v) : mascaraCnpj(v))
export function mascaraTelefone(v: string): string {
  const d = so(v).slice(0, 11)
  if (d.length <= 10) return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{4})(\d)/, '$1-$2')
  return d.replace(/^(\d{2})(\d)/, '($1) $2').replace(/(\d{5})(\d)/, '$1-$2')
}
export const mascaraCep = (v: string) => so(v).slice(0, 8).replace(/^(\d{5})(\d)/, '$1-$2')

export function cpfValido(v: string): boolean {
  const d = so(v)
  if (d.length !== 11 || /^(\d)\1{10}$/.test(d)) return false
  const dv = (ate: number) => {
    let soma = 0
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * (ate + 1 - i)
    const r = (soma * 10) % 11
    return r === 10 ? 0 : r
  }
  return dv(9) === Number(d[9]) && dv(10) === Number(d[10])
}
export function cnpjValido(v: string): boolean {
  const d = so(v)
  if (d.length !== 14 || /^(\d)\1{13}$/.test(d)) return false
  const dv = (ate: number) => {
    const pesos = ate === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    let soma = 0
    for (let i = 0; i < ate; i++) soma += Number(d[i]) * pesos[i]
    const r = soma % 11
    return r < 2 ? 0 : 11 - r
  }
  return dv(12) === Number(d[12]) && dv(13) === Number(d[13])
}
export const emailValido = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim())
export const telefoneValido = (v: string) => [10, 11].includes(so(v).length)

export const UFS = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO']

export function aplicarMascara(tipo: TipoCampo, valor: string): string {
  switch (tipo) {
    case 'cpf': return mascaraCpf(valor)
    case 'documento': return mascaraDocumento(valor)
    case 'telefone': return mascaraTelefone(valor)
    case 'cep': return mascaraCep(valor)
    case 'numero': return so(valor).slice(0, 4)
    case 'uf': return String(valor || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 2)
    default: return valor
  }
}

/** Erro do campo, ou null. Vazio + opcional = válido. */
export function erroDoCampo(campo: CampoCadastro, valor: string): string | null {
  const v = String(valor ?? '').trim()
  if (!v) return campo.obrigatorio ? 'Preencha este campo.' : null
  switch (campo.tipo) {
    case 'cpf': return cpfValido(v) ? null : 'CPF inválido — confira os números.'
    case 'documento': {
      const n = so(v).length
      if (n === 14) return cnpjValido(v) ? null : 'CNPJ inválido — confira os números.'
      if (n === 11) return cpfValido(v) ? null : 'CPF inválido — confira os números.'
      return 'Informe o CNPJ (14 dígitos) ou o CPF (11 dígitos).'
    }
    case 'email': return emailValido(v) && v.length <= 160 ? null : 'E-mail inválido.'
    case 'telefone': return telefoneValido(v) ? null : 'Telefone incompleto — com DDD.'
    case 'cep': return so(v).length === 8 ? null : 'CEP incompleto.'
    case 'uf': return UFS.includes(v.toUpperCase()) ? null : 'Estado inválido (use a sigla, ex.: MG).'
    case 'textarea': return v.length > LIMITE_TEXTAREA ? 'Texto longo demais.' : null
    default: return v.length > LIMITE_TEXTO ? 'Texto longo demais.' : null
  }
}

export function validarCadastro(dados: DadosCadastro): Record<string, string> {
  const erros: Record<string, string> = {}
  for (const campo of CAMPOS_CADASTRO) {
    const erro = erroDoCampo(campo, dados[campo.id] || '')
    if (erro) erros[campo.id] = erro
  }
  return erros
}

/** Só os campos do formulário, aparados (o que vai para o banco). */
export function limparCadastro(dados: DadosCadastro): Record<string, string> {
  const saida: Record<string, string> = {}
  for (const campo of CAMPOS_CADASTRO) {
    const v = String(dados[campo.id] ?? '').trim()
    if (v) saida[campo.id] = v.slice(0, campo.tipo === 'textarea' ? LIMITE_TEXTAREA : LIMITE_TEXTO)
  }
  return saida
}

/** Endereço do cadastro numa linha. */
export function enderecoEmLinha(d: DadosCadastro): string {
  return [
    [d.logradouro, d.numero].filter(Boolean).join(', '),
    d.complemento, d.bairro,
    [d.cidade, d.estado].filter(Boolean).join(' - '),
    d.cep ? `CEP ${d.cep}` : '',
  ].filter(Boolean).join(' · ')
}

/** Mensagem pronta para o WhatsApp com o link de cadastro. */
export function mensagemDoLink(nome: string | undefined, url: string): string {
  const primeiro = String(nome || '').trim().split(/\s+/)[0]
  return `Olá${primeiro ? `, ${primeiro}` : ''}! Que alegria ter vocês com a Sua Agência. 🧡\n\nPara prepararmos o contrato, preencha o cadastro da empresa neste link (leva uns 5 minutos):\n${url}\n\nQualquer dúvida, é só chamar.`
}

const ALFABETO_TOKEN = 'abcdefghjkmnpqrstuvwxyz23456789'
export const TAMANHO_TOKEN_CADASTRO = 16

/** "frutos-de-goias-<16 caracteres>" — mais longo que o da proposta porque este link grava dados. */
export function novoTokenDoCadastro(nome: string | undefined): string {
  const bytes = crypto.getRandomValues(new Uint8Array(TAMANHO_TOKEN_CADASTRO))
  const codigo = Array.from(bytes, (b) => ALFABETO_TOKEN[b % ALFABETO_TOKEN.length]).join('')
  const slug = String(nome || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '')
  return slug ? `${slug}-${codigo}` : codigo
}
