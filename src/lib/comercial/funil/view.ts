// View-model do dashboard — funções puras sobre o snapshot + config (testáveis sem UI).
// Tudo que é exibido (KPIs, tabela, funil, tendência) é dirigido pela DashboardConfig;
// sem config salva, DEFAULT_CONFIG reproduz o dashboard clássico.

import { DashboardConfig, DEFAULT_CONFIG, resolveMetric } from './config';
import { DerivedMetrics, evalMetric, mergedWeek, monthRaw, ratio, sumRaw, ytdRaw } from './metrics';
import { MetricDef, MetricFormat } from './registry';
import { CAC_MAX_PCT_TICKET, CUSTO_RR_MAX_PCT_CAC, NO_SHOW, TARGETS } from './targets';
import { RawMetrics, Snapshot, WeekField, WeekRecord } from './types';

export const MONTH_LABELS = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
] as const;

export type Period = { kind: 'month'; month: number } | { kind: 'ytd' };

export function snapshotWeeks(s: Snapshot): WeekRecord[] {
  return Object.values(s.weeks);
}

export function hasData(raw: RawMetrics): boolean {
  return Object.values(raw).some((v) => v !== undefined);
}

/** Meses (1–12) do ano que têm algum dado. */
export function monthsWithData(weeks: WeekRecord[], year: number): number[] {
  const months = new Set<number>();
  for (const w of weeks) {
    if (w.year === year && hasData(mergedWeek(w))) months.add(w.month);
  }
  return [...months].sort((a, b) => a - b);
}

export function periodRaw(weeks: WeekRecord[], year: number, period: Period): RawMetrics {
  return period.kind === 'ytd'
    ? ytdRaw(weeks, year)
    : monthRaw(weeks, year, period.month);
}

/** Bruto de uma semana específica do mês (para colunas S1–S5). */
export function weekRaw(
  weeks: WeekRecord[],
  year: number,
  month: number,
  week: number,
): RawMetrics {
  return sumRaw(
    weeks
      .filter((w) => w.year === year && w.month === month && w.week === week)
      .map(mergedWeek),
  );
}

/** Pitch é considerado rastreado no período quando o agregado tem o campo definido e > 0. */
export function pitchTracked(raw: RawMetrics): boolean {
  return raw.pitch !== undefined && raw.pitch > 0;
}

/** Resolve uma lista de ids de métrica em defs, descartando ids desconhecidos. */
export function resolveMetricList(ids: string[], config: DashboardConfig): MetricDef[] {
  return ids
    .map((id) => resolveMetric(id, config))
    .filter((m): m is MetricDef => m !== undefined);
}

// ---------------------------------------------------------------------------
// Funil (dirigido pela config; default = funil clássico)

export interface FunnelGate {
  id: string;
  label: string;
  /** Formato do rate (pct1/pct2…) vindo do registro. */
  format: MetricFormat;
  /** Taxa de conversão da porta. */
  rate: number | null;
  /** Meta oficial; null = exibir neutro. */
  target: number | null;
  /** rate/target — usado para achar o gargalo. */
  ratioToTarget: number | null;
}

export interface FunnelView {
  stages: { id: string; label: string; value: number | null }[];
  /** gates[i] fica entre stages[i] e stages[i+1]. */
  gates: (FunnelGate | null)[];
  /** id da porta com pior razão valor/meta — selo GARGALO. */
  bottleneckId: string | null;
}

export function buildFunnel(raw: RawMetrics, config: DashboardConfig = DEFAULT_CONFIG): FunnelView {
  const stages: FunnelView['stages'] = [];
  const gates: (FunnelGate | null)[] = [];
  let prevHidden = false;

  for (const [i, stageCfg] of config.funnel.entries()) {
    const field = stageCfg.field as WeekField;
    const value = raw[field] ?? null;
    if (stageCfg.hideWhenAbsent && !(value !== null && value > 0)) {
      prevHidden = true;
      continue;
    }
    const stageDef = resolveMetric(stageCfg.field, config);
    stages.push({
      id: stageCfg.field,
      label: stageCfg.label ?? stageDef?.label ?? stageCfg.field,
      value,
    });

    if (i > 0 && stages.length > 1) {
      const gateCfg = prevHidden && stageCfg.fallbackGate ? stageCfg.fallbackGate : stageCfg.gate;
      const gateDef = gateCfg ? resolveMetric(gateCfg.metric, config) : undefined;
      if (gateCfg && gateDef) {
        const rate = evalMetric(gateDef, raw);
        const target = gateCfg.target;
        gates.push({
          id: gateDef.id,
          label: gateDef.shortLabel ?? gateDef.label,
          format: gateDef.format,
          rate,
          target,
          ratioToTarget: target === null ? null : ratio(rate, target),
        });
      } else {
        gates.push(null);
      }
    }
    prevHidden = false;
  }

  let bottleneckId: string | null = null;
  let worst = Infinity;
  for (const g of gates) {
    if (g && g.ratioToTarget !== null && g.ratioToTarget < worst) {
      worst = g.ratioToTarget;
      bottleneckId = g.id;
    }
  }

  return { stages, gates, bottleneckId };
}

// ---------------------------------------------------------------------------
// KPIs com delta vs mês anterior (dirigidos pela config)

export type KpiDirection = 'up-good' | 'down-good' | 'neutral';

export interface Kpi {
  id: string;
  label: string;
  value: number | null;
  format: MetricFormat;
  delta: number | null; // variação relativa vs mês anterior
  direction: KpiDirection;
}

export function buildKpis(
  current: RawMetrics,
  previous: RawMetrics | null,
  config: DashboardConfig = DEFAULT_CONFIG,
): Kpi[] {
  const rel = (cur: number | null, prev: number | null): number | null => {
    if (cur === null || prev === null || prev === 0) return null;
    return (cur - prev) / Math.abs(prev);
  };

  return resolveMetricList(config.kpis, config).map((def) => {
    const value = evalMetric(def, current);
    const prev = previous ? evalMetric(def, previous) : null;
    return {
      id: def.id,
      label: def.label,
      value,
      format: def.kpiFormat ?? def.format,
      delta: rel(value, prev),
      direction: def.direction ?? 'up-good',
    };
  });
}

// ---------------------------------------------------------------------------
// Diagnóstico automático

export type DiagnosticTone = 'good' | 'bad' | 'warn' | 'neutral';

export interface DiagnosticCard {
  id: string;
  title: string;
  text: string;
  tone: DiagnosticTone;
}

export function buildDiagnostics(
  raw: RawMetrics,
  d: DerivedMetrics,
  config: DashboardConfig = DEFAULT_CONFIG,
): DiagnosticCard[] {
  const cards: DiagnosticCard[] = [];
  const funnel = buildFunnel(raw, config);
  const pct = (v: number | null, dp = 1) =>
    v === null ? '—' : `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: dp, maximumFractionDigits: dp })}%`;

  const withTarget = funnel.gates.filter(
    (g): g is FunnelGate => g !== null && g.ratioToTarget !== null,
  );
  const bottleneck = withTarget.find((g) => g.id === funnel.bottleneckId);
  if (bottleneck) {
    cards.push({
      id: 'gargalo',
      title: 'Gargalo do funil',
      text: `${bottleneck.label} está em ${pct(bottleneck.rate)} vs meta de ${pct(bottleneck.target)} (${Math.round((bottleneck.ratioToTarget ?? 0) * 100)}% da meta). É a pior porta do período — priorize aqui.`,
      tone: 'bad',
    });
  }

  const best = withTarget.reduce<FunnelGate | null>(
    (acc, g) => (acc === null || (g.ratioToTarget ?? 0) > (acc.ratioToTarget ?? 0) ? g : acc),
    null,
  );
  if (best && (best.ratioToTarget ?? 0) >= 1) {
    cards.push({
      id: 'ponto-forte',
      title: 'Ponto forte',
      text: `${best.label} em ${pct(best.rate)} supera a meta de ${pct(best.target)} — ${Math.round((best.ratioToTarget ?? 0) * 100)}% da meta.`,
      tone: 'good',
    });
  }

  if (d.noShow !== null) {
    const tone: DiagnosticTone =
      d.noShow > NO_SHOW.alert ? 'bad' : d.noShow > NO_SHOW.healthy ? 'warn' : 'good';
    cards.push({
      id: 'no-show',
      title: 'No-show',
      text:
        tone === 'good'
          ? `No-show de ${pct(d.noShow, 2)} — dentro do saudável (≤20%).`
          : tone === 'warn'
            ? `No-show de ${pct(d.noShow, 2)} — acima do saudável (20%), ainda abaixo do alerta (30%). Reforce confirmações de R1.`
            : `No-show de ${pct(d.noShow, 2)} — acima do nível de alerta (30%). Revise lembretes, horários e qualificação do agendamento.`,
      tone,
    });
  }

  if (pitchTracked(raw)) {
    cards.push({
      id: 'r1-pitch',
      title: 'R1 → Pitch',
      text: `${pct(d.r1ToPitch)} das reuniões realizadas chegaram a pitch (sem meta oficial). Pitch → Venda em ${pct(d.pitchToVenda)} vs meta de ${pct(TARGETS.txConvVendas, 0)}.`,
      tone: 'neutral',
    });
  }

  if (d.cac !== null && d.ticket !== null) {
    const cacPct = d.cac / d.ticket;
    const rrOk = d.custoRR !== null && d.cac !== 0 ? d.custoRR / d.cac <= CUSTO_RR_MAX_PCT_CAC : null;
    const cacOk = cacPct <= CAC_MAX_PCT_TICKET;
    cards.push({
      id: 'cac-ticket',
      title: 'CAC vs Ticket',
      text: `CAC representa ${pct(cacPct)} do ticket (ideal ≤ ${pct(CAC_MAX_PCT_TICKET, 0)}${cacOk ? ' ✓' : ''}).${
        rrOk === null ? '' : ` Custo/Reunião Realizada é ${pct(d.custoRR! / d.cac)} do CAC (ideal ≤ ${pct(CUSTO_RR_MAX_PCT_CAC, 0)}${rrOk ? ' ✓' : ''}).`
      }${cacOk ? ' Payback saudável.' : ' Acima do ideal — atenção à eficiência de aquisição.'}`,
      tone: cacOk ? 'good' : 'warn',
    });
  }

  return cards;
}
