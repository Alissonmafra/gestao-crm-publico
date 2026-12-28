/**
 * As fontes CRUAS dos leads — sem classificação, sem balde, sem interpretação.
 *
 * No Agência Hub as dimensões vinham do GHL (fonte da oportunidade, sessão,
 * tags…). Aqui os leads vêm do Funil Agência da Central de Ads, que já liga
 * cada lead à campanha, ao conjunto e ao anúncio, além das UTMs. O filtro
 * escolhido vale para a tela inteira: KPIs, funil e tendência passam a falar
 * só daquela fonte.
 *
 * Regra de coorte (a mesma da Central): tudo de um lead — MQL, reunião
 * agendada, realizada, venda e valor — conta na semana em que o LEAD ENTROU.
 */

import type { RawMetrics, WeekField } from './types'
import { chaveDaSemana } from './dados'

/** Linha da acao 'leads' da edge function commercial-funnel (já sem os excluídos). */
export interface LeadFunil {
  id: number | string
  created_at: string | null
  source: string | null
  is_mql: boolean | null
  campaign_name: string | null
  adset_name: string | null
  ad_name: string | null
  agendada: boolean
  realizada: boolean
  venda: boolean
  venda_valor: number | null
  venda_at: string | null
  utm_source: string | null
  utm_medium: string | null
  utm_campaign: string | null
  utm_content: string | null
  utm_term: string | null
}

export interface FatoLead extends LeadFunil {
  /** "2026-06-S1" — semana de entrada do lead (fuso de São Paulo). */
  semanaEntrada: string | null
}

export function paraFatos(leads: LeadFunil[] | null | undefined): FatoLead[] {
  return (leads || []).map((l) => ({ ...l, semanaEntrada: chaveDaSemana(l.created_at) }))
}

/** Os campos que viram opção de filtro, na ordem de utilidade. */
export const CAMPOS_FONTE = [
  { campo: 'campaign_name' as const, rotulo: 'Campanha' },
  { campo: 'adset_name' as const, rotulo: 'Conjunto' },
  { campo: 'ad_name' as const, rotulo: 'Anúncio' },
  { campo: 'source' as const, rotulo: 'Entrada (formulário/site)' },
  { campo: 'utm_source' as const, rotulo: 'utm_source' },
  { campo: 'utm_campaign' as const, rotulo: 'utm_campaign' },
  { campo: 'utm_medium' as const, rotulo: 'utm_medium' },
  { campo: 'utm_content' as const, rotulo: 'utm_content' },
]

export type CampoFonte = (typeof CAMPOS_FONTE)[number]['campo']

/** Um filtro é um par campo+valor. Ausente = sem filtro, mostra tudo. */
export interface FiltroFonte {
  campo: CampoFonte
  valor: string
}

export interface ValorDeFonte {
  campo: CampoFonte
  valor: string
  leads: number
}

const ROTULO_ENTRADA: Record<string, string> = { form: 'Formulário nativo', site: 'Site' }

function valorDoCampo(f: LeadFunil, campo: CampoFonte): string | null {
  const t = String(f[campo] ?? '').trim()
  if (!t) return null
  return campo === 'source' ? (ROTULO_ENTRADA[t] || t) : t
}

const noPeriodo = (f: FatoLead, semanas: Set<string>) => !!f.semanaEntrada && semanas.has(f.semanaEntrada)

/**
 * Todos os valores que existem na base, por campo, com a contagem.
 * A lista sai dos dados: campanha nova aparece aqui sozinha.
 */
export function fontesDisponiveis(
  fatos: FatoLead[],
  semanasDoPeriodo?: Set<string>,
): Record<CampoFonte, ValorDeFonte[]> {
  const acc = new Map<CampoFonte, Map<string, number>>()
  for (const { campo } of CAMPOS_FONTE) acc.set(campo, new Map())

  for (const f of fatos) {
    if (semanasDoPeriodo && !noPeriodo(f, semanasDoPeriodo)) continue
    for (const { campo } of CAMPOS_FONTE) {
      const v = valorDoCampo(f, campo)
      if (!v) continue
      const mapa = acc.get(campo)!
      mapa.set(v, (mapa.get(v) || 0) + 1)
    }
  }

  const saida = {} as Record<CampoFonte, ValorDeFonte[]>
  for (const { campo } of CAMPOS_FONTE) {
    saida[campo] = [...acc.get(campo)!.entries()]
      .map(([valor, leads]) => ({ campo, valor, leads }))
      .sort((a, b) => b.leads - a.leads)
  }
  return saida
}

/** O lead casa com o filtro? Sem filtro, todos casam. */
export function leadCasa(fato: LeadFunil, filtro: FiltroFonte | null): boolean {
  if (!filtro) return true
  return valorDoCampo(fato, filtro.campo) === filtro.valor
}

/**
 * Os campos do funil que existem no nível do LEAD — os únicos que um filtro
 * de fonte consegue recortar. Investimento, impressões e cliques são de mídia
 * e ficam de fora quando há filtro (seria dizer que a verba inteira foi só
 * daquela fonte).
 */
export const CAMPOS_DO_CRM: WeekField[] = ['leads', 'mql', 'reuAg', 'reuReal', 'vendas', 'mrr']

/** Recalcula os campos de lead contando só os que casam com o filtro (coorte de entrada). */
export function brutoFiltrado(
  fatos: FatoLead[],
  semanasDoPeriodo: Set<string>,
  filtro: FiltroFonte | null,
): RawMetrics {
  const bruto: RawMetrics = { leads: 0, mql: 0, reuAg: 0, reuReal: 0, vendas: 0, mrr: 0 }
  for (const f of fatos) {
    if (!noPeriodo(f, semanasDoPeriodo) || !leadCasa(f, filtro)) continue
    bruto.leads! += 1
    if (f.is_mql === true) bruto.mql! += 1
    if (f.agendada) bruto.reuAg! += 1
    if (f.realizada) bruto.reuReal! += 1
    if (f.venda) {
      bruto.vendas! += 1
      bruto.mrr! += Number(f.venda_valor ?? 0) || 0
    }
  }
  return bruto
}

/** O ranking de uma dimensão: quais valores trazem mais reunião e venda. */
export interface LinhaFonte {
  valor: string
  leads: number
  mql: number
  reuAg: number
  reuReal: number
  vendas: number
  mrr: number
}

export function ranking(
  fatos: FatoLead[],
  semanasDoPeriodo: Set<string>,
  campo: CampoFonte,
): LinhaFonte[] {
  const acc = new Map<string, LinhaFonte>()
  for (const f of fatos) {
    if (!noPeriodo(f, semanasDoPeriodo)) continue
    const v = valorDoCampo(f, campo)
    if (!v) continue
    let l = acc.get(v)
    if (!l) { l = { valor: v, leads: 0, mql: 0, reuAg: 0, reuReal: 0, vendas: 0, mrr: 0 }; acc.set(v, l) }
    l.leads++
    if (f.is_mql === true) l.mql++
    if (f.agendada) l.reuAg++
    if (f.realizada) l.reuReal++
    if (f.venda) { l.vendas++; l.mrr += Number(f.venda_valor ?? 0) || 0 }
  }
  return [...acc.values()].sort((a, b) => b.leads - a.leads || b.reuAg - a.reuAg)
}

/** Quantos leads do período não têm nada no campo escolhido. */
export function semSinal(
  fatos: FatoLead[],
  semanasDoPeriodo: Set<string>,
  campo: CampoFonte,
): number {
  return fatos.filter((f) => noPeriodo(f, semanasDoPeriodo) && !valorDoCampo(f, campo)).length
}
