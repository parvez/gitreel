import type { ChapterId, Stats } from "../types.js";
import { CHAPTERS } from "./chapters.js";
import type { FontKey } from "./fonts.generated.js";
import { Draw, INK, W, wrap } from "./kit.js";
import { wrapText } from "./text.js";

export const CHAPTER_SECONDS = 6;
const FADE = 0.6;

export interface RenderOptions {
  /** Profile picture as a data: URI; the monogram is used without it. */
  avatar?: string | null;
}

/** One chapter as a still card. */
export function renderChapter(id: ChapterId, s: Stats, opts: RenderOptions = {}): string {
  const d = new Draw(id, null);
  CHAPTERS[id].draw(d, s, { index: null, total: 1, avatar: opts.avatar ?? null });
  return wrap(d.body(), d.fonts, "", `${s.login} on GitHub: ${CHAPTERS[id].name}`);
}

/** The animated story: each chapter fades in over the one before, looping. */
export function renderStory(s: Stats, opts: RenderOptions & { chapters: ChapterId[]; poster: ChapterId }): string {
  const ids = opts.chapters;
  if (ids.length === 1) return renderChapter(ids[0]!, s, opts);
  const n = ids.length;
  const fonts = new Set<FontKey>();
  const groups = ids.map((id, i) => {
    const d = new Draw(id, i * CHAPTER_SECONDS);
    CHAPTERS[id].draw(d, s, { index: i, total: n, avatar: opts.avatar ?? null });
    d.fonts.forEach((f) => fonts.add(f));
    const cls = ["ch", i === 0 ? "first" : "", i === n - 1 ? "last" : "", id === opts.poster ? "poster" : ""].filter(Boolean).join(" ");
    return `<g class="${cls}" style="animation-delay:${i * CHAPTER_SECONDS}s">${d.body()}</g>`;
  });
  return wrap(groups.join(""), fonts, storyCss(n), `${s.login} on GitHub: ${s.title}`);
}

/**
 * The new chapter fades in on top of the old one, which stays solid underneath
 * until covered, so the card never dims mid-change. The last chapter fades out
 * on top of the first, which is already showing.
 */
function storyCss(n: number): string {
  const total = n * CHAPTER_SECONDS;
  const p = (sec: number) => `${((100 * sec) / total).toFixed(3)}%`;
  const hold = p(CHAPTER_SECONDS + FADE);
  const gone = p(CHAPTER_SECONDS + FADE + 0.05);
  return (
    `.rise{transform-box:fill-box;transform-origin:50% 100%}.grow{transform-box:fill-box;transform-origin:0 50%}` +
    `.ch{opacity:0;animation:mid ${total}s infinite both}.ch.first{animation-name:first}.ch.last{animation-name:last}` +
    `.ch .rise{animation:rise ${total}s infinite both}.ch .grow{animation:grow ${total}s infinite both}.ch .pop{animation:pop ${total}s infinite both}` +
    `@keyframes first{0%,${hold}{opacity:1}${gone},100%{opacity:0}}` +
    `@keyframes mid{0%{opacity:0}${p(FADE)},${hold}{opacity:1}${gone},100%{opacity:0}}` +
    `@keyframes last{0%{opacity:0}${p(FADE)},${p(CHAPTER_SECONDS)}{opacity:1}${p(CHAPTER_SECONDS + FADE)},100%{opacity:0}}` +
    `@keyframes rise{0%,${p(0.3)}{transform:scaleY(0)}${p(1.4)},100%{transform:scaleY(1)}}` +
    `@keyframes grow{0%,${p(0.3)}{transform:scaleX(0)}${p(1.4)},100%{transform:scaleX(1)}}` +
    `@keyframes pop{0%,${p(0.2)}{opacity:0}${p(1.0)},100%{opacity:1}}` +
    `@media (prefers-reduced-motion: reduce){.ch,.ch .rise,.ch .grow,.ch .pop{animation:none}.ch{opacity:0}.ch.poster{opacity:1}}`
  );
}

/** A plain card for errors and missing data. Always a valid image. */
export function renderMessage(title: string, detail: string): string {
  const d = new Draw("msg", null);
  d.background([[0, "#2a1aa8"], [0.55, "#120d14"], [1, "#3d1a4a"]], 7);
  d.kicker("gitreel", "#ff6ec7");
  d.text(48, 170, title, { font: "d800", size: 40, spacing: -1, maxWidth: W - 96, minSize: 20 });
  wrapText(detail, "d400", 18, W - 96, 3).forEach((l, k) => d.text(48, 214 + k * 26, l, { font: "d400", size: 18, opacity: 0.85 }));
  d.text(48, 392, "gitreel · story cards for GitHub profiles", { font: "m400", size: 11, fill: INK, opacity: 0.55 });
  return wrap(d.body(), d.fonts, "", `gitreel: ${title}`);
}
