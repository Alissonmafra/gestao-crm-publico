/**
 * A ponte entre as fontes de dados e o motor de cálculo (view.ts).
 *
 * No Agência Hub um job gravava o "automático" no Firestore. Aqui o automático
 * vem ao vivo do Funil Agência da Central de Ads, pela edge function
 * commercial-funnel (acao 'semanas'), e os lançamentos manuais ficam em
 * commercial_docs (colecao 'funil-manual', id = chave da semana). A
 * precedência (manual vence, campo a campo) acontece na LEITURA, como no Hub.
 *
 * O formato de saída é o `WeekRecord[]` que `view.ts` já sabe consumir.
 */

import type { RawMetrics, WeekIndex, WeekRecord } from './types'
import { WEEK_FIELDS } from './types'

/** Resposta da acao 'semanas' da edge function commercial-funnel. */
export interface FunilAno {
  ano: number
  /** chave "2026-06-S1" → campos brutos daquela semana. */
  semanas?: Record<string, RawMetrics>
  fontes?: Record<string, { ok: boolean; em?: string; erro?: string }>
  atualizadoEm?: string
}

/** commercial_docs 'funil-manual' — o que foi lançado à mão. */
export interface LancamentoManual {
  id: string
  ano: number
  mes: number
  semana: WeekIndex
  valores: RawMetrics
  atualizadoPor?: string
  atualizadoEm?: unknown
}

/** "2026-06-S1" → { ano, mes, semana }. Devolve null se a chave for inválida. */
export function partesDaChave(chave: string): { ano: number; mes: number; semana: WeekIndex } | null {
  const m = /^(\d{4})-(\d{2})-S([1-5])$/.exec(chave)
  if (!m) return null
  return { ano: Number(m[1]), mes: Number(m[2]), semana: Number(m[3]) as WeekIndex }
}

/** Só os campos conhecidos, e só números finitos — o resto é descartado. */
export function limparBruto(bruto: RawMetrics | undefined | null): RawMetrics {
  const saida: RawMetrics = {}
  if (!bruto) return saida
  for (const campo of WEEK_FIELDS) {
    const v = bruto[campo]
    if (typeof v === 'number' && Number.isFinite(v)) saida[campo] = v
  }
  return saida
}

/**
 * Junta as duas fontes no formato do motor.
 *
 * Toda semana que existe em qualquer uma das duas entra — inclusive as que só
 * têm lançamento manual (histórico anterior ao Funil Agência, por exemplo).
 */
export function semanasDoAno(
  auto: FunilAno | null | undefined,
  manuais: LancamentoManual[] | null | undefined,
): WeekRecord[] {
  const porChave = new Map<string, WeekRecord>()

  const garantir = (chave: string): WeekRecord | null => {
    const p = partesDaChave(chave)
    if (!p) return null
    let r = porChave.get(chave)
    if (!r) {
      r = { year: p.ano, month: p.mes, week: p.semana, auto: {}, manual: {} }
      porChave.set(chave, r)
    }
    return r
  }

  for (const [chave, valores] of Object.entries(auto?.semanas || {})) {
    const r = garantir(chave)
    if (r) r.auto = limparBruto(valores)
  }
  for (const l of manuais || []) {
    const r = garantir(l.id)
    if (r) r.manual = limparBruto(l.valores)
  }

  return [...porChave.values()].sort((a, b) => (
    a.year - b.year || a.month - b.month || a.week - b.week
  ))
}

/** Quando cada fonte foi lida pela última vez, para o rodapé da tela. */
export function resumoDasFontes(auto: FunilAno | null | undefined): {
  nome: string; ok: boolean; em?: string; erro?: string
}[] {
  const f = auto?.fontes || {}
  const rotulo: Record<string, string> = {
    midia: 'Mídia (Meta Ads)',
    leads: 'Leads e etapas do CRM',
  }
  return Object.entries(f).map(([id, v]) => ({
    nome: rotulo[id] || id, ok: !!v.ok, em: v.em, erro: v.erro,
  }))
}

/** Semana do mês pelo dia: S1=1–7 · S2=8–14 · S3=15–21 · S4=22–28 · S5=29–fim. */
export function semanaDoDia(dia: number): WeekIndex {
  if (dia <= 7) return 1
  if (dia <= 14) return 2
  if (dia <= 21) return 3
  if (dia <= 28) return 4
  return 5
}

/**
 * Chave da semana de um instante, no fuso de São Paulo (UTC-3, sem horário
 * de verão desde 2019) — o mesmo corte de data que o Funil Agência usa.
 */
export function chaveDaSemana(iso: string | null | undefined): string | null {
  if (!iso) return null
  const t = Date.parse(iso)
  if (Number.isNaN(t)) return null
  const d = new Date(t - 3 * 3_600_000)
  const mes = d.getUTCMonth() + 1
  return `${d.getUTCFullYear()}-${String(mes).padStart(2, '0')}-S${semanaDoDia(d.getUTCDate())}`
}
