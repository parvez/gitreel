import { hourLabel, monthDayYear, nf } from "../format.js";
import type { ChapterId, Stats } from "../types.js";
import { Draw, INK } from "./kit.js";
import { fitSize, measure, wrapText } from "./text.js";

export interface ChapterCtx {
  /** Position in the story, or null for a still card. */
  index: number | null;
  total: number;
  avatar: string | null;
}

type Chapter = (d: Draw, s: Stats, c: ChapterCtx) => void;

const updated = (s: Stats) => monthDayYear(s.updatedAt);

const beginning: Chapter = (d, s, c) => {
  const Y = "#ffd23f";
  d.background([[0, "#8b2fc9"], [0.45, "#3b1fd6"], [1, "#2414b8"]], 1);
  d.kicker("The beginning", Y);
  d.text(48, 124, "You joined GitHub as", { font: "d600", size: 26 });
  d.text(46, 212, `#${nf(s.memberNumber)}`, { font: "d800", size: 84, fill: Y, spacing: -2, cls: "pop", maxWidth: 400 });
  d.rich(48, 266, [{ text: monthDayYear(s.joinedAt), font: "d600" }, { text: ` · ${nf(s.daysOn)} days ago.` }], { font: "d400", size: 18, maxWidth: 400 });
  if (s.earlierThanPct !== null) {
    d.rich(48, 296, [{ text: "Earlier than " }, { text: `${s.earlierThanPct}%`, fill: Y, font: "d800" }, { text: " of GitHub today." }], {
      font: "d400",
      size: 18,
      maxWidth: 400,
    });
  }
  // Which of 100 dots (oldest accounts first) this person is, when known.
  const lit = s.earlierThanPct === null ? null : Math.min(99, Math.max(0, Math.floor(100 - s.earlierThanPct)));
  const step = 27;
  for (let k = 0; k < 100; k++) {
    const x = 520 + (k % 10) * step;
    const y = 90 + Math.floor(k / 10) * step;
    if (k === lit) {
      d.add(`<circle cx="${x}" cy="${y}" r="15" fill="${Y}" fill-opacity=".25"/><circle${d.motion("pop")} cx="${x}" cy="${y}" r="10.5" fill="${Y}"/>`);
    } else {
      d.add(`<circle cx="${x}" cy="${y}" r="10.5" fill="${INK}" fill-opacity="${(0.1 + (0.22 * k) / 100).toFixed(3)}"/>`);
    }
  }
  const caption = lit === null ? "All of GitHub in 100 dots." : "All of GitHub in 100 dots, oldest first.";
  d.text(641.5, 366, caption, { font: "m400", size: 11, opacity: 0.7, anchor: "middle" });
  d.footer(s.login, updated(s), INK, Y, c.index, c.total);
};

const crownJewel: Chapter = (d, s, c) => {
  const K = "#1a1203";
  const top = s.crown!;
  d.background([[0, "#ff8a1f"], [0.5, "#ffc23a"], [1, "#e2ad22"]], 2, "#5a3a00");
  d.kicker("The crown jewel", K);
  d.text(48, 124, "People love this one most.", { font: "d600", size: 26, fill: K });
  d.text(46, 196, top.name, { font: "d800", size: 60, fill: K, spacing: -1.5, cls: "pop", maxWidth: 390, minSize: 22 });
  d.star(57, 246, 9, K);
  d.rich(72, 252, [{ text: nf(top.stars), font: "d800" }, { text: ` · ${top.sharePct}% of all your stars.` }], { font: "d400", size: 18, fill: K, maxWidth: 360 });
  const started = top.language ? `Started ${monthDayYear(top.createdAt)}, in ${top.language}.` : `Started ${monthDayYear(top.createdAt)}.`;
  d.text(48, 282, started, { font: "d400", size: 18, fill: K, maxWidth: 390 });
  d.text(470, 74, "YOUR TOP 5", { font: "m600", size: 12, fill: K, spacing: 3.6 });
  const max = s.top5[0]?.stars || 1;
  s.top5.forEach((r, k) => {
    const y = 112 + k * 54;
    const count = nf(r.stars);
    const countW = measure(count, "m400", 12);
    d.text(470, y, r.name, { font: "d600", size: 17, fill: K, maxWidth: 300 - countW, minSize: 12 });
    d.text(778, y, count, { font: "m400", size: 12, fill: K, opacity: 0.8, anchor: "end" });
    d.star(786, y - 4, 6, K, 0.8);
    d.bar(470, y + 12, 322, 10, r.stars / max, K, K, 0.14);
  });
  d.footer(s.login, updated(s), K, K, c.index, c.total);
};

const fmtPct = (p: number) => `${Number.isInteger(p) ? p : p.toFixed(1)}%`;

const languages: Chapter = (d, s, c) => {
  const L = "#c6ff3d";
  d.background([[0, "#2a1aa8"], [0.5, "#0e0d16"], [1, "#2f4416"]], 3);
  d.kicker("The languages", L);
  d.text(48, 136, "Two ways", { font: "d800", size: 46, spacing: -1.5 });
  d.text(48, 184, "to count.", { font: "d800", size: 46, spacing: -1.5 });
  const r0 = s.langsByRepos[0]!;
  const c0 = s.langsByCode[0]!;
  d.rich(48, 240, [{ text: r0.name, fill: L, font: "d800" }, { text: ` leads by repos (${fmtPct(r0.pct)}).` }], { font: "d400", size: 18, maxWidth: 400 });
  d.rich(48, 270, [{ text: c0.name, fill: L, font: "d800" }, { text: ` leads by code (${fmtPct(c0.pct)}).` }], { font: "d400", size: 18, maxWidth: 400 });
  const palette = [L, "#ff6ec7", "#6cf2ff", "#ffd23f"];
  const cols: [string, Stats["langsByCode"]][] = [
    ["BY CODE", s.langsByCode],
    ["BY REPOS", s.langsByRepos],
  ];
  cols.forEach(([title, rows], col) => {
    const x0 = 470 + col * 172;
    d.text(x0, 74, title, { font: "m600", size: 12, opacity: 0.7, spacing: 3.2 });
    rows.slice(0, 4).forEach((row, k) => {
      const y = 114 + k * 60;
      const pct = fmtPct(row.pct);
      d.text(x0, y, row.name, { font: "d600", size: 17, maxWidth: 146 - measure(pct, "m400", 12), minSize: 11 });
      d.text(x0 + 150, y, pct, { font: "m400", size: 12, opacity: 0.75, anchor: "end" });
      d.bar(x0, y + 12, 150, 9, row.pct / 100, palette[k]!, INK, 0.1);
    });
  });
  d.footer(s.login, updated(s), INK, L, c.index, c.total);
};

const clock: Chapter = (d, s, c) => {
  const P = "#ff6ec7";
  const k = s.clock!;
  d.background([[0, "#3d26b0"], [0.55, "#24133f"], [1, "#5a2462"]], 4);
  d.kicker("The clock", P);
  d.text(48, 136, /^[aeiou]/.test(k.label) ? "You're an" : "You're a", { font: "d800", size: 46, spacing: -1.5 });
  d.text(48, 186, `${k.label}.`, { font: "d800", size: 50, fill: P, spacing: -1.5, cls: "pop", maxWidth: 400 });
  d.rich(48, 240, [{ text: "Your commits peak around " }, { text: hourLabel(k.peakHour), fill: P, font: "d800" }, { text: "." }], { font: "d400", size: 18, maxWidth: 400 });
  d.text(48, 270, `${k.weekendPct}% of them land on weekends.`, { font: "d400", size: 18, maxWidth: 400 });
  d.text(48, 326, `From your last ${nf(k.sample)} commits, in ${k.tzLabel}.`, { font: "m400", size: 11, opacity: 0.6, maxWidth: 400, minSize: 9 });
  const cx = 640;
  const cy = 200;
  const r0 = 56;
  const max = Math.max(1, ...k.hours);
  k.hours.forEach((v, h) => {
    const a = ((h / 24) * 360 - 90) * (Math.PI / 180); // midnight at the top
    const len = 8 + 44 * (v / max);
    const x1 = cx + (r0 + 10) * Math.cos(a);
    const y1 = cy + (r0 + 10) * Math.sin(a);
    const x2 = cx + (r0 + 10 + len) * Math.cos(a);
    const y2 = cy + (r0 + 10 + len) * Math.sin(a);
    const peak = h === k.peakHour;
    d.add(
      `<line${d.motion("pop")} x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${peak ? P : INK}" stroke-opacity="${peak ? 1 : 0.35}" stroke-width="${peak ? 9 : 7}" stroke-linecap="round"/>`,
    );
  });
  d.add(`<circle cx="${cx}" cy="${cy}" r="${r0}" fill="none" stroke="${INK}" stroke-opacity=".2"/>`);
  d.text(cx, cy + 6, hourLabel(k.peakHour), { font: "d800", size: 30, anchor: "middle" });
  d.text(cx, cy + 26, "PEAK HOUR", { font: "m400", size: 10, opacity: 0.7, anchor: "middle", spacing: 3 });
  const marks: [string, number, number][] = [
    ["12 AM", 0, -132],
    ["6 AM", 140, 4],
    ["12 PM", 0, 142],
    ["6 PM", -140, 4],
  ];
  for (const [label, dx, dy] of marks) d.text(cx + dx, cy + dy, label, { font: "m400", size: 11, opacity: 0.6, anchor: "middle" });
  d.footer(s.login, updated(s), INK, P, c.index, c.total);
};

const thisYear: Chapter = (d, s, c) => {
  const P = "#ff6ec7";
  const y = s.thisYear;
  d.background([[0, "#8a1f6b"], [0.5, "#140d16"], [1, "#25361b"]], 5);
  d.kicker(`This year · ${y.year}`, P);
  d.text(48, 136, y.headline, { font: "d800", size: 46, spacing: -1.5, maxWidth: 400, minSize: 24 });
  const big = nf(y.total);
  const size = fitSize(big, "d800", 96, 240, -3, 40);
  d.text(46, 236, big, { font: "d800", size, fill: P, spacing: -3, cls: "pop" });
  const w = measure(big, "d800", size, -3);
  d.text(58 + w, 206, y.total === 1 ? "contribution" : "contributions", { font: "d600", size: 20 });
  d.text(58 + w, 232, "so far this year", { font: "d400", size: 18, opacity: 0.8 });
  if (y.bestStreak > 0) {
    const days = `${y.bestStreak} ${y.bestStreak === 1 ? "day" : "days"}`;
    d.rich(48, 286, [{ text: "Best streak: " }, { text: days, fill: P, font: "d800" }, { text: "." }], { font: "d400", size: 18 });
  } else {
    d.text(48, 286, "No streak yet. Plenty of year left.", { font: "d400", size: 18 });
  }
  const years = y.byYear;
  const max = Math.max(1, ...years.map((v) => v.total));
  const bw = Math.min(330 / years.length, 48);
  const x0 = 796 - bw * years.length;
  years.forEach((v, k) => {
    const h = 6 + (210 * v.total) / max;
    const last = k === years.length - 1;
    d.add(
      `<rect${d.motion("rise")} x="${(x0 + k * bw).toFixed(1)}" y="${(320 - h).toFixed(1)}" width="${(bw - 5).toFixed(1)}" height="${h.toFixed(1)}" rx="3" fill="${last ? P : INK}" fill-opacity="${last ? 1 : (0.18 + (0.4 * v.total) / max).toFixed(2)}"/>`,
    );
  });
  d.add(`<line x1="466" y1="322" x2="796" y2="322" stroke="${INK}" stroke-opacity=".2"/>`);
  if (years.length > 1) d.text(x0, 342, String(years[0]!.year), { font: "m400", size: 11, opacity: 0.6 });
  d.text(796, 342, String(years[years.length - 1]!.year), { font: "m400", size: 11, fill: P, anchor: "end" });
  d.text(631, 74, "CONTRIBUTIONS BY YEAR", { font: "m600", size: 12, opacity: 0.7, anchor: "middle", spacing: 3.2 });
  d.footer(s.login, updated(s), INK, P, c.index, c.total);
};

const summary: Chapter = (d, s, c) => {
  const P = "#ff6ec7";
  d.background([[0, "#8a1f6b"], [0.48, "#120d14"], [1, "#26381c"]], 6);
  d.kicker(`${s.login} on GitHub`, INK);
  if (c.avatar) d.avatar(48, 118, 92, c.avatar, P);
  else d.monogram(48, 118, 92, s.login[0]!.toUpperCase(), P, s.memberNumber);
  d.text(160, 142, `@${s.login} is`, { font: "m400", size: 15, opacity: 0.85, maxWidth: 270 });
  const words = s.title.split(" ");
  const lines = words.length > 2 ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")] : [s.title];
  lines.forEach((l, k) => d.text(158, 182 + k * 40, l, { font: "d800", size: 40, fill: P, spacing: -1.5, cls: "pop", maxWidth: 276, minSize: 20 }));
  wrapText(s.tagline, "d400", 18, 380, 2).forEach((l, k) => d.text(48, 290 + k * 24, l, { font: "d400", size: 18, opacity: 0.92 }));
  s.tiles.slice(0, 6).forEach((t, k) => {
    const x = 446 + (k % 3) * 120;
    const y = 106 + Math.floor(k / 3) * 116;
    d.add(`<rect${d.motion("pop")} x="${x}" y="${y}" width="110" height="104" rx="18" fill="${INK}" fill-opacity=".06" stroke="${INK}" stroke-opacity=".16"/>`);
    d.text(x + 14, y + 52, t.value, { font: "d800", size: 30, spacing: -1, maxWidth: 88, minSize: 14 });
    d.text(x + 14, y + 82, t.label.toUpperCase(), { font: "m400", size: 9.5, opacity: 0.62, spacing: 1.4, maxWidth: 88, minSize: 7 });
  });
  d.footer(s.login, updated(s), INK, P, c.index, c.total);
};

export const CHAPTERS: Record<ChapterId, { name: string; draw: Chapter }> = {
  beginning: { name: "the beginning", draw: beginning },
  "crown-jewel": { name: "the crown jewel", draw: crownJewel },
  languages: { name: "the languages", draw: languages },
  clock: { name: "the clock", draw: clock },
  "this-year": { name: "this year", draw: thisYear },
  summary: { name: "summary", draw: summary },
};
