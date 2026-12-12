import { describe, expect, it } from "vitest";
import { compute } from "../src/compute.js";
import type { RawData } from "../src/types.js";
import parvez from "./fixtures/raw-parvez.json" with { type: "json" };
import newbie from "./fixtures/raw-new.json" with { type: "json" };

const now = new Date("2026-12-12T12:00:00Z");
const P = parvez as RawData;
const N = newbie as RawData;

function withRaw(over: Partial<RawData>): RawData {
  return { ...structuredClone(P), ...over };
}

describe("compute: the beginning", () => {
  const s = compute(P, { now, tz: null });
  it("keeps the member number and join date", () => {
    expect(s.memberNumber).toBe(126749);
    expect(s.joinedAt).toBe("2009-09-14T18:00:00Z");
    expect(s.daysOn).toBe(6297);
  });
  it("works out how early they joined, rounded down to 2 decimals", () => {
    expect(s.earlierThanPct).toBe(99.95);
  });
  it("leaves out the earlier-than figure without a newest id", () => {
    expect(compute(withRaw({ newestId: null }), { now, tz: null }).earlierThanPct).toBeNull();
  });
});

describe("compute: repos and languages", () => {
  const s = compute(P, { now, tz: null });
  it("counts own repos, forks and stars", () => {
    expect(s.ownCount).toBe(14);
    expect(s.forkedCount).toBe(10);
    expect(s.stars).toBe(291);
    expect(s.forks).toBe(47);
  });
  it("finds the crown jewel and the top 5", () => {
    expect(s.crown).toMatchObject({ name: "network_scanner", stars: 215, sharePct: 74, language: "Python" });
    expect(s.top5.map((r) => r.stars)).toEqual([215, 54, 6, 5, 3]);
  });
  it("ranks languages by repos and by code", () => {
    expect(s.langsByRepos[0]).toEqual({ name: "JavaScript", pct: 50 });
    expect(s.langsByCode[0]!.name).toBe("Python");
    expect(s.langsByRepos.length).toBeLessThanOrEqual(4);
    const sum = s.langsByCode.reduce((a, l) => a + l.pct, 0);
    expect(sum).toBeLessThanOrEqual(100.5);
  });
});

describe("compute: the clock", () => {
  it("reads each commit's own offset", () => {
    const times = Array.from({ length: 20 }, () => "2026-01-01T00:30:00-08:00");
    const s = compute(withRaw({ commitTimes: times }), { now, tz: null });
    expect(s.clock!.peakHour).toBe(0);
    expect(s.clock!.label).toBe("night owl");
    expect(s.clock!.sample).toBe(20);
  });
  it("converts every commit to the given time zone", () => {
    const times = Array.from({ length: 20 }, () => "2026-01-01T08:30:00Z");
    const s = compute(withRaw({ commitTimes: times }), { now, tz: "America/Los_Angeles" });
    expect(s.clock!.peakHour).toBe(0);
    expect(s.clock!.tzLabel).toBe("Los Angeles time");
  });
  it("ignores a time zone that doesn't exist", () => {
    const times = Array.from({ length: 20 }, () => "2026-01-01T15:00:00+00:00");
    const s = compute(withRaw({ commitTimes: times }), { now, tz: "Mars/Base" });
    expect(s.clock!.peakHour).toBe(15);
    expect(s.clock!.label).toBe("daylight coder");
  });
  it("counts weekend commits in local time", () => {
    // 2026-01-03 is a Saturday in UTC-8 but already Sunday in UTC for 20:00.
    const times = [
      ...Array.from({ length: 10 }, () => "2026-01-03T20:00:00-08:00"),
      ...Array.from({ length: 10 }, () => "2026-01-05T20:00:00-08:00"),
    ];
    const s = compute(withRaw({ commitTimes: times }), { now, tz: null });
    expect(s.clock!.weekendPct).toBe(50);
    expect(s.clock!.label).toBe("evening coder");
  });
  it("needs at least 20 commits", () => {
    const s = compute(withRaw({ commitTimes: P.commitTimes.slice(0, 19) }), { now, tz: null });
    expect(s.clock).toBeNull();
    expect(s.available).not.toContain("clock");
  });
});

describe("compute: this year", () => {
  it("totals the year and finds the best streak", () => {
    const s = compute(P, { now, tz: null });
    expect(s.thisYear.year).toBe(2026);
    expect(s.thisYear.total).toBe(26);
    expect(s.thisYear.bestStreak).toBe(5);
    expect(s.thisYear.byYear[0]).toEqual({ year: 2009, total: 4 });
  });
  it("calls a big jump the comeback", () => {
    expect(compute(P, { now, tz: null }).thisYear.headline).toBe("The comeback.");
  });
  it("calls a record year without a jump the biggest year", () => {
    const totals = P.yearTotals.map((y) => (y.year >= 2023 ? { ...y, total: y.year === 2026 ? 30 : 15 } : y));
    expect(compute(withRaw({ yearTotals: totals }), { now, tz: null }).thisYear.headline).toBe("Your biggest year yet.");
  });
  it("says still shipping otherwise", () => {
    const totals = P.yearTotals.map((y) => (y.year === 2017 ? { ...y, total: 90 } : y));
    expect(compute(withRaw({ yearTotals: totals }), { now, tz: null }).thisYear.headline).toBe("Still shipping.");
  });
  it("says a quiet year when there is nothing", () => {
    expect(compute(N, { now, tz: null }).thisYear.headline).toBe("A quiet year.");
  });
});

describe("compute: summary", () => {
  it("gives a title, tagline and six tiles", () => {
    const s = compute(P, { now, tz: null });
    expect(s.title).toBe("The Restless Veteran");
    expect(s.tiles).toHaveLength(6);
    expect(s.tiles.map((t) => t.label)).toEqual(["On GitHub", "Repos built", "Stars", "Forks", "This year", "Best streak"]);
    expect(s.tiles[0]!.value).toBe("17.2 yrs");
    expect(s.tiles[5]!.value).toBe("5 days");
  });
  it("replaces empty contribution tiles", () => {
    const s = compute(N, { now, tz: null });
    expect(s.tiles).toHaveLength(6);
    expect(s.tiles.map((t) => t.label)).not.toContain("This year");
    expect(s.tiles[0]!.value).toBe("41 days");
  });
});

describe("compute: a brand-new account", () => {
  const s = compute(N, { now, tz: null });
  it("shows only the chapters it has data for", () => {
    expect(s.available).toEqual(["beginning", "this-year", "summary"]);
    expect(s.crown).toBeNull();
    expect(s.top5).toEqual([]);
    expect(s.langsByRepos).toEqual([]);
  });
  it("is still a newcomer with a title", () => {
    expect(s.title).toMatch(/Newcomer$/);
  });
});
