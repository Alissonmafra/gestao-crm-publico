import type { AgencyClient } from '@/types/agency-client';

/**
 * Melhor estimativa da data de entrada do cliente:
 * Data Inicial cadastrada → contrato mais antigo → criação da conta no sistema.
 */
export function clientEntryDate(
  c: Pick<AgencyClient, 'start_date' | 'contracts' | 'account'> | null | undefined
): string | null {
  if (!c) return null;
  const starts = [c.start_date, ...(c.contracts || []).map((k) => k.start_date)]
    .filter(Boolean) as string[];
  const first = starts.sort()[0];
  if (first) return first;
  return c.account?.created_at ? c.account.created_at.slice(0, 10) : null;
}
