import { describe, expect, it } from "vitest";
import { FONTS } from "../src/svg/fonts.generated.js";
import { esc, fitSize, fitText, measure } from "../src/svg/text.js";

describe("esc", () => {
  it("escapes XML special characters", () => {
    expect(esc(`<a&"b'>`)).toBe("&lt;a&amp;&quot;b&#39;&gt;");
  });
});

describe("FONTS", () => {
  it("has five embedded fonts with metrics", () => {
    expect(Object.keys(FONTS).sort()).toEqual(["d400", "d600", "d800", "m400", "m600"]);
    for (const f of Object.values(FONTS)) {
      expect(f.woff2.length).toBeGreaterThan(1000);
      expect(f.upm).toBeGreaterThan(0);
      expect(f.adv["a"] ?? f.adv["A"]).toBeGreaterThan(0);
    }
  });
});

describe("measure", () => {
  it("is zero for empty text", () => {
    expect(measure("", "d800", 40)).toBe(0);
  });
  it("is wider for wide letters", () => {
    expect(measure("MM", "d800", 40)).toBeGreaterThan(measure("ii", "d800", 40));
  });
  it("scales with size and adds letter spacing between characters", () => {
    const base = measure("abc", "d400", 20);
    expect(measure("abc", "d400", 40)).toBeCloseTo(base * 2, 5);
    expect(measure("abc", "d400", 20, 2)).toBeCloseTo(base + 4, 5);
  });
  it("gives unknown characters a width", () => {
    expect(measure("日本", "d400", 20)).toBeGreaterThan(0);
  });
});

describe("fitting", () => {
  it("shrinks text until it fits", () => {
    const size = fitSize("network_scanner", "d800", 60, 390);
    expect(size).toBeLessThanOrEqual(60);
    expect(measure("network_scanner", "d800", size)).toBeLessThanOrEqual(390);
  });
  it("keeps short text at full size", () => {
    expect(fitSize("abc", "d800", 60, 390)).toBe(60);
  });
  it("truncates with an ellipsis when even the smallest size is too wide", () => {
    const r = fitText("x".repeat(100), "d800", 60, 390);
    expect(r.text.endsWith("…")).toBe(true);
    expect(measure(r.text, "d800", r.size)).toBeLessThanOrEqual(390);
  });
});
