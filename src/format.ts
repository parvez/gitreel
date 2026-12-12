/** Small formatting helpers shared by compute() and the renderers. */

const NUM = new Intl.NumberFormat("en-US");
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** 126749 → "126,749" */
export function nf(n: number): string {
  return NUM.format(Math.round(n));
}

/** 291 → "291", 1234 → "1.2k", 1500000 → "1.5M" */
export function compact(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return trim(n / 1e6) + "M";
  if (a >= 1e3) return trim(n / 1e3) + "k";
  return nf(n);
}

function trim(x: number): string {
  return x.toFixed(1).replace(/\.0$/, "");
}

/** ISO time → "Sep 14, 2009", read in UTC. */
export function monthDayYear(iso: string): string {
  const d = new Date(iso);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

/** 0 → "12 AM", 15 → "3 PM" */
export function hourLabel(h: number): string {
  const hour = ((h % 24) + 24) % 24;
  const twelve = hour % 12 === 0 ? 12 : hour % 12;
  return `${twelve} ${hour < 12 ? "AM" : "PM"}`;
}

/** plural(2, "repo") → "2 repos" */
export function plural(n: number, word: string): string {
  return `${nf(n)} ${word}${n === 1 ? "" : "s"}`;
}
