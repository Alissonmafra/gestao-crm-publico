/**
 * Utility functions for handling date-only strings (YYYY-MM-DD)
 * to avoid timezone conversion issues in Brazilian timezone (UTC-03)
 */

/**
 * Parses a date-only string (YYYY-MM-DD) as local midnight.
 * This avoids the UTC interpretation that causes dates to shift
 * when converted to local time in timezones behind UTC.
 * 
 * Example:
 * - Input: "2026-01-08"
 * - new Date("2026-01-08") → UTC midnight → 21:00 on Jan 7 in Brazil (UTC-03)
 * - parseDateOnly("2026-01-08") → local midnight → 00:00 on Jan 8 in Brazil ✓
 */
export function parseDateOnly(dateStr: string): Date {
  // If it already has a time component, parse normally
  if (dateStr.includes('T')) {
    return new Date(dateStr);
  }
  
  // For date-only strings, append T00:00:00 without Z to interpret as local time
  return new Date(dateStr + 'T00:00:00');
}
