import type { ReuniaoNoDiagnostico, ReuniaoVinculada } from './reunioes'
import { z } from 'zod'
import { brl, NIVEIS_DIAGNOSTICO } from './comercial'

/**
 * Diagnóstico comercial — a reunião de diagnóstico estruturada.
 *
 * Substitui o bloco de notas do Google Docs: o vendedor anota o cenário do
 * restaurante AO VIVO (faturamento, ticket, canais, dificuldades), destaca o
 * que é dor central, projeta o crescimento com premissas editáveis e depois
 * pede o diagnóstico à IA (método Sua Agência + SPIN + catálogo vigente). O
 * resultado recomenda uma linha de serviço e desagua no gerador de proposta.
 *
 * Coleção 'diagnosticos' da tabela commercial_docs (só quem tem o Comercial
 * — as bandas e a leitura de negociação são sensíveis). Veio do Agência Hub.
 */

// ---------------------------------------------------------------------------
// O funil do diagnóstico
// ---------------------------------------------------------------------------

export type StatusDiagnostico =
  | 'agendado' | 'diagnostico' | 'direcionamento' | 'proposta' | 'fechado' | 'perdido'

export const STATUS_DIAGNOSTICO: { id: StatusDiagnostico; rotulo: string }[] = [
  { id: 'agendado', rotulo: 'Agendado' },
  { id: 'diagnostico', rotulo: 'Em diagnóstico' },
  { id: 'direcionamento', rotulo: 'Direcionamento' },
  { id: 'proposta', rotulo: 'Em proposta' },
  { id: 'fechado', rotulo: 'Fechado 🎉' },
  { id: 'perdido', rotulo: 'Perdido' },
]

/**
 * Avança o status só para frente no funil — os fluxos automáticos (gerar IA,
 * montar proposta) NUNCA rebaixam um deal. 'fechado' é definitivo para a
 * automação; 'perdido' reabre quando nasce proposta nova (deal ressuscitado).
 * O select manual da equipe continua livre.
 */
export function avancarStatus(atual: StatusDiagnostico, proposto: StatusDiagnostico): StatusDiagnostico {
  if (atual === 'fechado') return atual
  if (atual === 'perdido') return proposto
  const idx = (s: StatusDiagnostico) => STATUS_DIAGNOSTICO.findIndex((x) => x.id === s)
  return idx(proposto) > idx(atual) ? proposto : atual
}

// ---------------------------------------------------------------------------
// O cenário coletado na reunião
// ---------------------------------------------------------------------------

/** Uma dificuldade anotada — `dor: true` é o "destacado em vermelho". */
export interface Dificuldade {
  id: string
  texto: string
  dor?: boolean
}

export const CANAIS_VENDA = [
  'Salão', 'Delivery próprio', 'iFood', 'WhatsApp / reservas', 'Balcão / retirada', 'Eventos',
] as const

export interface CenarioDiagnostico {
  /** R$/mês. null/ausente = não informado (nunca zero inventado). */
  faturamentoAtual?: number | null
  faturamentoDesejado?: number | null
  ticketMedio?: number | null
  /** Canais de venda que existem hoje. */
  canais?: string[]
  canalPrincipal?: string
  /** R$/mês investidos em marketing hoje (verba de mídia + fornecedores). */
  verbaMarketing?: number | null
  /** O que ele já faz de marketing (agência anterior, sobrinho, nada…). */
  marketingAtual?: string
  /** Quem toca o dia a dia (sozinho, gerente, equipe própria…). */
  equipeInterna?: string
  dificuldades?: Dificuldade[]
  /** O que ele sente/perde com esses problemas — a matéria-prima da urgência. */
  impacto?: string
  /** Notas livres da reunião. */
  contexto?: string
}

export interface Diagnostico {
  id: string
  restaurante: string
  decisor?: string
  telefone?: string
  instagram?: string
  cidade?: string
  /** Como o lead chegou (indicação, tráfego, social, evento…). */
  origem?: string
  status: StatusDiagnostico
  /** LEGADO (ficha v1 estruturada) — lido só para migrar para `notas`. */
  cenario?: CenarioDiagnostico
  /** A migração do cenário v1 já rodou (apagar as notas não a repete). */
  cenarioMigrado?: boolean
  /**
   * As anotações da reunião — HTML sanitizado do editor livre (negrito,
   * listas e <span class="dor"> para os destaques em vermelho).
   */
  notas?: string
  /** Nível diagnosticado (rótulo de NIVEIS_DIAGNOSTICO) — a IA sugere, a equipe confirma. */
  nivel?: string
  /** A projeção de crescimento (modelo Sua Agência Projection). */
  projecao?: ProjecaoDiagnostico
  ia?: DiagnosticoIAGravado
  /**
   * A reunião comercial vinculada: um SNAPSHOT do resumo SPIN do módulo
   * Reuniões comerciais — é o que entra no diagnóstico com IA. A transcrição
   * inteira fica no módulo.
   */
  reuniaoComercial?: ReuniaoNoDiagnostico
  /** As reuniões ligadas (R1, R2, retornos). Ausente = diagnóstico antigo, que só tem `reuniaoComercial`. */
  reunioesComerciais?: ReuniaoVinculada[]
  /**
   * LEGADO do Hub (out/2026, 1 dia): metadados da transcrição crua importada
   * direto no diagnóstico. Aqui só é lido para exibição — a transcrição em
   * si não foi trazida.
   */
  reuniao?: {
    titulo?: string
    inicio?: string
    falas?: number
    partes?: number
    participantes?: string[]
    importadaEm?: unknown
    importadaPor?: string
  }
  /** Ajustes e lembretes do vendedor por cima do que a IA trouxe. */
  anotacoesVendedor?: string
  /** O que a qualificação (SDR) levantou antes da reunião. Vai para a ficha do cliente. */
  anotacoesQualificacao?: string
  /** Proposta gerada a partir deste diagnóstico. */
  propostaId?: string
  criadoPor?: string
  criadoEm?: unknown
  atualizadoEm?: unknown
  [key: string]: any
}

// ---------------------------------------------------------------------------
// Projeção de crescimento — o Sua Agência Projection (Lovable) nativo.
//
// Modelo multiplicativo: faturamento = ticket × clientes únicos × recorrência.
// As três alavancas ("vender melhor, vender mais, vender mais vezes") são
// percentuais sobre os números atuais, e as ferramentas pré-estipuladas de
// cada alavanca carregam faixas de impacto que sugerem esses percentuais.
// ---------------------------------------------------------------------------

export interface EntradasProjecao {
  /** R$/mês. null = não informado (nunca zero inventado). */
  faturamentoAtual: number | null
  faturamentoMeta: number | null
  ticketMedio: number | null
  /** Quantas vezes o cliente volta por mês (ex.: 1.2). */
  recorrencia: number | null
}

export const ENTRADAS_VAZIAS: EntradasProjecao = {
  faturamentoAtual: null, faturamentoMeta: null, ticketMedio: null, recorrencia: null,
}

/** Número pt-BR com 1 casa no máximo — o formato padrão da projeção (UI e prompt). */
export const numeroBr = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export type AlavancaId = 'ticket' | 'clientes' | 'recorrencia'

export const ALAVANCAS_INFO: { id: AlavancaId; rotulo: string; subtitulo: string; dica: string }[] = [
  { id: 'ticket', rotulo: 'Ticket médio', subtitulo: 'Vender melhor', dica: 'Aumentar o valor por pedido' },
  { id: 'clientes', rotulo: 'Novos clientes', subtitulo: 'Vender mais', dica: 'Atrair mais clientes' },
  { id: 'recorrencia', rotulo: 'Recorrência', subtitulo: 'Vender mais vezes', dica: 'Fazer clientes voltarem' },
]

/** Ajuste de cada alavanca, em % de aumento sobre o atual. */
export type AlavancasProjecao = Record<AlavancaId, number>

export const ALAVANCAS_ZERADAS: AlavancasProjecao = { ticket: 0, clientes: 0, recorrencia: 0 }

/** Estado por ferramenta gravado no doc (delta sobre o catálogo em código). */
export interface EstadoFerramenta {
  marcada?: boolean
  nota?: string
}

export interface ProjecaoDiagnostico {
  entradas: EntradasProjecao
  alavancas: AlavancasProjecao
  /** id da ferramenta → estado (só o que mudou; o catálogo vive no código). */
  ferramentas?: Record<string, EstadoFerramenta>
  /**
   * A linha de serviço que está sendo apresentada. Ausente = "todas as
   * ferramentas", que é como todo diagnóstico antigo continua abrindo.
   * A linha é uma LENTE: muda o que aparece, nunca o que soma.
   */
  linhaId?: string
}

export const PROJECAO_VAZIA: ProjecaoDiagnostico = {
  entradas: ENTRADAS_VAZIAS,
  alavancas: ALAVANCAS_ZERADAS,
}

export interface FerramentaCrescimento {
  id: string
  alavanca: AlavancaId
  ordem: number
  rotulo: string
  descricao: string
  /**
   * QUEM entrega. Aponta para um `Servico` do catálogo comercial (sm, tp,
   * crm, cp, gmn, ifood) ou para 'estrategia' — as ações que o restaurante
   * executa sob direção da Sua Agência. É o que faz a linha escolhida revelar as
   * ferramentas certas, sem tabela de-para paralela: o catálogo comercial já
   * diz quais serviços cada linha entrega.
   */
  servicoId: string
  /** Faixa de impacto esperado na alavanca, em %. */
  impactoMin: number
  impactoMax: number
  /** Fora das listas sem sumir do banco (ferramenta antiga que foi fundida). */
  arquivado?: boolean
}

/**
 * Serviços que aparecem em QUALQUER linha — o guarda-chuva do método. É o
 * único lugar do código com esse caso especial: a Direção Estratégica compõe
 * as 6 linhas, então as ações do restaurante penduradas nela nunca somem.
 */
export const SERVICOS_QUADRO: string[] = ['estrategia']

/**
 * Ferramentas que foram fundidas em outra. Aplicado na LEITURA do estado para
 * que diagnóstico antigo não perca a marcação de uma ferramenta que sumiu.
 */
export const FERRAMENTAS_FUNDIDAS: Record<string, string> = {
  'gl-ticket-4': 'gl-ticket-1',
}

/**
 * As ferramentas de crescimento — array PLANO (cada uma diz sua alavanca).
 *
 * Plano e não agrupado de propósito: é o formato que `mesclarComSeed` já sabe
 * mesclar (id + ordem + arquivado), então no dia em que a agência puder
 * editá-las em runtime, como já faz com o catálogo comercial, não há
 * migração de estrutura.
 *
 * As faixas foram recalibradas em 2026-09, quando as ferramentas de conteúdo
 * entraram: com a soma antiga, uma linha completa projetava ~3x o faturamento
 * — número que a operação não entrega. Ver `impactoFerramentas`, que agora
 * COMPÕE em vez de somar.
 */
export const FERRAMENTAS_SEED: FerramentaCrescimento[] = [
  // ---------- TICKET: vender melhor ----------
  { id: 'gl-ticket-1', alavanca: 'ticket', ordem: 1, servicoId: 'estrategia',
    rotulo: 'Engenharia de cardápio e precificação', impactoMin: 6, impactoMax: 14,
    descricao: 'Destaque os itens de maior margem, reorganize o cardápio, remova âncoras fracas e ajuste preços com critério (R$ 99 → R$ 97, destaque visual no prato ideal).' },
  { id: 'gl-ticket-2', alavanca: 'ticket', ordem: 2, servicoId: 'estrategia',
    rotulo: 'Combos inteligentes', impactoMin: 4, impactoMax: 10,
    descricao: 'Ofertas com entrada + bebida ou sobremesa, aumentando o valor percebido sem parecer aumento de preço.' },
  { id: 'gl-ticket-3', alavanca: 'ticket', ordem: 3, servicoId: 'estrategia',
    rotulo: 'Upsell de acompanhamentos', impactoMin: 3, impactoMax: 8,
    descricao: 'Treine a equipe e inclua sugestões automáticas no delivery (ex.: sobremesa por +R$ 9).' },
  // fundida em gl-ticket-1 — fica arquivada para não perder marcação antiga
  { id: 'gl-ticket-4', alavanca: 'ticket', ordem: 4, servicoId: 'estrategia', arquivado: true,
    rotulo: 'Preço psicológico / âncoras visuais', impactoMin: 2, impactoMax: 5,
    descricao: 'Fundida em "Engenharia de cardápio e precificação".' },
  { id: 'gl-ticket-5', alavanca: 'ticket', ordem: 5, servicoId: 'estrategia',
    rotulo: 'Campanhas de valor agregado', impactoMin: 4, impactoMax: 8,
    descricao: 'Ex.: sobremesa grátis ou drink premium — eleva a percepção sem baixar preço.' },
  { id: 'gl-ticket-6', alavanca: 'ticket', ordem: 6, servicoId: 'ifood',
    rotulo: 'Cardápio e fotos otimizados no delivery', impactoMin: 4, impactoMax: 10,
    descricao: 'Reordenação dos itens, foto por prato, adicionais e combos configurados no iFood e no 99 — no delivery, a vitrine é quem sugere.' },
  { id: 'gl-ticket-7', alavanca: 'ticket', ordem: 7, servicoId: 'sm',
    rotulo: 'Conteúdo que puxa o prato de maior margem', impactoMin: 3, impactoMax: 8,
    descricao: 'A linha editorial destaca os pratos e combos de maior margem — o cliente chega decidido pelo item certo.' },
  { id: 'gl-ticket-8', alavanca: 'ticket', ordem: 8, servicoId: 'cp',
    rotulo: 'Fotos profissionais que valorizam o prato', impactoMin: 3, impactoMax: 7,
    descricao: 'Captação profissional eleva a percepção de valor no cardápio, no delivery e nas redes — a mesma foto trabalha por meses.' },

  // ---------- CLIENTES: vender mais ----------
  { id: 'gl-clients-1', alavanca: 'clientes', ordem: 1, servicoId: 'tp',
    rotulo: 'Funil de aquisição no Meta Ads', impactoMin: 10, impactoMax: 20,
    descricao: 'Campanhas com objetivo de reserva ou delivery no Instagram e Facebook, otimizadas para conversão real.' },
  { id: 'gl-clients-2', alavanca: 'clientes', ordem: 2, servicoId: 'tp-google',
    rotulo: 'Captação intencional no Google Ads', impactoMin: 6, impactoMax: 14,
    descricao: 'Busca e display para capturar quem já está procurando onde comer.' },
  { id: 'gl-clients-3', alavanca: 'clientes', ordem: 3, servicoId: 'gmn',
    rotulo: 'Otimização do Google Meu Negócio', impactoMin: 5, impactoMax: 12,
    descricao: 'Fotos novas, postagens semanais e gestão ativa de avaliações — onde o cliente decide no mapa.' },
  { id: 'gl-clients-4', alavanca: 'clientes', ordem: 4, servicoId: 'estrategia',
    rotulo: 'Parcerias e influenciadores locais', impactoMin: 5, impactoMax: 10,
    descricao: 'Perfis regionais em troca de experiência — visibilidade qualificada sem custo de mídia.' },
  { id: 'gl-clients-5', alavanca: 'clientes', ordem: 5, servicoId: 'ifood',
    rotulo: 'Otimização dos marketplaces', impactoMin: 5, impactoMax: 12,
    descricao: 'Fotos, descrições, posicionamento e promoções nos apps de delivery.' },
  { id: 'gl-clients-6', alavanca: 'clientes', ordem: 6, servicoId: 'estrategia',
    rotulo: 'Ocupação inteligente em dias fracos', impactoMin: 5, impactoMax: 12,
    descricao: 'Ações direcionadas para encher os horários e dias de baixa demanda.' },
  { id: 'gl-clients-7', alavanca: 'clientes', ordem: 7, servicoId: 'sm',
    rotulo: 'Conteúdo de descoberta no Instagram', impactoMin: 8, impactoMax: 15,
    descricao: '4 posts por semana e stories diários em vídeo humanizado: alcance local e um perfil que transforma quem descobre em quem visita.' },
  { id: 'gl-clients-8', alavanca: 'clientes', ordem: 8, servicoId: 'cp',
    rotulo: 'Captação de conteúdo no local', impactoMin: 4, impactoMax: 10,
    descricao: 'Fotos e vídeos profissionais do salão, dos pratos e da equipe — a matéria-prima que faz conteúdo e anúncio performarem.' },
  { id: 'gl-clients-9', alavanca: 'clientes', ordem: 9, servicoId: 'crm',
    rotulo: 'Atendimento com agente de IA', impactoMin: 4, impactoMax: 10,
    descricao: 'Responde no WhatsApp e no Instagram em segundos e fecha pedido ou reserva sem depender de alguém livre no salão.' },

  // ---------- RECORRÊNCIA: vender mais vezes ----------
  { id: 'gl-recurrence-1', alavanca: 'recorrencia', ordem: 1, servicoId: 'crm',
    rotulo: 'Fluxo de CRM no WhatsApp', impactoMin: 10, impactoMax: 20,
    descricao: 'Mensagens automáticas a cada 7, 14 e 28 dias, reativação e aniversários — falando 1:1 com quem já comprou.' },
  { id: 'gl-recurrence-2', alavanca: 'recorrencia', ordem: 2, servicoId: 'estrategia',
    rotulo: 'Programa de fidelidade simples', impactoMin: 5, impactoMax: 12,
    descricao: 'Ex.: a cada 5 visitas, um benefício. Fácil de aplicar e de medir.' },
  { id: 'gl-recurrence-3', alavanca: 'recorrencia', ordem: 3, servicoId: 'estrategia',
    rotulo: 'Calendário de motivos para voltar', impactoMin: 3, impactoMax: 8,
    descricao: 'Rotinas semanais: segunda do drink, quarta da sobremesa — motivo para a próxima visita já existir.' },
  { id: 'gl-recurrence-4', alavanca: 'recorrencia', ordem: 4, servicoId: 'tp',
    rotulo: 'Remarketing para clientes recentes', impactoMin: 5, impactoMax: 10,
    descricao: 'Anúncios para quem já visitou o site ou interagiu nos últimos 30 dias.' },
  { id: 'gl-recurrence-5', alavanca: 'recorrencia', ordem: 5, servicoId: 'estrategia',
    rotulo: 'Eventos e experiências exclusivas', impactoMin: 5, impactoMax: 12,
    descricao: 'Menus temáticos, noites especiais e experiências que só quem volta conhece.' },
  { id: 'gl-recurrence-6', alavanca: 'recorrencia', ordem: 6, servicoId: 'crm-impl',
    rotulo: 'Coleta de dados no salão', impactoMin: 4, impactoMax: 10,
    descricao: 'Wi-Fi, QR code e reservas alimentando a base — sem dado não há recorrência dirigida.' },
  { id: 'gl-recurrence-7', alavanca: 'recorrencia', ordem: 7, servicoId: 'sm',
    rotulo: 'Conteúdo de lembrança e comunidade', impactoMin: 4, impactoMax: 10,
    descricao: 'Stories, bastidores e rotinas semanais mantêm o restaurante na cabeça de quem já foi.' },
]

/** As ferramentas ativas de uma alavanca, na ordem — o formato que a tela usa. */
export function ferramentasPorAlavanca(
  alavanca: AlavancaId,
  catalogo: FerramentaCrescimento[] = FERRAMENTAS_SEED,
): FerramentaCrescimento[] {
  return catalogo
    .filter((f) => f.alavanca === alavanca && !f.arquivado)
    .sort((a, b) => a.ordem - b.ordem)
}

/**
 * A ferramenta aparece com esta linha escolhida?
 *
 * Três regras, nesta ordem — e todas as três existem para a tela ser segura
 * ao vivo, com o cliente olhando:
 *  1. MARCADA (ou com nota) nunca some. Trocar a linha no meio da conversa
 *     não pode apagar trabalho da tela.
 *  2. Serviço do quadro (estratégia) sempre aparece: é o que a Sua Agência dirige
 *     em qualquer linha.
 *  3. Ponteiro órfão — serviço que não existe mais no catálogo — MOSTRA em
 *     vez de esconder. Falhar abrindo é melhor que sumir sem explicação.
 */
export function ferramentaVisivel(
  f: FerramentaCrescimento,
  servicosDaLinha: Set<string> | null,
  idsDoCatalogo: Set<string>,
  marcada: boolean,
): boolean {
  if (f.arquivado) return marcada
  if (marcada) return true
  if (!servicosDaLinha) return true
  if (SERVICOS_QUADRO.includes(f.servicoId)) return true
  if (!idsDoCatalogo.has(f.servicoId)) return true
  return servicosDaLinha.has(f.servicoId)
}

export interface MetricasAtuais {
  pedidosMes: number
  clientesUnicosMes: number
}

/** Pedidos/mês = faturamento ÷ ticket; clientes únicos = pedidos ÷ recorrência. */
export function metricasAtuais(e: EntradasProjecao): MetricasAtuais | null {
  if (e.faturamentoAtual == null || e.faturamentoAtual <= 0) return null
  if (e.ticketMedio == null || e.ticketMedio <= 0) return null
  if (e.recorrencia == null || e.recorrencia <= 0) return null
  const pedidosMes = e.faturamentoAtual / e.ticketMedio
  return { pedidosMes, clientesUnicosMes: pedidosMes / e.recorrencia }
}

export interface ResultadoProjecao {
  ticketProjetado: number
  clientesProjetados: number
  recorrenciaProjetada: number
  pedidosProjetados: number
  faturamentoProjetado: number
  /** Projetado − meta. null quando a meta não foi informada. */
  gap: number | null
  metaAtingida: boolean | null
}

/** A conta do Lovable: cada alavanca multiplica seu fator sobre o atual. */
export function resultadoProjecao(
  e: EntradasProjecao,
  alavancas: AlavancasProjecao,
): ResultadoProjecao | null {
  const atuais = metricasAtuais(e)
  if (!atuais) return null
  const ticketProjetado = e.ticketMedio! * (1 + alavancas.ticket / 100)
  const clientesProjetados = atuais.clientesUnicosMes * (1 + alavancas.clientes / 100)
  const recorrenciaProjetada = e.recorrencia! * (1 + alavancas.recorrencia / 100)
  const pedidosProjetados = clientesProjetados * recorrenciaProjetada
  const faturamentoProjetado = ticketProjetado * pedidosProjetados
  const meta = e.faturamentoMeta
  return {
    ticketProjetado, clientesProjetados, recorrenciaProjetada, pedidosProjetados,
    faturamentoProjetado,
    gap: meta != null && meta > 0 ? faturamentoProjetado - meta : null,
    metaAtingida: meta != null && meta > 0 ? faturamentoProjetado >= meta : null,
  }
}

export interface AnaliseIsolada {
  /** Quanto cada alavanca precisaria crescer SOZINHA para bater a meta (%). */
  sozinha: number
  /** Quanto cada uma precisaria crescer se as TRÊS subirem juntas (%). */
  juntas: number
}

/**
 * Análise isolada do Lovable (fator = meta ÷ atual; o mesmo % para as três,
 * porque o modelo é multiplicativo) + a leitura "juntas" (raiz cúbica), que
 * é o argumento de venda: trabalhar as três é muito mais barato.
 */
export function analiseIsolada(e: EntradasProjecao): AnaliseIsolada | null {
  const atuais = metricasAtuais(e)
  const meta = e.faturamentoMeta
  if (!atuais || meta == null || meta <= 0) return null
  const atual = e.faturamentoAtual!
  if (meta <= atual) return { sozinha: 0, juntas: 0 }
  const fator = meta / atual
  return {
    sozinha: (fator - 1) * 100,
    juntas: (Math.cbrt(fator) - 1) * 100,
  }
}

/** "Gerar projeção": distribui o crescimento igualmente nas 3 alavancas (cap 50%). */
export function projecaoInicial(e: EntradasProjecao): AlavancasProjecao | null {
  if (e.faturamentoAtual == null || e.faturamentoAtual <= 0) return null
  if (e.faturamentoMeta == null || e.faturamentoMeta <= 0) return null
  const crescimento = (e.faturamentoMeta - e.faturamentoAtual) / e.faturamentoAtual
  const porAlavanca = Math.min(Math.max((crescimento / 3) * 100, 0), 50)
  return { ticket: porAlavanca, clientes: porAlavanca, recorrencia: porAlavanca }
}

export interface ImpactoFerramentas {
  porAlavanca: Record<AlavancaId, { min: number; max: number; medio: number; marcadas: number; total: number }>
  totalMin: number
  totalMax: number
  totalMedio: number
  totalMarcadas: number
}

/**
 * Compõe ganhos percentuais: 1 − Π(1 − i). Duas ferramentas de 10% dão 19%,
 * não 20% — a segunda age sobre o que a primeira já mudou.
 *
 * Somar era o que o Lovable fazia, e com poucas ferramentas passava. Com o
 * catálogo de conteúdo entrando, a soma levava uma linha completa a projetar
 * ~3x o faturamento: a agência prometendo o que não entrega.
 */
function compor(percentuais: number[]): number {
  const restante = percentuais.reduce((acc, p) => acc * (1 - p / 100), 1)
  return Math.round((1 - restante) * 1000) / 10
}

/**
 * O impacto das ferramentas MARCADAS, por alavanca e no geral.
 *
 * `total` conta as VISÍVEIS na linha escolhida — senão "2 de 9" com uma linha
 * enxuta escolhida vira mentira na tela. Marcada fora da linha continua
 * contando no impacto: ela está lá, o vendedor a escolheu de propósito.
 */
export function impactoFerramentas(
  estado?: Record<string, EstadoFerramenta>,
  catalogo: FerramentaCrescimento[] = FERRAMENTAS_SEED,
  visiveis?: Set<string> | null,
): ImpactoFerramentas {
  const porAlavanca = {} as ImpactoFerramentas['porAlavanca']
  let totalMarcadas = 0
  const todosMin: number[] = []
  const todosMax: number[] = []
  for (const info of ALAVANCAS_INFO) {
    const daAlavanca = ferramentasPorAlavanca(info.id, catalogo)
    const marcadas = daAlavanca.filter((f) => estado?.[f.id]?.marcada)
    const min = compor(marcadas.map((f) => f.impactoMin))
    const max = compor(marcadas.map((f) => f.impactoMax))
    porAlavanca[info.id] = {
      min, max, medio: Math.round((min + max) / 2),
      marcadas: marcadas.length,
      total: visiveis ? daAlavanca.filter((f) => visiveis.has(f.id)).length : daAlavanca.length,
    }
    todosMin.push(...marcadas.map((f) => f.impactoMin))
    todosMax.push(...marcadas.map((f) => f.impactoMax))
    totalMarcadas += marcadas.length
  }
  const totalMin = compor(todosMin)
  const totalMax = compor(todosMax)
  return {
    porAlavanca, totalMin, totalMax,
    totalMedio: Math.round((totalMin + totalMax) / 2),
    totalMarcadas,
  }
}

/** Os sliders sugeridos pelas ferramentas marcadas (ponto médio, cap 100%). */
export function alavancasDasFerramentas(
  estado?: Record<string, EstadoFerramenta>,
  catalogo: FerramentaCrescimento[] = FERRAMENTAS_SEED,
): AlavancasProjecao {
  const impacto = impactoFerramentas(estado, catalogo)
  return {
    ticket: Math.min(impacto.porAlavanca.ticket.medio, 100),
    clientes: Math.min(impacto.porAlavanca.clientes.medio, 100),
    recorrencia: Math.min(impacto.porAlavanca.recorrencia.medio, 100),
  }
}

// ---------------------------------------------------------------------------
// A saída da IA
// ---------------------------------------------------------------------------

export const DiagnosticoIASchema = z.object({
  /** Nível do Método Umami (1 até o topo da jornada vigente). */
  nivel: z.number().int().min(1).max(NIVEIS_DIAGNOSTICO.length),
  /** Leitura executiva do cenário — como um estrategista resumiria a mesa. */
  leitura: z.string(),
  /** As dores em formato SPIN: problema → implicação → urgência. */
  dores: z.array(z.object({
    dor: z.string(),
    implicacao: z.string(),
    urgencia: z.enum(['alta', 'media', 'baixa']),
  })),
  oportunidades: z.array(z.string()).default([]),
  /** O direcionamento falado — o valor gerado ainda na reunião. */
  direcionamento: z.string(),
  recomendacao: z.object({
    linhaId: z.string(),
    motivo: z.string(),
    /** Ajustes de escopo sugeridos (alavancas a ligar/desligar, verba…). */
    escopo: z.array(z.string()).default([]),
    alternativaLinhaId: z.string().optional(),
    alternativaMotivo: z.string().optional(),
  }),
  guiaVendedor: z.object({
    conducao: z.array(z.string()).default([]),
    cuidados: z.array(z.string()).default([]),
    objecoes: z.array(z.object({ objecao: z.string(), resposta: z.string() })).default([]),
    negociacao: z.array(z.string()).default([]),
  }),
  proximosPassos: z.array(z.string()).default([]),
})
export type DiagnosticoIA = z.infer<typeof DiagnosticoIASchema>

/** O que fica gravado no doc: a saída + carimbo de geração. */
export type DiagnosticoIAGravado = DiagnosticoIA & {
  geradoEm: string
  modelo: string
}

export const URGENCIA_ROTULO: Record<'alta' | 'media' | 'baixa', string> = {
  alta: 'Urgência alta', media: 'Urgência média', baixa: 'Urgência baixa',
}

// ---------------------------------------------------------------------------
// Serialização para o prompt (roda no navegador, que tem os dados; a edge
// function commercial-diagnosis-ai só valida, junta o cérebro e chama a IA)
// ---------------------------------------------------------------------------

export interface EntradaDiagnosticoIA {
  restaurante: string
  decisor?: string
  cenarioTexto: string
  projecaoTexto?: string
  catalogoTexto: string
  /** Ids de linha válidos — a recomendação é validada contra eles. */
  linhasIds: string[]
  anotacoes?: string
  /** A transcrição crua da reunião (legado do Hub; esta tela não envia). */
  transcricao?: string
  /** O resumo SPIN da reunião vinculada (módulo Reuniões comerciais). */
  resumoReuniao?: string
}

export const EntradaDiagnosticoIASchema = z.object({
  restaurante: z.string().min(1),
  decisor: z.string().optional(),
  cenarioTexto: z.string().min(20, 'Preencha o cenário da reunião antes de gerar o diagnóstico.'),
  projecaoTexto: z.string().optional(),
  catalogoTexto: z.string().min(1),
  linhasIds: z.array(z.string()).min(1),
  anotacoes: z.string().optional(),
  /** A transcrição da reunião (Meet), quando importada. */
  transcricao: z.string().optional(),
  resumoReuniao: z.string().optional(),
})

/**
 * Identificação + números da projeção + as anotações livres da reunião
 * (`notasTexto` já serializado, com os destaques como [DOR CENTRAL]).
 */
export function cenarioParaPrompt(d: Diagnostico, notasTexto?: string): string {
  const l: string[] = []
  const add = (rotulo: string, valor?: string | number | null) => {
    if (valor === undefined || valor === null || valor === '') return
    const texto = String(valor)
    if (texto.trim()) l.push(`- ${rotulo}: ${texto}`)
  }
  const moeda = (v?: number | null) => (v == null ? undefined : brl(v))
  add('Restaurante', d.restaurante)
  add('Decisor', d.decisor)
  add('Cidade', d.cidade)
  add('Instagram', d.instagram)
  add('Como chegou', d.origem)
  const e = d.projecao?.entradas
  if (e) {
    add('Faturamento atual (mês)', moeda(e.faturamentoAtual))
    add('Faturamento objetivo (mês)', moeda(e.faturamentoMeta))
    add('Ticket médio', moeda(e.ticketMedio))
    add('Recorrência média/mês', e.recorrencia ?? undefined)
    const atuais = metricasAtuais(e)
    if (atuais) {
      add('Pedidos/mês (calculado)', Math.round(atuais.pedidosMes))
      add('Clientes únicos/mês (calculado)', Math.round(atuais.clientesUnicosMes))
    }
  }
  const notas = (notasTexto || '').trim()
  if (notas) {
    l.push('', 'ANOTAÇÕES DA REUNIÃO (texto livre do vendedor; trechos entre [DOR CENTRAL]…[/DOR] são os destaques em vermelho — as dores centrais):', notas)
  }
  return l.join('\n')
}

/** A projeção como o vendedor deixou: entradas, alavancas, resultado e ferramentas marcadas. */
export function projecaoParaPrompt(proj?: ProjecaoDiagnostico | null): string {
  if (!proj) return ''
  const resultado = resultadoProjecao(proj.entradas, proj.alavancas)
  if (!resultado) return ''
  const moeda = (v: number) => brl(Math.round(v))
  const num = numeroBr
  const l: string[] = ['Projeção feita na reunião (modelo ticket × clientes × recorrência):']
  l.push(`- Alavancas ajustadas: ticket +${num(proj.alavancas.ticket)}% · novos clientes +${num(proj.alavancas.clientes)}% · recorrência +${num(proj.alavancas.recorrencia)}%`)
  l.push(`- Resultado projetado: ${moeda(resultado.faturamentoProjetado)}/mês (ticket ${moeda(resultado.ticketProjetado)}, ${num(resultado.clientesProjetados)} clientes, recorrência ${num(resultado.recorrenciaProjetada)}x)`)
  if (resultado.gap != null) {
    l.push(resultado.metaAtingida
      ? `- Meta ATINGIDA com folga de ${moeda(Math.abs(resultado.gap))}`
      : `- Ainda faltam ${moeda(Math.abs(resultado.gap))} para a meta`)
  }
  const isolada = analiseIsolada(proj.entradas)
  if (isolada && isolada.sozinha > 0) {
    l.push(`- Análise isolada: cada alavanca sozinha precisaria de +${num(isolada.sozinha)}%; as três juntas, só +${num(isolada.juntas)}% cada`)
  }
  const marcadas: string[] = []
  for (const info of ALAVANCAS_INFO) {
    for (const f of ferramentasPorAlavanca(info.id)) {
      const est = proj.ferramentas?.[f.id]
      if (!est?.marcada) continue
      marcadas.push(`  · [${info.rotulo}] ${f.rotulo} (+${f.impactoMin}% a +${f.impactoMax}%)${est.nota?.trim() ? ` — nota do vendedor: ${est.nota.trim()}` : ''}`)
    }
  }
  if (marcadas.length) {
    l.push('- Ferramentas marcadas para aplicar (cite-as no direcionamento e na recomendação):', ...marcadas)
  }
  return l.join('\n')
}

/**
 * Serializa o catálogo VIGENTE (seed + edições salvas) para a IA
 * recomendar sobre o que existe de verdade — inclusive bandas internas, que
 * o guia do vendedor usa e o cliente nunca vê.
 */
export function catalogoParaPrompt(
  linhas: { id: string; nome: string; nivelAlvo?: string; promessa?: string; base: number; alvo?: number | null; piso?: number | null; projeto?: boolean; duracaoTexto?: string; meses?: number[]; verbaMinima?: number; itens?: { rotulo: string; tipo: string }[]; observacoes?: string }[],
  servicos: { nome: string; categoria?: string; entregaveis?: string; valorIdeal?: number | null }[],
): string {
  const moeda = (v?: number | null) => (v == null ? 'a definir' : brl(v))
  const l: string[] = ['LINHAS DE SERVIÇO (recomende por `linhaId`):']
  for (const li of linhas) {
    const comp = (li.itens || []).map((i) => `${i.rotulo}${i.tipo === 'opcional' ? ' (opcional)' : ''}`).join(', ')
    l.push(
      `- linhaId "${li.id}" · ${li.nome} · alvo: ${li.nivelAlvo || '—'}\n` +
      `  Promessa: ${li.promessa || '—'}\n` +
      `  Tabela: ${moeda(li.base)}${li.projeto ? ` (projeto ${li.duracaoTexto || 'fechado'})` : '/mês'} · banda interna: alvo ${moeda(li.alvo)} / piso ${moeda(li.piso)}` +
      `${li.verbaMinima ? ` · verba de mídia mínima ${moeda(li.verbaMinima)}/mês` : ''}` +
      `${li.meses?.length && !li.projeto ? ` · contratos de ${li.meses.join('/')} meses` : ''}\n` +
      `  Composição: ${comp || '—'}${li.observacoes ? `\n  Observações internas: ${li.observacoes}` : ''}`,
    )
  }
  l.push('\nCATÁLOGO DE SERVIÇOS (o que cada peça entrega):')
  for (const s of servicos) {
    l.push(`- ${s.nome} (${moeda(s.valorIdeal)} isolado): ${s.entregaveis || '—'}`)
  }
  return l.join('\n')
}

// ---------------------------------------------------------------------------
// Utilidades da ficha
// ---------------------------------------------------------------------------

/** Nunca gravar `undefined` (JSON limpo). */
export function semIndefinidos<T extends Record<string, any>>(obj: T): T {
  return JSON.parse(JSON.stringify(obj))
}

/** Campos de `depois` que mudaram em relação a `antes` (diff raso). */
export function camposAlterados(
  antes: Record<string, any> | null,
  depois: Record<string, any>,
): Record<string, any> {
  const mudou: Record<string, any> = {}
  for (const chave of Object.keys(depois)) {
    // curto-circuito por referência: o spread da edição preserva a referência
    // dos campos não tocados, então o `ia` gigante nunca é serializado à toa
    if (depois[chave] === antes?.[chave]) continue
    if (JSON.stringify(depois[chave]) !== JSON.stringify(antes?.[chave])) mudou[chave] = depois[chave]
  }
  return mudou
}

export function novoIdDificuldade(): string {
  return `dif-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`
}

/** "há 5 min", "há 2 h", "há 3 dias" ou a data. */
export function tempoAtras(date: Date | null | undefined): string {
  if (!date || isNaN(date.getTime())) return ""
  const min = Math.floor((Date.now() - date.getTime()) / 60000)
  if (min < 1) return "agora"
  if (min < 60) return `há ${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `há ${h} h`
  const d = Math.floor(h / 24)
  if (d < 7) return `há ${d} dia${d > 1 ? 's' : ''}`
  return date.toLocaleDateString('pt-BR')
}
