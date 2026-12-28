/**
 * Reuniões comerciais — o resumo SPIN de cada reunião de venda, gerado no
 * servidor (edge function commercial-meetings) a partir da transcrição do
 * Meet. Veio do Agência Hub. As reuniões moram na tabela commercial_meetings
 * (só o servidor cria; a tela só marca "não é comercial" e corrige o tipo) e
 * a transcrição inteira em commercial_meeting_transcripts. O diagnóstico
 * guarda o snapshot `reunioesComerciais`, que a IA lê via `spinDasReunioes`.
 */

export interface ResumoSpin {
  tipo?: 'diagnostico' | 'proposta' | 'retorno' | 'outra'
  lead?: { nome?: string; restaurante?: string; cidade?: string }
  resumo?: string
  spin?: { situacao?: string[]; problema?: string[]; implicacao?: string[]; necessidade?: string[] }
  numeros?: { rotulo: string; valor: string }[]
  objecoes?: string[]
  proximosPassos?: string[]
  temperatura?: 'quente' | 'morna' | 'fria' | null
  temperaturaMotivo?: string
}

export type StatusReuniaoComercial =
  | 'processada' | 'sem-transcricao' | 'em-andamento' | 'transcricao-em-preparo' | 'erro'
  /** O servidor está resumindo agora (não existia no Hub: lá o pedido tinha status próprio). */
  | 'processando'

/** Uma tarefa que surgiu na reunião — a equipe revisa e aprova antes dela virar tarefa de verdade. */
export interface TarefaSugerida {
  id: string
  titulo: string
  descricao?: string | null
  status: 'pendente' | 'aprovada' | 'rejeitada'
  accountId?: string | null
  responsavelId?: string | null
  /** Preenchido quando aprovada: o id da tarefa real criada em agency_tasks. */
  taskId?: string | null
}

export type SubTipoReuniaoCliente = 'onboarding' | 'kickoff' | 'resultados' | 'alinhamento' | 'alinhamento_equipe' | 'outra_rotina'

export const ROTULO_SUBTIPO_CLIENTE: Record<SubTipoReuniaoCliente, string> = {
  onboarding: 'Onboarding', kickoff: 'Kick off', resultados: 'Apresentação de resultados',
  alinhamento: 'Alinhamento', alinhamento_equipe: 'Alinhamento da equipe', outra_rotina: 'Outra',
}

/** Reunião interna (sem cliente) — mesmo "não ser reunião de cliente", ainda aparece em Reuniões. */
export const SUBTIPO_INTERNO: SubTipoReuniaoCliente = 'alinhamento_equipe'

export interface ReuniaoComercial extends ResumoSpin {
  id: string
  titulo: string
  /** ISO */
  inicio: string
  fim?: string | null
  conta?: string
  registros?: string[]
  origem?: 'auto' | 'manual' | 'colada'
  /** A equipe corrigiu o tipo que a IA deu. */
  tipoManual?: boolean
  /** A equipe renomeou o título (o do Meet/Calendar era genérico). */
  tituloManual?: boolean
  status: StatusReuniaoComercial
  ignorada?: boolean
  /** Alguém já mexeu em "ignorada" à mão — a próxima rodada não pisa em cima. */
  ignoradaManual?: boolean
  erro?: string
  participantes?: string[]
  falas?: number
  partes?: number
  processadaEm?: unknown
  // --- reunião de rotina com cliente (tipo 'outra' confirmado pela IA) ---
  /** A IA leu a transcrição e concluiu que é mesmo uma reunião de cliente (não só interna). */
  ehReuniaoDeCliente?: boolean
  subTipoCliente?: SubTipoReuniaoCliente | null
  subTipoClienteManual?: boolean
  clienteNome?: string
  combinados?: string[]
  pendencias?: string[]
  tarefasSugeridas?: TarefaSugerida[]
  [key: string]: any
}

export const SPIN_ROTULOS: { id: keyof NonNullable<ResumoSpin['spin']>; rotulo: string; ajuda: string }[] = [
  { id: 'situacao', rotulo: 'Situação', ajuda: 'Como o restaurante é hoje' },
  { id: 'problema', rotulo: 'Problema', ajuda: 'O que trava' },
  { id: 'implicacao', rotulo: 'Implicação', ajuda: 'O que isso custa' },
  { id: 'necessidade', rotulo: 'Necessidade', ajuda: 'O que ele quer' },
]

/**
 * De quem é essa agenda? `conta` é o e-mail do Workspace lido pelo servidor
 * (ex.: "colaboradora@example.com") — nem sempre é o e-mail de login da
 * pessoa, então o jeito de identificar é bater o nome normalizado contra o
 * começo do e-mail (ex.: "Ana Exemplo" -> "ana.exemplo"). Sem bater com
 * ninguém (ex. "contato@...", uma agenda compartilhada), devolve null.
 */
export function quemEhAConta(conta: string | undefined | null, nomes: string[]): string | null {
  const local = (conta || '').split('@')[0]?.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
  if (!local) return null
  for (const nome of nomes) {
    const n = nome.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
    if (n && (local === n || local.includes(n) || n.includes(local))) return nome
  }
  return null
}

export const ROTULO_STATUS: Record<StatusReuniaoComercial, string> = {
  'processada': 'Resumida',
  'sem-transcricao': 'Sem transcrição',
  'em-andamento': 'Acontecendo agora',
  'transcricao-em-preparo': 'Google gerando a transcrição',
  'erro': 'Erro ao resumir',
  'processando': 'Resumindo…',
}

export const ROTULO_TIPO: Record<NonNullable<ResumoSpin['tipo']>, string> = {
  diagnostico: 'Diagnóstico', proposta: 'Proposta', retorno: 'Retorno', outra: 'Reunião',
}

/** O que vai para o diagnóstico: o resumo, não a reunião inteira. */
export type ReuniaoNoDiagnostico = ResumoSpin & { id: string; titulo: string; inicio: string }

export function snapshotParaDiagnostico(r: ReuniaoComercial): ReuniaoNoDiagnostico {
  return {
    id: r.id, titulo: r.titulo, inicio: r.inicio,
    tipo: r.tipo, lead: r.lead || {}, resumo: r.resumo || '',
    spin: r.spin || {}, numeros: r.numeros || [], objecoes: r.objecoes || [],
    proximosPassos: r.proximosPassos || [],
    temperatura: r.temperatura ?? null, temperaturaMotivo: r.temperaturaMotivo || '',
  }
}

/** O resumo em texto — é assim que entra no prompt do diagnóstico com IA. */
export function spinParaTexto(r: ResumoSpin & { titulo?: string; inicio?: string }): string {
  const linhas: string[] = []
  if (r.titulo) linhas.push(`Reunião: ${r.titulo}${r.inicio ? ` (${new Date(r.inicio).toLocaleDateString('pt-BR')})` : ''}`)
  if (r.resumo) linhas.push(`Resumo: ${r.resumo}`)
  for (const s of SPIN_ROTULOS) {
    const itens = r.spin?.[s.id] || []
    if (itens.length) linhas.push(`${s.rotulo}:\n${itens.map((i) => `- ${i}`).join('\n')}`)
  }
  if (r.numeros?.length) linhas.push(`Números citados:\n${r.numeros.map((n) => `- ${n.rotulo}: ${n.valor}`).join('\n')}`)
  if (r.objecoes?.length) linhas.push(`Objeções:\n${r.objecoes.map((o) => `- ${o}`).join('\n')}`)
  if (r.proximosPassos?.length) linhas.push(`Próximos passos combinados:\n${r.proximosPassos.map((p) => `- ${p}`).join('\n')}`)
  if (r.temperatura) linhas.push(`Temperatura: ${r.temperatura}${r.temperaturaMotivo ? ` — ${r.temperaturaMotivo}` : ''}`)
  return linhas.join('\n\n')
}

const palavras = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  .split(/[^a-z0-9]+/).filter((p) => p.length >= 4 && !['agencia', 'ads', 'tasty', 'media', 'food', 'proposta', 'retorno', 'projecao'].includes(p))

/** A reunião parece ser deste lead? (título ou restaurante/lead extraídos) */
export function provavelDoLead(r: Pick<ReuniaoComercial, 'titulo' | 'lead'>, restaurante?: string, decisor?: string): boolean {
  const alvo = palavras(`${restaurante || ''} ${decisor || ''}`)
  if (!alvo.length) return false
  const fonte = palavras(`${r.titulo} ${r.lead?.restaurante || ''} ${r.lead?.nome || ''}`)
  return fonte.some((p) => alvo.includes(p))
}

// ---------------------------------------------------------------------------
// Várias reuniões por diagnóstico (Entrada v2, F2.1): R1, R2 e retornos
// ---------------------------------------------------------------------------

/** O papel da reunião no funil: diagnóstico (R1), proposta (R2) ou retorno/negociação. */
export type PapelReuniao = 'R1' | 'R2' | 'retorno'

export const ROTULO_PAPEL: Record<PapelReuniao, string> = {
  R1: 'R1 · diagnóstico',
  R2: 'R2 · proposta',
  retorno: 'Retorno ou negociação',
}

export const ORDEM_PAPEL: PapelReuniao[] = ['R1', 'R2', 'retorno']

export function papelPeloTipo(tipo: ResumoSpin['tipo']): PapelReuniao {
  return tipo === 'diagnostico' ? 'R1' : tipo === 'proposta' ? 'R2' : 'retorno'
}

export type ReuniaoVinculada = ReuniaoNoDiagnostico & { papel: PapelReuniao }

/**
 * As reuniões ligadas a um diagnóstico. Diagnóstico antigo tem só o campo
 * `reuniaoComercial` (uma reunião): ele vale como lista de uma.
 */
export function reunioesDoDiagnostico(d: { reunioesComerciais?: ReuniaoVinculada[]; reuniaoComercial?: ReuniaoNoDiagnostico }): ReuniaoVinculada[] {
  if (Array.isArray(d.reunioesComerciais)) return ordenarVinculadas(d.reunioesComerciais)
  return d.reuniaoComercial ? [{ ...d.reuniaoComercial, papel: papelPeloTipo(d.reuniaoComercial.tipo) }] : []
}

export function ordenarVinculadas(lista: ReuniaoVinculada[]): ReuniaoVinculada[] {
  return [...lista].sort((a, b) => ORDEM_PAPEL.indexOf(a.papel) - ORDEM_PAPEL.indexOf(b.papel) || String(a.inicio).localeCompare(String(b.inicio)))
}

/**
 * O que gravar no diagnóstico ao vincular, trocar o papel ou desvincular. O
 * campo antigo `reuniaoComercial` continua sendo gravado (com a R1, ou a
 * primeira) para quem ainda lê só ele.
 */
export function camposDosVinculos(lista: ReuniaoVinculada[]): { reunioesComerciais: ReuniaoVinculada[]; reuniaoComercial: ReuniaoNoDiagnostico | null } {
  const ordenada = ordenarVinculadas(lista)
  const principal = ordenada.find((r) => r.papel === 'R1') || ordenada[0]
  if (!principal) return { reunioesComerciais: [], reuniaoComercial: null }
  const { papel: _p, ...semPapel } = principal
  return { reunioesComerciais: ordenada, reuniaoComercial: semPapel }
}

export function vincular(lista: ReuniaoVinculada[], r: ReuniaoComercial, papel?: PapelReuniao): ReuniaoVinculada[] {
  const nova = { ...snapshotParaDiagnostico(r), papel: papel || papelPeloTipo(r.tipo) }
  return ordenarVinculadas([...lista.filter((x) => x.id !== r.id), nova])
}

/** As reuniões em texto para o diagnóstico com IA: R1 primeiro, cada uma com o papel. */
export function spinDasReunioes(lista: ReuniaoVinculada[]): string {
  return ordenarVinculadas(lista).map((r) => `## ${ROTULO_PAPEL[r.papel]}\n${spinParaTexto(r)}`).join('\n\n')
}
