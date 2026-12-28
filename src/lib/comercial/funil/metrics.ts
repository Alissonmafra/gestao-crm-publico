// Fórmulas do funil (vieram do Agência Hub, validadas lá contra a planilha do funil).
// Regra global: divisor zero ou dado ausente ⇒ null (exibir "—"), nunca Infinity/NaN.
// Agregados (mês/YTD) SEMPRE derivados da soma dos valores brutos — nunca média de percentuais.

import { DERIVED_METRICS, MetricDef } from './registry';
import { RawMetrics, WEEK_FIELDS, WeekRecord } from './types';

/** Divisão segura: null quando numerador/denominador ausente ou denominador zero. */
export function ratio(
  num: number | undefined | null,
  den: number | undefined | null,
): number | null {
  if (num == null || den == null || den === 0) return null;
  if (!Number.isFinite(num) || !Number.isFinite(den)) return null;
  return num / den;
}

/** Merge por campo: valor manual tem precedência sobre o automático. */
export function mergeRaw(auto: RawMetrics, manual: RawMetrics): RawMetrics {
  const out: RawMetrics = { ...auto };
  for (const f of WEEK_FIELDS) {
    const v = manual[f];
    if (v !== undefined) out[f] = v;
  }
  return out;
}

export function mergedWeek(w: WeekRecord): RawMetrics {
  return mergeRaw(w.auto, w.manual);
}

/** Soma campo a campo. Campo ausente em todas as parcelas permanece ausente. */
export function sumRaw(list: RawMetrics[]): RawMetrics {
  const out: RawMetrics = {};
  for (const r of list) {
    for (const f of WEEK_FIELDS) {
      const v = r[f];
      if (v !== undefined) out[f] = (out[f] ?? 0) + v;
    }
  }
  return out;
}

export interface DerivedMetrics {
  ctr: number | null; // cliq/impr
  connect: number | null; // pv/cliq
  txConvLeads: number | null; // leads/pv
  txConvCliq: number | null; // leads/cliq — a "Tx. Conversão" da Central
  pctMql: number | null; // mql/leads — qualificação de marketing (sem meta oficial)
  cpMql: number | null; // invest/mql — custo por lead qualificado (+100k)
  pctLeadsQualif: number | null; // reuAg/leads
  comparecimento: number | null; // reuReal/reuAg
  noShow: number | null; // 1 − (reuReal/reuAg) — pode ser negativo em janela semanal
  txConvVendas: number | null; // vendas/reuReal
  r1ToPitch: number | null; // pitch/reuReal (rastreado a partir de Jun/26)
  pitchToVenda: number | null; // vendas/pitch
  cpm: number | null; // invest/impr × 1000
  cpl: number | null; // invest/leads
  roas: number | null; // mrr/invest
  cac: number | null; // invest/vendas
  ticket: number | null; // mrr/vendas
  custoRA: number | null; // invest/reuAg
  custoRR: number | null; // invest/reuReal
  pctRecebido: number | null; // caixa/mrr — % do valor vendido já recebido em caixa
}

/** Avalia uma métrica declarativa (raw ou ratio) sobre o bruto do período. */
export function evalMetric(def: MetricDef, r: RawMetrics): number | null {
  if (def.kind === 'raw') return def.field !== undefined ? r[def.field] ?? null : null;
  const spec = def.ratio;
  if (!spec) return null;
  const base = ratio(r[spec.num], r[spec.den]);
  if (base === null) return null;
  const scaled = base * (spec.mult ?? 1);
  return spec.inverse ? 1 - scaled : scaled;
}

/** Deriva o conjunto tipado a partir do registro (fórmulas declarativas). */
export function derive(r: RawMetrics): DerivedMetrics {
  const out = {} as Record<string, number | null>;
  for (const def of DERIVED_METRICS) out[def.id] = evalMetric(def, r);
  return out as unknown as DerivedMetrics;
}

/** Agregado bruto de um mês = soma das semanas (merged). */
export function monthRaw(weeks: WeekRecord[], year: number, month: number): RawMetrics {
  return sumRaw(
    weeks.filter((w) => w.year === year && w.month === month).map(mergedWeek),
  );
}

/** Agregado bruto YTD = soma de todos os meses do ano (merged). */
export function ytdRaw(weeks: WeekRecord[], year: number): RawMetrics {
  return sumRaw(weeks.filter((w) => w.year === year).map(mergedWeek));
}
