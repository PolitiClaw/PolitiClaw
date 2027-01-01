/**
 * Year the 1st Congress would have opened under today's numbering rule, so
 * that Congress N opens in year `2 * N + FIRST_CONGRESS_YEAR_OFFSET`
 * (the 119th in 2025, the 120th in 2027).
 */
const FIRST_CONGRESS_YEAR_OFFSET = 1787;

/**
 * A new Congress's term begins at noon Eastern on January 3 of each odd
 * year. January is always Eastern Standard Time, so that instant is 17:00 UTC.
 */
const TERM_START_MONTH_INDEX = 0;
const TERM_START_DAY = 3;
const TERM_START_HOUR_UTC = 17;

/**
 * Returns the number of the Congress whose term covers `now`.
 *
 * Tools use this as the default when a caller does not name a Congress, so
 * bill searches, vote ingest, and monitoring follow the sitting Congress
 * across a January rollover without a code change.
 */
export function currentCongress(now: Date = new Date()): number {
  const year = now.getUTCFullYear();
  const isOddYear = year % 2 === 1;
  const termStartThisYear = Date.UTC(
    year,
    TERM_START_MONTH_INDEX,
    TERM_START_DAY,
    TERM_START_HOUR_UTC,
  );

  let termStartYear: number;
  if (!isOddYear) {
    termStartYear = year - 1;
  } else if (now.getTime() >= termStartThisYear) {
    termStartYear = year;
  } else {
    termStartYear = year - 2;
  }

  return (termStartYear - FIRST_CONGRESS_YEAR_OFFSET) / 2;
}
