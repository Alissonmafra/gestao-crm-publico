import { format, isPast, isSameMonth, isValid, parseISO } from 'date-fns';
import type { Locale } from 'date-fns';

const TASK_DATE_PATTERN = /^(20\d{2})-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/;

export const TASK_DATE_MIN = '2000-01-01';
export const TASK_DATE_MAX = '2100-12-31';

export function parseTaskDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = value.slice(0, 10);
  if (!TASK_DATE_PATTERN.test(normalized)) return null;
  if (normalized < TASK_DATE_MIN || normalized > TASK_DATE_MAX) return null;
  const parsed = parseISO(normalized);
  if (!isValid(parsed) || format(parsed, 'yyyy-MM-dd') !== normalized) return null;
  return parsed;
}

export function isTaskDateValueAllowed(value: string | null | undefined): boolean {
  return !value || parseTaskDate(value) !== null;
}

export function formatTaskDate(
  value: string | null | undefined,
  pattern: string,
  locale?: Locale
): string | null {
  const parsed = parseTaskDate(value);
  return parsed ? format(parsed, pattern, locale ? { locale } : undefined) : null;
}

export function isTaskDatePast(value: string | null | undefined): boolean {
  const parsed = parseTaskDate(value);
  return parsed ? isPast(parsed) : false;
}

export function isTaskDateSameMonth(value: string | null | undefined, month: Date): boolean {
  const parsed = parseTaskDate(value);
  return parsed ? isSameMonth(parsed, month) : false;
}