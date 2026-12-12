/** Shared data shapes. */

export const CHAPTER_IDS = ["beginning", "crown-jewel", "languages", "clock", "this-year", "summary"] as const;
export type ChapterId = (typeof CHAPTER_IDS)[number];

export interface RawRepo {
  name: string;
  isFork: boolean;
  stars: number;
  forks: number;
  createdAt: string;
  pushedAt: string;
  language: string | null;
  languages: { name: string; size: number }[];
}

/** What gitreel reads from GitHub for one person. Cached as-is. */
export interface RawData {
  login: string;
  databaseId: number;
  createdAt: string;
  avatarUrl: string;
  /** Owned public repos, forks included (flagged). */
  repos: RawRepo[];
  /** Contributions per calendar year, join year to now. */
  yearTotals: { year: number; total: number }[];
  /** Daily contributions for the last 12 months (GitHub's default calendar). */
  days: { date: string; count: number }[];
  /** authoredDate of recent own commits, with the author's UTC offset. */
  commitTimes: string[];
  /** Newest GitHub account id when fetched, for "earlier than X%". */
  newestId: number | null;
  fetchedAt: string;
}

export interface NamedPct {
  name: string;
  pct: number;
}

/** Everything the cards show, worked out from RawData. */
export interface Stats {
  login: string;
  memberNumber: number;
  joinedAt: string;
  daysOn: number;
  yearsOn: number;
  earlierThanPct: number | null;
  ownCount: number;
  forkedCount: number;
  stars: number;
  forks: number;
  crown: { name: string; stars: number; sharePct: number; createdAt: string; language: string | null } | null;
  top5: { name: string; stars: number }[];
  langsByCode: NamedPct[];
  langsByRepos: NamedPct[];
  clock: { hours: number[]; peakHour: number; label: string; weekendPct: number; sample: number; tzLabel: string } | null;
  thisYear: { year: number; total: number; bestStreak: number; headline: string; byYear: { year: number; total: number }[] };
  title: string;
  tagline: string;
  tiles: { value: string; label: string }[];
  updatedAt: string;
  /** Chapters there is enough data for, in default order. */
  available: ChapterId[];
}
