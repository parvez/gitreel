import { compact, hourLabel, nf } from "./format.js";
import { coderTitle } from "./title.js";
import type { ChapterId, NamedPct, RawData, RawRepo, Stats } from "./types.js";

const DAY = 86_400_000;
const MIN_CLOCK_COMMITS = 20;

export interface ComputeOptions {
  now: Date;
  /** IANA time zone for the clock; invalid zones are ignored. */
  tz: string | null;
}

export function compute(raw: RawData, opts: ComputeOptions): Stats {
  const now = opts.now.getTime();
  const age = (iso: string) => (now - new Date(iso).getTime()) / DAY;
  const daysOn = Math.max(0, Math.floor(age(raw.createdAt)));
  const yearsOn = daysOn / 365.25;

  const own = raw.repos.filter((r) => !r.isFork);
  const stars = sum(own, (r) => r.stars);
  const forks = sum(own, (r) => r.forks);

  const starred = own.filter((r) => r.stars > 0).sort((a, b) => b.stars - a.stars || a.name.localeCompare(b.name));
  const top = starred[0];
  const crown = top
    ? { name: top.name, stars: top.stars, sharePct: Math.round((top.stars / stars) * 100), createdAt: top.createdAt, language: top.language }
    : null;

  const repoLangs = tally(own.map((r) => r.language).filter((l): l is string => !!l));
  const repoLangTotal = sum(repoLangs, (l) => l[1]);
  const langsByRepos: NamedPct[] = repoLangs.slice(0, 4).map(([name, n]) => ({ name, pct: Math.round((n / repoLangTotal) * 100) }));

  const codeSizes = new Map<string, number>();
  for (const r of own) for (const l of r.languages) codeSizes.set(l.name, (codeSizes.get(l.name) ?? 0) + l.size);
  const codeTotal = [...codeSizes.values()].reduce((a, b) => a + b, 0);
  const langsByCode: NamedPct[] = [...codeSizes]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([name, size]) => ({ name, pct: Math.round((size / codeTotal) * 1000) / 10 }))
    .filter((l) => l.pct >= 0.1)
    .slice(0, 4);

  const clock = buildClock(raw.commitTimes, validZone(opts.tz));
  const thisYear = buildThisYear(raw, opts.now);
  const titleYear = rollingYear(raw.days, opts.now);

  const { title, tagline } = coderTitle({
    yearsOn,
    daysOn,
    ownCount: own.length,
    forkedCount: raw.repos.length - own.length,
    stars,
    oneDay: own.filter((r) => new Date(r.pushedAt).getTime() - new Date(r.createdAt).getTime() < DAY && age(r.createdAt) > 60).length,
    deadPct: own.length ? (own.filter((r) => age(r.pushedAt) > 730).length / own.length) * 100 : 0,
    langCount: repoLangs.length,
    topLang: repoLangs[0] ? { name: repoLangs[0][0], pct: (repoLangs[0][1] / repoLangTotal) * 100 } : null,
    year: titleYear,
  });

  const earlierThanPct =
    raw.newestId && raw.newestId > raw.databaseId ? Math.min(99.99, Math.floor((1 - raw.databaseId / raw.newestId) * 10000) / 100) : null;

  const tiles = buildTiles({ yearsOn, daysOn, own, stars, forks, thisYear, langsByRepos, clock, raw });

  const available: ChapterId[] = ["beginning"];
  if (crown) available.push("crown-jewel");
  if (langsByRepos.length && langsByCode.length) available.push("languages");
  if (clock) available.push("clock");
  available.push("this-year", "summary");

  return {
    login: raw.login,
    memberNumber: raw.databaseId,
    joinedAt: raw.createdAt,
    daysOn,
    yearsOn,
    earlierThanPct,
    ownCount: own.length,
    forkedCount: raw.repos.length - own.length,
    stars,
    forks,
    crown,
    top5: starred.slice(0, 5).map((r) => ({ name: r.name, stars: r.stars })),
    langsByCode,
    langsByRepos,
    clock,
    thisYear,
    title,
    tagline,
    tiles,
    updatedAt: raw.fetchedAt,
    available,
  };
}

function sum<T>(xs: T[], f: (x: T) => number): number {
  return xs.reduce((a, x) => a + f(x), 0);
}

/** Counts, most common first (ties alphabetical). */
function tally(xs: string[]): [string, number][] {
  const m = new Map<string, number>();
  for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function validZone(tz: string | null): string | null {
  if (!tz) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return null;
  }
}

const OFFSET_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):\d{2}(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?$/;

/** Local hour (0–23) and weekday (0 = Sunday) of a commit. */
function localTime(iso: string, tz: string | null): { hour: number; weekday: number } | null {
  if (tz) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23", weekday: "short" }).formatToParts(d);
    const hour = Number(parts.find((p) => p.type === "hour")?.value);
    const weekday = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.find((p) => p.type === "weekday")?.value ?? "");
    return Number.isFinite(hour) && weekday >= 0 ? { hour: hour % 24, weekday } : null;
  }
  const m = OFFSET_TIME.exec(iso);
  if (!m) return null;
  const weekday = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return { hour: Number(m[4]), weekday };
}

function clockLabel(h: number): string {
  if (h >= 22 || h < 5) return "night owl";
  if (h < 10) return "early bird";
  if (h < 18) return "daylight coder";
  return "evening coder";
}

function buildClock(times: string[], tz: string | null): Stats["clock"] {
  const hours = Array<number>(24).fill(0);
  let sample = 0;
  let weekend = 0;
  for (const t of times) {
    const lt = localTime(t, tz);
    if (!lt) continue;
    hours[lt.hour]! += 1;
    sample += 1;
    if (lt.weekday === 0 || lt.weekday === 6) weekend += 1;
  }
  if (sample < MIN_CLOCK_COMMITS) return null;
  const peakHour = hours.indexOf(Math.max(...hours));
  const city = tz ? tz.split("/").pop()!.replace(/_/g, " ") : null;
  return {
    hours,
    peakHour,
    label: clockLabel(peakHour),
    weekendPct: Math.round((weekend / sample) * 100),
    sample,
    tzLabel: city ? `${city} time` : "each commit's local time",
  };
}

function longestRun(days: { count: number }[]): number {
  let run = 0;
  let best = 0;
  for (const d of days) {
    run = d.count > 0 ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

function todayIso(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function buildThisYear(raw: RawData, now: Date): Stats["thisYear"] {
  const year = now.getUTCFullYear();
  const today = todayIso(now);
  const days = raw.days.filter((d) => d.date >= `${year}-01-01` && d.date <= today);
  const byYear = [...raw.yearTotals].sort((a, b) => a.year - b.year);
  const listed = byYear.find((y) => y.year === year);
  const total = listed ? listed.total : sum(days, (d) => d.count);
  if (!listed) byYear.push({ year, total });

  let headline = "Still shipping.";
  const others = byYear.filter((y) => y.year !== year);
  const biggest = total > 0 && others.every((y) => total > y.total);
  const prev = byYear.filter((y) => y.year >= year - 3 && y.year < year);
  const prevAvg = prev.length ? sum(prev, (y) => y.total) / prev.length : 0;
  if (total === 0) headline = "A quiet year.";
  else if (biggest && prev.length >= 2 && total >= 3 * prevAvg) headline = "The comeback.";
  else if (biggest) headline = "Your biggest year yet.";

  return { year, total, bestStreak: longestRun(days), headline, byYear };
}

/** The last-12-months figures the coder title uses, or null with no contributions. */
function rollingYear(all: RawData["days"], now: Date) {
  const today = todayIso(now);
  const days = all.filter((d) => d.date <= today);
  const total = sum(days, (d) => d.count);
  if (total === 0) return null;
  let weekend = 0;
  for (const d of days) {
    const wd = new Date(`${d.date}T00:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) weekend += d.count;
  }
  return {
    total,
    longest: longestRun(days),
    off: days.filter((d) => d.count === 0).length,
    bestDay: Math.max(...days.map((d) => d.count)),
    weekendPct: (weekend / total) * 100,
  };
}

function buildTiles(x: {
  yearsOn: number;
  daysOn: number;
  own: RawRepo[];
  stars: number;
  forks: number;
  thisYear: Stats["thisYear"];
  langsByRepos: NamedPct[];
  clock: Stats["clock"];
  raw: RawData;
}): Stats["tiles"] {
  const tiles: Stats["tiles"] = [
    { value: x.yearsOn >= 1 ? `${x.yearsOn.toFixed(1)} yrs` : `${nf(x.daysOn)} days`, label: "On GitHub" },
    { value: nf(x.own.length), label: "Repos built" },
    { value: compact(x.stars), label: "Stars" },
    { value: compact(x.forks), label: "Forks" },
  ];
  if (x.thisYear.total > 0) {
    const n = x.thisYear.bestStreak;
    tiles.push({ value: compact(x.thisYear.total), label: "This year" }, { value: `${n} ${n === 1 ? "day" : "days"}`, label: "Best streak" });
    return tiles;
  }
  const spare: Stats["tiles"] = [];
  if (x.langsByRepos[0]) spare.push({ value: x.langsByRepos[0].name, label: "Top language" });
  if (x.clock) spare.push({ value: hourLabel(x.clock.peakHour), label: "Peak hour" });
  spare.push({ value: `#${nf(x.raw.databaseId)}`, label: "Member" });
  spare.push({ value: String(new Date(x.raw.createdAt).getUTCFullYear()), label: "Joined" });
  return [...tiles, ...spare.slice(0, 2)];
}
