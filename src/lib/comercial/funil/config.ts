// Configuração personalizável do painel (commercial_docs, colecao 'funil-config',
// id 'atual'; editável na aba Personalizar). O DEFAULT reproduz o painel do Hub;
// a config só sobrepõe o que o usuário mudar. Métricas custom são razões entre
// quaisquer dois campos brutos — avaliadas pelo mesmo motor do registro.

import {
  MetricDef,
  MetricFormat,
  RatioSpec,
  allRegistryMetrics,
  isWeekField,
  registryMetric,
} from './registry';

export interface CustomMetricDef {
  id: string;
  label: string;
  format: MetricFormat;
  ratio: RatioSpec;
}

export interface FunnelStageConfig {
  /** Campo bruto exibido na etapa. */
  field: string;
  /** Rótulo da etapa (default: rótulo do campo no registro). */
  label?: string;
  /** Porta entre a etapa anterior e esta: métrica (id) + meta (null = neutro). */
  gate?: { metric: string; target: number | null };
  /** Porta usada quando a etapa ANTERIOR está oculta (ex.: vendas sem pitch). */
  fallbackGate?: { metric: string; target: number | null };
  /** Oculta a etapa quando o campo está ausente/zero no período (ex.: pitch). */
  hideWhenAbsent?: boolean;
}

export interface DashboardConfig {
  version: 1;
  /** ids de métricas (registro ou custom), em ordem. */
  kpis: string[];
  tableRows: string[];
  trend: string[];
  funnel: FunnelStageConfig[];
  /** Sobrescritas de rótulo por id de métrica. */
  labels?: Record<string, string>;
  custom?: CustomMetricDef[];
}

/** Padrão do painel (o mesmo do Agência Hub; Pageview oculto sem dado). */
export const DEFAULT_CONFIG: DashboardConfig = {
  version: 1,
  kpis: ['mrr', 'caixa', 'invest', 'roas', 'vendas', 'cac', 'ticket'],
  tableRows: [
    'mrr',
    'caixa',
    'pctRecebido',
    'roas',
    'invest',
    'cpm',
    'cpl',
    'cpMql',
    'mql',
    'custoRA',
    'custoRR',
    'pitch',
    'pitchToVenda',
    'noShow',
    'ticket',
    'cac',
  ],
  trend: ['mrr', 'caixa', 'vendas', 'invest', 'leads', 'mql', 'reuAg', 'cac', 'cpl', 'roas'],
  funnel: [
    { field: 'impr' },
    { field: 'cliq', gate: { metric: 'ctr', target: 0.007 } },
    // Pageview não vem da Central: a etapa só aparece com lançamento manual.
    // Sem ela, a porta dos leads passa a ser Leads ÷ Cliques (a "Tx. Conversão" da Central).
    { field: 'pv', label: 'Pageview', gate: { metric: 'connect', target: 0.8 }, hideWhenAbsent: true },
    {
      field: 'leads',
      gate: { metric: 'txConvLeads', target: 0.3 },
      fallbackGate: { metric: 'txConvCliq', target: null },
    },
    { field: 'mql', gate: { metric: 'pctMql', target: null } },
    {
      field: 'reuAg',
      label: 'Leads Qualificados (R1 agendada)',
      gate: { metric: 'pctLeadsQualif', target: 0.3 },
    },
    {
      field: 'reuReal',
      label: 'Reunião Realizada',
      gate: { metric: 'comparecimento', target: 0.7 },
    },
    { field: 'pitch', gate: { metric: 'r1ToPitch', target: null }, hideWhenAbsent: true },
    {
      field: 'vendas',
      gate: { metric: 'pitchToVenda', target: 0.25 },
      fallbackGate: { metric: 'txConvVendas', target: 0.25 },
    },
  ],
};

// ---------------------------------------------------------------------------
// Resolução (registro + custom + rótulos)

/** Lê um rótulo sobrescrito com hasOwnProperty (nunca a cadeia de protótipos). */
function ownLabel(labels: Record<string, string> | undefined, id: string): string | undefined {
  if (!labels || !Object.prototype.hasOwnProperty.call(labels, id)) return undefined;
  const v = labels[id];
  return typeof v === 'string' ? v : undefined;
}

export function resolveMetric(id: string, config: DashboardConfig): MetricDef | undefined {
  const custom = config.custom?.find((c) => c.id === id);
  const def: MetricDef | undefined = custom
    ? { id: custom.id, label: custom.label, format: custom.format, kind: 'ratio', ratio: custom.ratio }
    : registryMetric(id);
  if (!def) return undefined;
  const label = ownLabel(config.labels, id);
  // Rótulo sobrescrito vence em TODOS os contextos (inclusive pills/portas).
  return label ? { ...def, label, shortLabel: undefined } : def;
}

/** Métricas disponíveis para seleção no editor (registro + customs). */
export function availableMetrics(config: DashboardConfig): MetricDef[] {
  const customs = (config.custom ?? []).map<MetricDef>((c) => ({
    id: c.id,
    label: c.label,
    format: c.format,
    kind: 'ratio',
    ratio: c.ratio,
  }));
  return [...allRegistryMetrics(), ...customs].map((m) => {
    const label = ownLabel(config.labels, m.id);
    return label ? { ...m, label, shortLabel: undefined } : m;
  });
}

// ---------------------------------------------------------------------------
// Validação server-side (nunca confiar no payload do editor)

const ID_RE = /^[a-zA-Z][a-zA-Z0-9_]{0,30}$/;
const FORMATS: MetricFormat[] = ['currency', 'currency0', 'int', 'pct0', 'pct1', 'pct2', 'ratio2'];
const LIMITS = { kpis: 12, tableRows: 30, trend: 12, funnel: 12, custom: 20, label: 60 };

/** Valida e normaliza; retorna a config limpa ou uma mensagem de erro. */
export function validateConfig(input: unknown): DashboardConfig | string {
  try {
    return validateConfigInner(input);
  } catch {
    return 'config inválida (estrutura inesperada)';
  }
}

function validateConfigInner(input: unknown): DashboardConfig | string {
  const c = input as DashboardConfig;
  if (!c || typeof c !== 'object') return 'config inválida';
  if (c.version !== 1) return 'version deve ser 1';
  if (c.custom !== undefined && !Array.isArray(c.custom)) return 'custom deve ser uma lista';
  if (c.labels !== undefined && (typeof c.labels !== 'object' || c.labels === null || Array.isArray(c.labels)))
    return 'labels deve ser um objeto';

  const custom: CustomMetricDef[] = [];
  for (const m of c.custom ?? []) {
    if (!m || typeof m !== 'object') return 'métrica custom inválida';
    if (typeof m.id !== 'string' || !ID_RE.test(m.id)) return `id de métrica custom inválido: ${String(m.id)}`;
    if (custom.some((x) => x.id === m.id)) return `id de métrica custom duplicado: ${m.id}`;
    if (registryMetric(m.id)) return `id de métrica custom colide com o registro: ${m.id}`;
    if (typeof m.label !== 'string' || m.label.length === 0 || m.label.length > LIMITS.label)
      return `rótulo inválido na métrica ${m.id}`;
    if (!FORMATS.includes(m.format)) return `formato inválido na métrica ${m.id}`;
    const r = m.ratio;
    if (!r || !isWeekField(r.num) || !isWeekField(r.den))
      return `fórmula inválida na métrica ${m.id} (campos desconhecidos)`;
    const mult = r.mult ?? 1;
    if (!Number.isFinite(mult) || mult <= 0 || mult > 1_000_000)
      return `multiplicador inválido na métrica ${m.id}`;
    custom.push({
      id: m.id,
      label: m.label,
      format: m.format,
      ratio: { num: r.num, den: r.den, ...(r.mult ? { mult: r.mult } : {}), ...(r.inverse ? { inverse: true } : {}) },
    });
    if (custom.length > LIMITS.custom) return `máximo de ${LIMITS.custom} métricas custom`;
  }

  const known = (id: string) => registryMetric(id) !== undefined || custom.some((m) => m.id === id);

  const lists: [keyof Pick<DashboardConfig, 'kpis' | 'tableRows' | 'trend'>, number][] = [
    ['kpis', LIMITS.kpis],
    ['tableRows', LIMITS.tableRows],
    ['trend', LIMITS.trend],
  ];
  for (const [key, max] of lists) {
    const list = c[key];
    if (!Array.isArray(list) || list.length === 0 || list.length > max)
      return `${key}: lista inválida (1–${max} itens)`;
    for (const id of list) {
      if (typeof id !== 'string' || !known(id)) return `${key}: métrica desconhecida "${String(id)}"`;
    }
    if (new Set(list).size !== list.length) return `${key}: métrica repetida na lista`;
  }

  if (!Array.isArray(c.funnel) || c.funnel.length < 2 || c.funnel.length > LIMITS.funnel)
    return `funil: 2–${LIMITS.funnel} etapas`;
  const isRatioMetric = (id: string) =>
    registryMetric(id)?.kind === 'ratio' || custom.some((m) => m.id === id);
  const funnel: FunnelStageConfig[] = [];
  for (const [i, s] of c.funnel.entries()) {
    if (!s || typeof s !== 'object' || typeof s.field !== 'string' || !isWeekField(s.field))
      return `funil: etapa ${i + 1} com campo desconhecido`;
    if (funnel.some((x) => x.field === s.field))
      return `funil: campo repetido (${s.field})`;
    const gates: FunnelStageConfig = { field: s.field };
    if (s.label !== undefined) {
      if (typeof s.label !== 'string' || s.label.length === 0 || s.label.length > LIMITS.label)
        return `funil: rótulo inválido na etapa ${i + 1}`;
      gates.label = s.label;
    }
    for (const gk of ['gate', 'fallbackGate'] as const) {
      const g = s[gk];
      if (g === undefined || g === null) continue;
      if (typeof g.metric !== 'string' || !known(g.metric))
        return `funil: porta da etapa ${i + 1} com métrica desconhecida`;
      if (!isRatioMetric(g.metric))
        return `funil: porta da etapa ${i + 1} deve ser uma métrica de razão (taxa), não uma contagem`;
      const t = g.target;
      if (t !== null && (!Number.isFinite(t) || t < 0 || t > 10))
        return `funil: meta inválida na etapa ${i + 1}`;
      gates[gk] = { metric: g.metric, target: t };
    }
    if (s.hideWhenAbsent) gates.hideWhenAbsent = true;
    funnel.push(gates);
  }

  const labels: Record<string, string> = {};
  for (const [id, label] of Object.entries(c.labels ?? {})) {
    if (!known(id)) continue; // ignora sobras de métricas removidas
    if (typeof label !== 'string' || label.length === 0 || label.length > LIMITS.label)
      return `rótulo inválido para "${id}"`;
    labels[id] = label;
  }

  return {
    version: 1,
    kpis: c.kpis as string[],
    tableRows: c.tableRows as string[],
    trend: c.trend as string[],
    funnel,
    ...(Object.keys(labels).length > 0 ? { labels } : {}),
    ...(custom.length > 0 ? { custom } : {}),
  };
}
