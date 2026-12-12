import { describe, expect, it } from "vitest";
import { compact, hourLabel, monthDayYear, nf, plural } from "../src/format.js";

describe("format", () => {
  it("groups thousands", () => {
    expect(nf(126749)).toBe("126,749");
  });
  it("keeps small numbers whole and shortens large ones", () => {
    expect(compact(291)).toBe("291");
    expect(compact(1234)).toBe("1.2k");
    expect(compact(1_500_000)).toBe("1.5M");
  });
  it("formats dates in UTC", () => {
    expect(monthDayYear("2009-09-14T18:00:00Z")).toBe("Sep 14, 2009");
    expect(monthDayYear("2009-09-14T23:30:00-08:00")).toBe("Sep 15, 2009");
  });
  it("labels hours on a 12-hour clock", () => {
    expect(hourLabel(0)).toBe("12 AM");
    expect(hourLabel(12)).toBe("12 PM");
    expect(hourLabel(15)).toBe("3 PM");
  });
  it("pluralises", () => {
    expect(plural(1, "repo")).toBe("1 repo");
    expect(plural(2, "repo")).toBe("2 repos");
  });
});
