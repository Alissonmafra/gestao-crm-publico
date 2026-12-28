// Registro declarativo de TODAS as métricas do dashboard.
// É a fonte única de verdade para rótulos, formatos e fórmulas — o que permite
// personalizar (config) e adicionar métricas novas sem reescrever componentes.
//
// Dois tipos de métrica:
//  - raw:   um campo bruto da semana (invest, leads, vendas, …)
//  - ratio: num/den × mult (opcionalmente 1 − razão, ex.: no-show)
// As fórmulas são as do Agência Hub, sem reinterpretação.

import { WEEK_FIELDS, WeekField } from './types';

export type MetricFormat =
  | 'currency' // R$ 1.234,56
  | 'currency0' // R$ 1.234
  | 'int' // 1.234
  | 'pct0' // 39%
  | 'pct1' // 58,3%
  | 'pct2' // 35,14%
  | 'ratio2'; // 1,07

export type MetricDirection = 'up-good' | 'down-good' | 'neutral';

export interface RatioSpec {
  num: WeekField;
  den: WeekField;
  /** Multiplicador (ex.: 1000 no CPM). Default 1. */
  mult?: number;
  /** true ⇒ 1 − razão (ex.: no-show). */
  inverse?: boolean;
}

export interface MetricDef {
  id: string;
  label: string;
  /** Rótulo compacto para pills da tendência e portas do funil (default: label). */
  shortLabel?: string;
  format: MetricFormat;
  /** Formato específico nos cards de KPI (default: format). Ex.: invest sem centavos. */
  kpiFormat?: MetricFormat;
  kind: 'raw' | 'ratio';
  field?: WeekField; // kind=raw
  ratio?: RatioSpec; // kind=ratio
  /** Direção "boa" para o delta dos KPIs. */
  direction?: MetricDirection;
}

/** Métricas brutas — uma por campo da semana. */
export const RAW_METRICS: MetricDef[] = [
  { id: 'invest', label: 'Investimento', format: 'currency', kpiFormat: 'currency0', kind: 'raw', field: 'invest', direction: 'neutral' },
  { id: 'impr', label: 'Impressões', format: 'int', kind: 'raw', field: 'impr', direction: 'up-good' },
  { id: 'cliq', label: 'Cliques', format: 'int', kind: 'raw', field: 'cliq', direction: 'up-good' },
  { id: 'pv', label: 'Pageviews', format: 'int', kind: 'raw', field: 'pv', direction: 'up-good' },
  { id: 'leads', label: 'Leads', format: 'int', kind: 'raw', field: 'leads', direction: 'up-good' },
  { id: 'mql', label: 'MQL (lead qualificado)', shortLabel: 'MQL', format: 'int', kind: 'raw', field: 'mql', direction: 'up-good' },
  { id: 'reuAg', label: 'Reuniões Agendadas', shortLabel: 'R1', format: 'int', kind: 'raw', field: 'reuAg', direction: 'up-good' },
  { id: 'reuReal', label: 'Reuniões Realizadas', format: 'int', kind: 'raw', field: 'reuReal', direction: 'up-good' },
  { id: 'pitch', label: 'Reunião c/ Pitch', format: 'int', kind: 'raw', field: 'pitch', direction: 'up-good' },
  { id: 'vendas', label: 'Vendas', format: 'int', kind: 'raw', field: 'vendas', direction: 'up-good' },
  { id: 'mrr', label: 'Valor Total de Vendas', shortLabel: 'Valor Vendido', format: 'currency0', kind: 'raw', field: 'mrr', direction: 'up-good' },
  { id: 'caixa', label: 'Caixa Recebido', shortLabel: 'Caixa', format: 'currency0', kind: 'raw', field: 'caixa', direction: 'up-good' },
  { id: 'reuProp', label: 'Reuniões R2+ (proposta/retorno)', format: 'int', kind: 'raw', field: 'reuProp', direction: 'up-good' },
  { id: 'perdas', label: 'Oportunidades Perdidas', format: 'int', kind: 'raw', field: 'perdas', direction: 'down-good' },
  { id: 'implantacao', label: 'Taxa de Implementação', format: 'currency0', kind: 'raw', field: 'implantacao', direction: 'up-good' },
  { id: 'contatosCrm', label: 'Contatos criados no CRM', format: 'int', kind: 'raw', field: 'contatosCrm', direction: 'up-good' },
];

/** Métricas derivadas — fórmulas validadas contra a planilha (não reinterpretar). */
export const DERIVED_METRICS: MetricDef[] = [
  { id: 'ctr', label: 'CTR', format: 'pct2', kind: 'ratio', ratio: { num: 'cliq', den: 'impr' }, direction: 'up-good' },
  { id: 'connect', label: 'Connect', format: 'pct1', kind: 'ratio', ratio: { num: 'pv', den: 'cliq' }, direction: 'up-good' },
  { id: 'txConvCliq', label: 'Tx. Conversão (Leads/Cliques)', shortLabel: 'Leads/Cliques', format: 'pct1', kind: 'ratio', ratio: { num: 'leads', den: 'cliq' }, direction: 'up-good' },
  { id: 'txConvLeads', label: 'Tx. Conv. Leads', format: 'pct1', kind: 'ratio', ratio: { num: 'leads', den: 'pv' }, direction: 'up-good' },
  { id: 'pctMql', label: '% MQL', format: 'pct1', kind: 'ratio', ratio: { num: 'mql', den: 'leads' }, direction: 'up-good' },
  { id: 'pctLeadsQualif', label: '% Leads Qualif. (R1/leads)', format: 'pct1', kind: 'ratio', ratio: { num: 'reuAg', den: 'leads' }, direction: 'up-good' },
  { id: 'comparecimento', label: 'Comparecimento', format: 'pct1', kind: 'ratio', ratio: { num: 'reuReal', den: 'reuAg' }, direction: 'up-good' },
  { id: 'noShow', label: 'No-show', format: 'pct2', kind: 'ratio', ratio: { num: 'reuReal', den: 'reuAg', inverse: true }, direction: 'down-good' },
  { id: 'txConvVendas', label: 'Tx. Conv. Vendas', format: 'pct1', kind: 'ratio', ratio: { num: 'vendas', den: 'reuReal' }, direction: 'up-good' },
  { id: 'r1ToPitch', label: 'R1 → Pitch', format: 'pct1', kind: 'ratio', ratio: { num: 'pitch', den: 'reuReal' }, direction: 'up-good' },
  { id: 'pitchToVenda', label: 'Fechamento (Pitch → Venda)', shortLabel: 'Pitch → Venda', format: 'pct1', kind: 'ratio', ratio: { num: 'vendas', den: 'pitch' }, direction: 'up-good' },
  { id: 'cpm', label: 'CPM', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'impr', mult: 1000 }, direction: 'down-good' },
  { id: 'cpl', label: 'CPL', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'leads' }, direction: 'down-good' },
  { id: 'cpMql', label: 'Custo por MQL', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'mql' }, direction: 'down-good' },
  { id: 'roas', label: 'ROAS', format: 'ratio2', kind: 'ratio', ratio: { num: 'mrr', den: 'invest' }, direction: 'up-good' },
  { id: 'cac', label: 'CAC', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'vendas' }, direction: 'down-good' },
  { id: 'ticket', label: 'Ticket', format: 'currency0', kind: 'ratio', ratio: { num: 'mrr', den: 'vendas' }, direction: 'up-good' },
  { id: 'custoRA', label: 'Custo/Reunião Ag.', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'reuAg' }, direction: 'down-good' },
  { id: 'custoRR', label: 'Custo/Reunião Real.', format: 'currency', kind: 'ratio', ratio: { num: 'invest', den: 'reuReal' }, direction: 'down-good' },
  { id: 'pctRecebido', label: '% Recebido (Caixa/Valor)', format: 'pct0', kind: 'ratio', ratio: { num: 'caixa', den: 'mrr' }, direction: 'up-good' },
];

const BY_ID = new Map<string, MetricDef>(
  [...RAW_METRICS, ...DERIVED_METRICS].map((m) => [m.id, m]),
);

export function registryMetric(id: string): MetricDef | undefined {
  return BY_ID.get(id);
}

export function allRegistryMetrics(): MetricDef[] {
  return [...RAW_METRICS, ...DERIVED_METRICS];
}

export function isWeekField(v: string): v is WeekField {
  return (WEEK_FIELDS as readonly string[]).includes(v);
}
