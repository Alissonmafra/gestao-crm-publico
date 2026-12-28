import { useMemo } from 'react';
import { useAgencyClients } from './useAgencyClients';
import type { AgencyClient, AgencyClientContract } from '@/types/agency-client';

export type RenewalEntry = { client: AgencyClient; contract: AgencyClientContract; value: number };

export type MonthBucket = {
  key: string; // YYYY-MM
  label: string; // MMM/YY
  year: number;
  month: number; // 0-11
  entries: AgencyClient[];
  exits: AgencyClient[];
  renewals: RenewalEntry[];
  entriesCount: number;
  exitsCount: number;
  renewalsCount: number;
  net: number;
  entriesValue: number;
  exitsValue: number;
  renewalsValue: number;
  activeAtEnd: number;
  mrr: number;
  avgLifetime: number;
};

const MONTH_LABELS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const clientValue = (c: AgencyClient): number => c.monthly_value || 0;

const firstStart = (c: AgencyClient): Date | null => {
  const dates: string[] = [];
  if (c.start_date) dates.push(c.start_date);
  (c.contracts || []).forEach((k) => k.start_date && dates.push(k.start_date));
  if (!dates.length) return null;
  const min = dates.sort()[0];
  return new Date(min + 'T00:00:00');
};

const exitDate = (c: AgencyClient): Date | null => {
  if (c.status !== 'cancelado' && c.status !== 'pausado') return null;
  // Prioridade: Data Final do cliente (end_date) → maior end_date de contratos → updated_at
  if (c.end_date) return new Date(c.end_date + 'T00:00:00');
  const ends: string[] = [];
  (c.contracts || []).forEach((k) => k.end_date && ends.push(k.end_date));
  if (ends.length) {
    const max = ends.sort().reverse()[0];
    return new Date(max + 'T00:00:00');
  }
  return c.updated_at ? new Date(c.updated_at) : null;
};


const monthKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

export function useClientMovement() {
  const { clients, isLoading } = useAgencyClients();

  const data = useMemo(() => {
    if (!clients?.length) return { months: [] as MonthBucket[], allClients: [] as AgencyClient[] };

    // Build last 13 months window (current + 12 previous)
    const now = new Date();
    const months: MonthBucket[] = [];
    for (let i = 12; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: monthKey(d),
        label: `${MONTH_LABELS[d.getMonth()]}/${String(d.getFullYear()).slice(2)}`,
        year: d.getFullYear(),
        month: d.getMonth(),
        entries: [],
        exits: [],
        renewals: [],
        entriesCount: 0,
        exitsCount: 0,
        renewalsCount: 0,
        net: 0,
        entriesValue: 0,
        exitsValue: 0,
        renewalsValue: 0,
        activeAtEnd: 0,
        mrr: 0,
        avgLifetime: 0,
      });
    }
    const byKey = new Map(months.map((m) => [m.key, m]));

    clients.forEach((c) => {
      if (clientValue(c) <= 0) return;
      const start = firstStart(c);
      if (start) {
        const k = monthKey(start);
        const b = byKey.get(k);
        if (b) {
          b.entries.push(c);
          b.entriesCount++;
          b.entriesValue += clientValue(c);
        }
      }
      const ex = exitDate(c);
      if (ex) {
        const k = monthKey(ex);
        const b = byKey.get(k);
        if (b) {
          b.exits.push(c);
          b.exitsCount++;
          b.exitsValue += clientValue(c);
        }
      }

      // Renovações: contratos com start_date posterior ao primeiro start_date
      const contracts = (c.contracts || [])
        .filter((k) => !!k.start_date)
        .slice()
        .sort((a, b2) => (a.start_date! < b2.start_date! ? -1 : 1));
      if (contracts.length > 1) {
        const firstStartStr = contracts[0].start_date!;
        for (let i = 1; i < contracts.length; i++) {
          const k = contracts[i];
          if (!k.start_date || k.start_date <= firstStartStr) continue;
          const bucket = byKey.get(monthKey(new Date(k.start_date + 'T00:00:00')));
          if (!bucket) continue;
          const v = k.monthly_value || 0;
          if (v <= 0) continue;
          bucket.renewals.push({ client: c, contract: k, value: v });
          bucket.renewalsCount++;
          bucket.renewalsValue += v;
        }
      }
    });

    months.forEach((m) => {
      m.net = m.entriesCount - m.exitsCount;
      const endOfMonth = new Date(m.year, m.month + 1, 0, 23, 59, 59);
      let active = 0;
      let mrr = 0;
      const durations: number[] = [];
      clients.forEach((c) => {
        const v = clientValue(c);
        if (v <= 0) return;
        const s = firstStart(c);
        if (!s || s > endOfMonth) return;
        const ex = exitDate(c);
        const isActive = !ex || ex > endOfMonth;
        const end = isActive ? endOfMonth : ex!;
        const lifeMonths =
          (end.getFullYear() - s.getFullYear()) * 12 + (end.getMonth() - s.getMonth());
        if (lifeMonths >= 0) durations.push(lifeMonths);
        if (isActive) {
          active++;
          mrr += v;
        }
      });
      m.activeAtEnd = active;
      m.mrr = mrr;
      m.avgLifetime = durations.length
        ? durations.reduce((a, b) => a + b, 0) / durations.length
        : 0;
    });

    return { months, allClients: clients };
  }, [clients]);

  // Overall LT médio (in months) for churned clients
  const avgLifetimeMonths = useMemo(() => {
    if (!clients?.length) return 0;
    const durations: number[] = [];
    clients.forEach((c) => {
      if (clientValue(c) <= 0) return;
      const s = firstStart(c);
      if (!s) return;
      const ex = exitDate(c);
      const end = ex || new Date();
      const months = (end.getFullYear() - s.getFullYear()) * 12 + (end.getMonth() - s.getMonth());
      if (months >= 0) durations.push(months);
    });
    if (!durations.length) return 0;
    return durations.reduce((a, b) => a + b, 0) / durations.length;
  }, [clients]);

  const last12 = useMemo(() => {
    const arr = data.months.slice(0, 12);
    if (!arr.length)
      return {
        avgTicket12m: 0,
        avgLifetime12m: 0,
        avgLTV12m: 0,
        avgEntries12m: 0,
        avgEntriesValue12m: 0,
        avgExits12m: 0,
        avgExitsValue12m: 0,
      };
    const tickets = arr.filter((m) => m.activeAtEnd > 0).map((m) => m.mrr / m.activeAtEnd);
    const lifes = arr.map((m) => m.avgLifetime);
    const avgTicket12m = tickets.length ? tickets.reduce((a, b) => a + b, 0) / tickets.length : 0;
    const avgLifetime12m = lifes.length ? lifes.reduce((a, b) => a + b, 0) / lifes.length : 0;
    const avg = (nums: number[]) => nums.reduce((a, b) => a + b, 0) / arr.length;
    return {
      avgTicket12m,
      avgLifetime12m,
      avgLTV12m: avgTicket12m * avgLifetime12m,
      avgEntries12m: avg(arr.map((m) => m.entriesCount)),
      avgEntriesValue12m: avg(arr.map((m) => m.entriesValue)),
      avgExits12m: avg(arr.map((m) => m.exitsCount)),
      avgExitsValue12m: avg(arr.map((m) => m.exitsValue)),
    };
  }, [data.months]);

  return { ...data, avgLifetimeMonths, ...last12, isLoading };
}
