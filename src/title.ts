import { compact, nf } from "./format.js";

/**
 * The coder title ("The Restless Veteran").
 *
 * The scoring rules (which core and which word win, and when) come from
 * GitHub Unwrapped by Nikhil Singh (MIT licence, see THIRD_PARTY_NOTICES.md).
 * The taglines are gitreel's own.
 */

export interface TitleInputs {
  yearsOn: number;
  daysOn: number;
  ownCount: number;
  forkedCount: number;
  stars: number;
  /** Own repos last pushed within a day of being created (older than 60 days). */
  oneDay: number;
  /** Share of own repos with no push for two years, 0–100. */
  deadPct: number;
  /** Distinct primary languages across own repos. */
  langCount: number;
  topLang: { name: string; pct: number } | null;
  /** Last 12 months of contributions, or null if there were none. */
  year: { total: number; longest: number; off: number; bestDay: number; weekendPct: number } | null;
}

type Core = [name: string, tagline: string, score: number, trait: string];
type Word = [word: string, score: number, trait: string];

export function coderTitle(s: TitleInputs): { title: string; tagline: string } {
  const years = Math.floor(s.yearsOn);
  const share = s.ownCount ? s.oneDay / s.ownCount : 0;
  const lang = s.topLang;
  const y = s.year;

  const cores: Core[] = [
    ["Quiet Builder", "Steady work, no fanfare. It adds up.", 0.3, ""],
    ["Polyglot", `${s.langCount} languages so far, and the right tool every time.`, s.langCount >= 6 ? 0.4 + s.langCount / 20 : 0, "langs"],
    ["Specialist", `${lang?.name} through and through.`, s.ownCount >= 6 && lang && lang.pct >= 70 ? 0.45 + lang.pct / 250 : 0, "lang"],
    ["Marathoner", `${y?.longest} days straight without a gap.`, y && y.longest >= 21 ? 0.5 + y.longest / 120 : 0, "streak"],
    ["Star Maker", `${compact(s.stars)} stars from people who liked what they found.`, s.stars >= 300 ? 0.6 + Math.log10(s.stars) / 10 : 0, "stars"],
    ["Idea Machine", "Starts things fast and keeps the sparks coming.", s.ownCount >= 12 && share >= 0.3 ? 0.45 + share / 2 : 0, "restless"],
    ["Archaeologist", "A long trail of past projects, each a snapshot of its time.", s.ownCount >= 8 && s.deadPct >= 55 ? 0.4 + s.deadPct / 250 : 0, "old"],
    ["Weekend Warrior", "Saturdays and Sundays are for shipping.", y && y.weekendPct >= 38 ? 0.5 + y.weekendPct / 200 : 0, "weekend"],
    ["Machine", `${nf(y?.total ?? 0)} contributions in twelve months. Unstoppable.`, y && y.total >= 2500 ? 0.75 + y.total / 20000 : 0, "volume"],
    ["Collector", `${nf(s.forkedCount)} forks saved for later. Good taste in code.`, s.forkedCount >= 20 && s.forkedCount > s.ownCount ? 0.6 : 0, "forks"],
    ["Veteran", `${years} years on GitHub, and still shipping.`, years >= 12 ? 0.5 + years / 60 : 0, "years"],
    ["Sprinter", `${nf(y?.bestDay ?? 0)} contributions in one day, then back to normal.`, y && y.bestDay >= 60 && y.longest < 14 ? 0.62 : 0, "burst"],
    ["Newcomer", "Just getting started. Watch this space.", s.daysOn < 200 ? 0.9 : 0, "new"],
  ];
  const [core, tagline, , coreTrait] = [...cores].sort((a, b) => b[2] - a[2])[0]!;

  const words: Word[] = [
    ["Legendary", s.stars >= 5000 ? 1 : 0, "stars"],
    ["Daily", y && y.off <= 60 ? 0.7 : 0, "streak"],
    ["Relentless", y && y.longest >= 30 ? 0.5 + y.longest / 300 : 0, "streak"],
    ["Prolific", s.ownCount >= 40 ? 0.5 + s.ownCount / 1000 : 0, "volume2"],
    ["Veteran", years >= 10 ? 0.52 : 0, "years"],
    ["Weekend", y && y.weekendPct >= 38 ? 0.5 : 0, "weekend"],
    ["Restless", s.ownCount >= 12 && share >= 0.3 ? 0.48 : 0, "restless"],
    ["Rising", s.stars >= 50 && s.stars < 5000 ? 0.46 : 0, "stars"],
    ["Multilingual", s.langCount >= 6 ? 0.45 : 0, "langs"],
    ["Nostalgic", s.ownCount >= 8 && s.deadPct >= 70 ? 0.44 : 0, "old"],
    ["Fresh", s.daysOn < 365 ? 0.5 : 0, "new"],
    [lang && /^[\w+#.]{1,10}$/.test(lang.name) ? lang.name : "", lang ? 0.4 : 0, "langs"],
  ];
  const word = words.filter((w) => w[0] && w[1] > 0 && w[2] !== coreTrait).sort((a, b) => b[1] - a[1])[0];
  return { title: `The ${word ? word[0] + " " : ""}${core}`, tagline };
}
