// Formatação pt-BR. null ⇒ "—" em todos os formatadores.

import { MetricFormat } from './registry';

const EMPTY = '—';

export function fmtCurrency(v: number | null, decimals = 2): string {
  if (v === null || !Number.isFinite(v)) return EMPTY;
  return v.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function fmtNumber(v: number | null, decimals = 0): string {
  if (v === null || !Number.isFinite(v)) return EMPTY;
  return v.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Recebe a razão (0–1), exibe em % com vírgula decimal. */
export function fmtPct(v: number | null, decimals = 0): string {
  if (v === null || !Number.isFinite(v)) return EMPTY;
  return `${(v * 100).toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}%`;
}

export function fmtRatio(v: number | null, decimals = 2): string {
  if (v === null || !Number.isFinite(v)) return EMPTY;
  return v.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

/** Formata um valor conforme o MetricFormat do registro. */
export function fmtMetric(format: MetricFormat, v: number | null): string {
  switch (format) {
    case 'currency':
      return fmtCurrency(v);
    case 'currency0':
      return fmtCurrency(v, 0);
    case 'int':
      return fmtNumber(v);
    case 'pct0':
      return fmtPct(v, 0);
    case 'pct1':
      return fmtPct(v, 1);
    case 'pct2':
      return fmtPct(v, 2);
    case 'ratio2':
      return fmtRatio(v, 2);
  }
}
