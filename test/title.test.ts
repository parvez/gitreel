import { describe, expect, it } from "vitest";
import { coderTitle, type TitleInputs } from "../src/title.js";

const base: TitleInputs = {
  yearsOn: 17.2,
  daysOn: 6298,
  ownCount: 14,
  forkedCount: 10,
  stars: 291,
  oneDay: 8,
  deadPct: 86,
  langCount: 4,
  topLang: { name: "JavaScript", pct: 50 },
  year: { total: 32, longest: 5, off: 340, bestDay: 5, weekendPct: 20 },
};

describe("coderTitle", () => {
  it("names a long-time, restless builder", () => {
    expect(coderTitle(base).title).toBe("The Restless Veteran");
  });
  it("falls back to the next word when the restless rule doesn't apply", () => {
    expect(coderTitle({ ...base, oneDay: 1 }).title).toBe("The Rising Veteran");
  });
  it("calls brand-new accounts newcomers", () => {
    const t = coderTitle({ ...base, yearsOn: 0.27, daysOn: 100, ownCount: 1, stars: 0, oneDay: 0, deadPct: 0, langCount: 1, year: null });
    expect(t.title).toMatch(/Newcomer$/);
  });
  it("uses Legendary for very starred people whose core is something else", () => {
    const year = { total: 20000, longest: 5, off: 100, bestDay: 90, weekendPct: 20 };
    expect(coderTitle({ ...base, stars: 6000, year }).title).toBe("The Legendary Machine");
  });
  it("doesn't pair Star Maker with a star word", () => {
    expect(coderTitle({ ...base, stars: 6000 }).title).toBe("The Veteran Star Maker");
  });
  it("writes a tagline in gitreel's own words", () => {
    const t = coderTitle(base);
    expect(t.tagline).toBe("17 years on GitHub, and still shipping.");
    expect(t.tagline).not.toMatch(/unwrapped/i);
  });
  it("never puts the same idea in both the word and the core", () => {
    // Veteran core (years) must not be paired with the Veteran word (years).
    expect(coderTitle(base).title).not.toBe("The Veteran Veteran");
  });
});
