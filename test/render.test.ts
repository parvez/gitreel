import { DOMParser } from "@xmldom/xmldom";
import { describe, expect, it } from "vitest";
import { compute } from "../src/compute.js";
import { renderChapter, renderMessage, renderStory } from "../src/svg/render.js";
import { measure, wrapText } from "../src/svg/text.js";
import { CHAPTER_IDS, type RawData } from "../src/types.js";
import parvez from "./fixtures/raw-parvez.json" with { type: "json" };
import newbie from "./fixtures/raw-new.json" with { type: "json" };

const now = new Date("2026-12-12T12:00:00Z");
const stats = compute(parvez as RawData, { now, tz: "America/Los_Angeles" });
const KB = 1024;

function wellFormed(svg: string): void {
  const errors: string[] = [];
  new DOMParser({ onError: (level, msg) => { if (level !== "warning") errors.push(msg); } }).parseFromString(svg, "image/svg+xml");
  expect(errors).toEqual([]);
}

describe("renderChapter", () => {
  for (const id of CHAPTER_IDS) {
    it(`renders ${id} as a well-formed, size-limited SVG`, () => {
      const svg = renderChapter(id, stats);
      expect(svg.startsWith("<svg")).toBe(true);
      expect(svg).toContain('width="840" height="420"');
      wellFormed(svg);
      expect(svg.length).toBeLessThanOrEqual(75 * KB);
      expect(svg).not.toContain("@keyframes");
    });
  }
  it("puts the key facts on the cards", () => {
    expect(renderChapter("beginning", stats)).toContain("#126,749");
    expect(renderChapter("crown-jewel", stats)).toContain("network_scanner");
    expect(renderChapter("summary", stats)).toContain("Restless");
    expect(renderChapter("clock", stats)).toContain("Los Angeles time");
  });
  it("lights the dot for where the person sits among all accounts", () => {
    const mid = { ...stats, earlierThanPct: 40 };
    // 60% of accounts are older, so dot 60: column 0, row 6.
    expect(renderChapter("beginning", mid)).toContain('cx="520" cy="252" r="15"');
    expect(renderChapter("beginning", stats)).toContain('cx="520" cy="90" r="15"');
  });
  it("lights no dot when the position is unknown", () => {
    const svg = renderChapter("beginning", { ...stats, earlierThanPct: null });
    expect(svg).not.toContain('r="15"');
    expect(svg).not.toContain("oldest first");
  });
  it("escapes text from GitHub", () => {
    const raw = structuredClone(parvez) as RawData;
    raw.repos[0]!.name = '<script>alert("x")</script>';
    const svg = renderChapter("crown-jewel", compute(raw, { now, tz: null }));
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;");
    wellFormed(svg);
  });
  it("keeps very long names inside the card", () => {
    const raw = structuredClone(parvez) as RawData;
    raw.repos[0]!.name = "a-really-long-repository-name-".repeat(3).slice(0, 100);
    const svg = renderChapter("crown-jewel", compute(raw, { now, tz: null }));
    expect(svg).toContain("…");
    wellFormed(svg);
  });
  it("embeds only the fonts a card uses", () => {
    const svg = renderChapter("this-year", stats);
    const faces = svg.match(/@font-face/g) ?? [];
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.length).toBeLessThanOrEqual(5);
  });
  it("embeds an avatar when given one", () => {
    const svg = renderChapter("summary", stats, { avatar: "data:image/png;base64,AAAA" });
    expect(svg).toContain('href="data:image/png;base64,AAAA"');
  });
  it("draws cards for a brand-new account", () => {
    const s = compute(newbie as RawData, { now, tz: null });
    for (const id of s.available) wellFormed(renderChapter(id, s));
  });
});

describe("renderStory", () => {
  it("animates all six chapters within the size budget", () => {
    const svg = renderStory(stats, { chapters: [...CHAPTER_IDS], poster: "summary" });
    wellFormed(svg);
    expect(svg.length).toBeLessThanOrEqual(160 * KB);
    expect(svg.match(/<g class="ch[ "]/g)).toHaveLength(6);
    expect(svg).toContain("@keyframes");
    expect(svg).toContain("prefers-reduced-motion");
    expect(svg).toMatch(/class="ch[^"]* poster"/);
  });
  it("draws a single chapter without animation", () => {
    const svg = renderStory(stats, { chapters: ["summary"], poster: "summary" });
    expect(svg).not.toContain("@keyframes");
    wellFormed(svg);
  });
  it("gives each chapter its own ids", () => {
    const svg = renderStory(stats, { chapters: [...CHAPTER_IDS], poster: "summary" });
    const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("renderMessage", () => {
  it("draws a small, readable message card", () => {
    const svg = renderMessage("No GitHub user called x-y", "Check the user name in the image link.");
    wellFormed(svg);
    expect(svg).toContain("No GitHub user called x-y");
    expect(svg.length).toBeLessThanOrEqual(75 * KB);
  });
});

describe("wrapText", () => {
  it("wraps long lines to the width", () => {
    const lines = wrapText("A long trail of past projects, each a snapshot of its time.", "d400", 18, 380, 2);
    expect(lines.length).toBe(2);
    for (const l of lines) expect(measure(l, "d400", 18)).toBeLessThanOrEqual(380);
  });
});
