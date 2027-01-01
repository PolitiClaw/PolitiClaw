import { describe, expect, it } from "vitest";

import { currentCongress } from "./congress.js";

describe("currentCongress", () => {
  const cases: Array<{ at: string; want: number; why: string }> = [
    { at: "2023-03-15T12:00:00Z", want: 118, why: "first year of the 118th" },
    { at: "2024-06-01T12:00:00Z", want: 118, why: "second year of the 118th" },
    { at: "2025-01-03T17:00:00Z", want: 119, why: "the 119th term opens at noon Eastern" },
    { at: "2026-12-31T23:59:59Z", want: 119, why: "last full day of 2026" },
    { at: "2027-01-01T00:00:00Z", want: 119, why: "new year, but the 119th term has not ended" },
    { at: "2027-01-03T16:59:59Z", want: 119, why: "one second before noon Eastern on January 3" },
    { at: "2027-01-03T17:00:00Z", want: 120, why: "the 120th term opens at noon Eastern" },
    { at: "2028-07-04T12:00:00Z", want: 120, why: "second year of the 120th" },
    { at: "2029-01-02T12:00:00Z", want: 120, why: "day before the 121st term opens" },
    { at: "2029-01-03T17:00:00Z", want: 121, why: "the 121st term opens" },
  ];

  for (const { at, want, why } of cases) {
    it(`returns ${want} at ${at} (${why})`, () => {
      expect(currentCongress(new Date(at))).toBe(want);
    });
  }
});
