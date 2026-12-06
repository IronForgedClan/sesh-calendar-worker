/**
 * Tests: Sunday-to-Saturday month grid range.
 */

import { describe, expect, it } from 'vitest';
import { getCalendarRangeForMonth } from './calendarRange.js';

describe('getCalendarRangeForMonth', () => {
  it('extends the month grid to Sunday start and Saturday end', () => {
    // Local March 15, 2026 — avoid UTC string fixtures (ISO dates shift by TZ).
    const range = getCalendarRangeForMonth(0, new Date(2026, 2, 15, 12, 0, 0));
    expect(new Date(range.start).getDay()).toBe(0);
    expect(new Date(range.end).getDay()).toBe(6);
    expect(new Date(range.end).getTime()).toBeGreaterThan(new Date(range.start).getTime());
  });

  it('supports next-month offset', () => {
    const now = new Date(2026, 2, 15, 12, 0, 0);
    const current = getCalendarRangeForMonth(0, now);
    const next = getCalendarRangeForMonth(1, now);
    expect(new Date(next.start).getTime()).toBeGreaterThan(new Date(current.start).getTime());
  });
});
