// Modelo de dados do funil comercial Sua Agência.
// Unidade base = semana dentro do mês: S1=1–7 · S2=8–14 · S3=15–21 · S4=22–28 · S5=29–fim.

export const WEEK_FIELDS = [
  'invest',
  'impr',
  'cliq',
  'pv',
  'leads',
  'mql',
  'reuAg',
  'reuReal',
  'pitch',
  'vendas',
  'mrr', // valor total de vendas (faturamento do Funil Agência)
  'caixa', // caixa recebido — só lançamento manual
  'reuProp', // reuniões de proposta/retorno (R2+) — só lançamento manual
  'perdas', // oportunidades perdidas — só lançamento manual
  'implantacao', // taxa de implementação — só lançamento manual
  'contatosCrm', // contatos criados no CRM — só lançamento manual
] as const;

export type WeekField = (typeof WEEK_FIELDS)[number];

/** Valores brutos de uma semana. Campo ausente = sem dado (≠ zero). */
export type RawMetrics = Partial<Record<WeekField, number>>;

export type WeekIndex = 1 | 2 | 3 | 4 | 5;

export interface WeekRecord {
  year: number;
  /** 1–12 */
  month: number;
  week: WeekIndex;
  /** Vem do Funil Agência da Central de Ads (edge function commercial-funnel). */
  auto: RawMetrics;
  /** Lançamento manual (commercial_docs 'funil-manual') — precedência campo a campo sobre `auto`. */
  manual: RawMetrics;
}

export interface SyncLogEntry {
  source: 'central' | 'manual';
  at: string;
  ok: boolean;
  error?: string;
}

export interface Snapshot {
  /** Timestamp exibido no rodapé do dashboard. */
  updatedAt: string;
  /** Chave: weekKey(), ex. "2026-06-S1". */
  weeks: Record<string, WeekRecord>;
  syncLog: SyncLogEntry[];
}

/** Chave canônica ano-mês-semana, ex. "2026-06-S3". */
export function weekKey(year: number, month: number, week: WeekIndex): string {
  return `${year}-${String(month).padStart(2, '0')}-S${week}`;
}

export function emptySnapshot(): Snapshot {
  return { updatedAt: new Date(0).toISOString(), weeks: {}, syncLog: [] };
}
