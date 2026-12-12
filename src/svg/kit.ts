import { FONTS, type FontKey } from "./fonts.generated.js";
import { esc, fitText, measure } from "./text.js";

export const W = 840;
export const H = 420;
export const INK = "#f5f2ea";

type Anchor = "start" | "middle" | "end";
type Motion = "pop" | "grow" | "rise";

export interface TextOpts {
  font: FontKey;
  size: number;
  fill?: string;
  opacity?: number;
  anchor?: Anchor;
  spacing?: number;
  cls?: Motion;
  /** Shrink (then cut with "…") to fit this width. */
  maxWidth?: number;
  minSize?: number;
}

export interface Span {
  text: string;
  fill?: string;
  font?: FontKey;
}

const n1 = (x: number) => (Math.round(x * 10) / 10).toString();

/** Small deterministic random numbers, so a card looks the same every time. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects one chapter's SVG and remembers which fonts it used. */
export class Draw {
  readonly fonts = new Set<FontKey>();
  private readonly parts: string[] = [];

  /**
   * @param id      prefix for this chapter's element ids (unique within a story)
   * @param delay   animation delay in seconds for this chapter in a story, or null for a still card
   */
  constructor(readonly id: string, readonly delay: number | null) {}

  add(svg: string): this {
    this.parts.push(svg);
    return this;
  }

  body(): string {
    return this.parts.join("");
  }

  /** class and delay attributes for an animated element. */
  motion(cls?: Motion): string {
    if (!cls) return "";
    return this.delay === null ? ` class="${cls}"` : ` class="${cls}" style="animation-delay:${this.delay}s"`;
  }

  text(x: number, y: number, s: string, o: TextOpts): this {
    let size = o.size;
    let str = s;
    if (o.maxWidth !== undefined) {
      const fit = fitText(s, o.font, o.size, o.maxWidth, o.spacing ?? 0, o.minSize ?? 12);
      size = fit.size;
      str = fit.text;
    }
    const f = FONTS[o.font];
    this.fonts.add(o.font);
    const attrs = [`x="${n1(x)}"`, `y="${n1(y)}"`, `font-family="${f.family}"`, `font-weight="${f.weight}"`, `font-size="${n1(size)}"`, `fill="${o.fill ?? INK}"`];
    if (o.opacity !== undefined && o.opacity !== 1) attrs.push(`fill-opacity="${o.opacity}"`);
    if (o.anchor && o.anchor !== "start") attrs.push(`text-anchor="${o.anchor}"`);
    if (o.spacing) attrs.push(`letter-spacing="${o.spacing}"`);
    return this.add(`<text ${attrs.join(" ")}${this.motion(o.cls)}>${esc(str)}</text>`);
  }

  /** One line with highlighted parts; shrinks as a whole to fit maxWidth. */
  rich(x: number, y: number, spans: Span[], o: { font: FontKey; size: number; fill?: string; maxWidth?: number; minSize?: number }): this {
    let size = o.size;
    const width = (sz: number) => spans.reduce((a, p) => a + measure(p.text, p.font ?? o.font, sz), 0);
    if (o.maxWidth !== undefined) while (size > (o.minSize ?? 12) && width(size) > o.maxWidth) size -= 1;
    const base = FONTS[o.font];
    this.fonts.add(o.font);
    const inner = spans
      .map((p) => {
        const a: string[] = [];
        if (p.fill) a.push(`fill="${p.fill}"`);
        if (p.font && p.font !== o.font) {
          this.fonts.add(p.font);
          a.push(`font-weight="${FONTS[p.font].weight}"`);
          if (FONTS[p.font].family !== base.family) a.push(`font-family="${FONTS[p.font].family}"`);
        }
        return `<tspan${a.length ? " " + a.join(" ") : ""}>${esc(p.text)}</tspan>`;
      })
      .join("");
    return this.add(
      `<text x="${n1(x)}" y="${n1(y)}" font-family="${base.family}" font-weight="${base.weight}" font-size="${n1(size)}" fill="${o.fill ?? INK}">${inner}</text>`,
    );
  }

  /** A five-point star centred on (cx, cy); the fonts have no star character. */
  star(cx: number, cy: number, r: number, fill: string, opacity = 1): this {
    const pts: string[] = [];
    for (let k = 0; k < 10; k++) {
      const rad = k % 2 === 0 ? r : r * 0.45;
      const a = (Math.PI / 5) * k - Math.PI / 2;
      pts.push(`${n1(cx + rad * Math.cos(a))},${n1(cy + rad * Math.sin(a))}`);
    }
    const op = opacity === 1 ? "" : ` fill-opacity="${opacity}"`;
    return this.add(`<polygon points="${pts.join(" ")}" fill="${fill}"${op}/>`);
  }

  background(stops: [number, string][], seed: number, ink = "#ffffff"): this {
    const rnd = rng(seed);
    const g = stops.map(([o, c]) => `<stop offset="${o}" stop-color="${c}"/>`).join("");
    const squares: string[] = [];
    const ops = [0.03, 0.05, 0.08, 0.11];
    for (let i = 0; i < 170; i++) {
      const col = Math.floor(rnd() * 60);
      const row = Math.floor(rnd() * 30);
      const keep = rnd();
      const op = ops[Math.floor(rnd() * ops.length)];
      // Denser near the top-left and bottom-right, like a scattered pixel field.
      if (keep < 0.5 && !((col < 22 && row < 9) || (col > 40 && row > 20))) continue;
      squares.push(`<rect x="${col * 14 + 2}" y="${row * 14 + 2}" width="10" height="10" rx="2" fill="${ink}" fill-opacity="${op}"/>`);
    }
    return this.add(
      `<defs><linearGradient id="${this.id}-bg" x1="0" y1="0" x2="1" y2=".6">${g}</linearGradient>` +
        `<pattern id="${this.id}-px" width="14" height="14" patternUnits="userSpaceOnUse"><rect x="2" y="2" width="10" height="10" rx="2" fill="${ink}" fill-opacity=".025"/></pattern></defs>` +
        `<rect width="${W}" height="${H}" fill="url(#${this.id}-bg)"/><rect width="${W}" height="${H}" fill="url(#${this.id}-px)"/>` +
        squares.join(""),
    );
  }

  kicker(s: string, fill: string): this {
    return this.text(48, 74, s.toUpperCase(), { font: "m600", size: 12, fill, spacing: 3.6, maxWidth: 380, minSize: 9 });
  }

  /**
   * Footer: @login, "updated …", and progress dots when part of a story.
   * @param index this chapter's position, or null for a still card
   */
  footer(login: string, updated: string, ink: string, accent: string, index: number | null, total: number): this {
    this.text(48, 392, `@${login}`, { font: "m400", size: 11, fill: ink, opacity: 0.6, maxWidth: 300 });
    if (index === null) {
      return this.text(W - 48, 392, `updated ${updated}`, { font: "m400", size: 11, fill: ink, opacity: 0.5, anchor: "end" });
    }
    this.text(W - 48 - total * 22 - 16, 392, `updated ${updated}`, { font: "m400", size: 11, fill: ink, opacity: 0.5, anchor: "end" });
    for (let i = 0; i < total; i++) {
      const x = W - 48 - (total - i) * 22;
      const on = i === index;
      this.add(`<rect x="${x}" y="386" width="16" height="4" rx="2" fill="${on ? accent : ink}" fill-opacity="${on ? 1 : 0.25}"/>`);
    }
    return this;
  }

  bar(x: number, y: number, w: number, h: number, frac: number, fill: string, track: string, trackOpacity: number): this {
    const len = Math.max(w * Math.min(1, Math.max(0, frac)), h);
    return this.add(
      `<rect x="${x}" y="${n1(y)}" width="${w}" height="${h}" rx="${h / 2}" fill="${track}" fill-opacity="${trackOpacity}"/>` +
        `<rect${this.motion("grow")} x="${x}" y="${n1(y)}" width="${n1(len)}" height="${h}" rx="${h / 2}" fill="${fill}"/>`,
    );
  }

  /** Letter on a seeded pixel pattern, used instead of a profile picture. */
  monogram(x: number, y: number, s: number, letter: string, accent: string, seed: number): this {
    const rnd = rng(seed);
    const g = (s - 24) / 5;
    const ops = [0.1, 0.2, 0.32, 0.5];
    let cells = "";
    for (let a = 0; a < 5; a++) {
      for (let b = 0; b < 5; b++) {
        cells += `<rect x="${n1(x + 12 + a * g)}" y="${n1(y + 12 + b * g)}" width="${n1(g - 3)}" height="${n1(g - 3)}" rx="3" fill="${accent}" fill-opacity="${ops[Math.floor(rnd() * ops.length)]}"/>`;
      }
    }
    this.add(`<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${Math.round(s * 0.24)}" fill="#140b16" stroke="${accent}" stroke-width="3"/>${cells}`);
    return this.text(x + s / 2, y + s / 2 + s * 0.17, letter, { font: "d800", size: s * 0.5, anchor: "middle" });
  }

  /** The person's picture (a data: URI) in a rounded square. */
  avatar(x: number, y: number, s: number, href: string, accent: string): this {
    const r = Math.round(s * 0.24);
    return this.add(
      `<defs><clipPath id="${this.id}-av"><rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}"/></clipPath></defs>` +
        `<image href="${esc(href)}" x="${x}" y="${y}" width="${s}" height="${s}" clip-path="url(#${this.id}-av)" preserveAspectRatio="xMidYMid slice"/>` +
        `<rect x="${x}" y="${y}" width="${s}" height="${s}" rx="${r}" fill="none" stroke="${accent}" stroke-width="3"/>`,
    );
  }
}

/** The outer <svg> with the clip, embedded fonts and any extra CSS. */
export function wrap(body: string, fonts: Iterable<FontKey>, css: string, label: string): string {
  const faces = [...new Set(fonts)]
    .sort()
    .map((k) => `@font-face{font-family:${FONTS[k].family};font-weight:${FONTS[k].weight};src:url(data:font/woff2;base64,${FONTS[k].woff2}) format('woff2')}`)
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)}">` +
    `<title>${esc(label)}</title><defs><clipPath id="card"><rect width="${W}" height="${H}" rx="28"/></clipPath><style>${faces}${css}</style></defs>` +
    `<g clip-path="url(#card)">${body}</g></svg>`
  );
}
