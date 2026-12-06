/**
 * Month-grid date range sent to sesh.fyi. Called by src/index.js.
 */

/**
 * Get calendar range for a specific month (extended to Sunday–Saturday).
 *
 * @param {number} [monthOffset] - 0 for current month, 1 for next month, etc.
 * @param {Date} [now]
 * @returns {{ start: string, end: string }}
 */
export function getCalendarRangeForMonth(monthOffset = 0, now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth() + monthOffset;

  const targetDate = new Date(year, month, 1);
  const targetYear = targetDate.getFullYear();
  const targetMonth = targetDate.getMonth();

  const firstDay = new Date(targetYear, targetMonth, 1);
  const lastDay = new Date(targetYear, targetMonth + 1, 0);

  const startOfCalendar = new Date(firstDay);
  while (startOfCalendar.getDay() !== 0) {
    startOfCalendar.setDate(startOfCalendar.getDate() - 1);
  }

  const endOfCalendar = new Date(lastDay);
  while (endOfCalendar.getDay() !== 6) {
    endOfCalendar.setDate(endOfCalendar.getDate() + 1);
  }

  startOfCalendar.setHours(0, 0, 0, 0);
  endOfCalendar.setHours(23, 59, 59, 999);

  return {
    start: startOfCalendar.toISOString(),
    end: endOfCalendar.toISOString(),
  };
}
