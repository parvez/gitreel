import { FONTS, type FontKey } from "./fonts.generated.js";

const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

/** Escape text for use inside SVG/XML text or attribute values. */
export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ENTITIES[c]!);
}

/** Width of `s` in pixels, from the font's advance widths (kerning ignored). */
export function measure(s: string, font: FontKey, size: number, spacing = 0): number {
  const f = FONTS[font];
  const chars = [...s];
  if (chars.length === 0) return 0;
  let units = 0;
  for (const c of chars) units += f.adv[c] ?? f.fallbackAdv;
  return (units * size) / f.upm + spacing * (chars.length - 1);
}

/** Largest whole font size, from maxSize down to minSize, at which `s` fits. */
export function fitSize(s: string, font: FontKey, maxSize: number, maxWidth: number, spacing = 0, minSize = 12): number {
  let size = maxSize;
  while (size > minSize && measure(s, font, size, spacing) > maxWidth) size -= 1;
  return size;
}

/** Shrink `s` to fit; if it still doesn't fit at minSize, cut it and add an ellipsis. */
export function fitText(
  s: string,
  font: FontKey,
  maxSize: number,
  maxWidth: number,
  spacing = 0,
  minSize = 12,
): { text: string; size: number } {
  const size = fitSize(s, font, maxSize, maxWidth, spacing, minSize);
  if (measure(s, font, size, spacing) <= maxWidth) return { text: s, size };
  const chars = [...s];
  while (chars.length > 0 && measure(chars.join("") + "…", font, size, spacing) > maxWidth) chars.pop();
  return { text: chars.join("") + "…", size };
}

/** Greedy word wrap into at most maxLines lines; the last line is cut with "…" if needed. */
export function wrapText(s: string, font: FontKey, size: number, maxWidth: number, maxLines: number, spacing = 0): string[] {
  const words = s.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]!;
    if (measure(next, font, size, spacing) <= maxWidth || !line) {
      line = next;
      continue;
    }
    lines.push(line);
    line = words[i]!;
    if (lines.length === maxLines - 1) {
      line = words.slice(i).join(" ");
      break;
    }
  }
  if (line) lines.push(line);
  return lines.map((l) => (measure(l, font, size, spacing) <= maxWidth ? l : fitText(l, font, size, maxWidth, spacing, size).text));
}
