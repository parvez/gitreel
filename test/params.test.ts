import { describe, expect, it } from "vitest";
import { isValidLogin, parseParams } from "../src/params.js";
import { CHAPTER_IDS } from "../src/types.js";

const parse = (q: string) => parseParams(new URL(`https://x.test/api/story?${q}`));

describe("isValidLogin", () => {
  it("accepts GitHub-style names", () => {
    for (const ok of ["parvez", "Parvez", "a", "a-b", "a1-b2-c3", "x".repeat(39)]) expect(isValidLogin(ok)).toBe(true);
  });
  it("rejects anything else", () => {
    for (const bad of ["", "-bad", "bad-", "a--b", "a_b", "a.b", "x".repeat(40), "a b", "../etc"]) expect(isValidLogin(bad)).toBe(false);
  });
});

describe("parseParams", () => {
  it("needs a user", () => {
    expect(parse("").ok).toBe(false);
    expect(parse("user=-bad").ok).toBe(false);
  });
  it("defaults to the full story", () => {
    const r = parse("user=parvez");
    expect(r).toEqual({
      ok: true,
      opts: { user: "parvez", chapter: null, chapters: [...CHAPTER_IDS], poster: "summary", tz: null, avatar: false },
    });
  });
  it("picks one still chapter", () => {
    const r = parse("user=parvez&chapter=crown-jewel");
    expect(r.ok && r.opts.chapter).toBe("crown-jewel");
  });
  it("ignores an unknown single chapter", () => {
    const r = parse("user=parvez&chapter=nope");
    expect(r.ok && r.opts.chapter).toBeNull();
  });
  it("keeps known chapters once, in the order given", () => {
    const r = parse("user=parvez&chapters=summary,bogus,clock,summary");
    expect(r.ok && r.opts.chapters).toEqual(["summary", "clock"]);
  });
  it("falls back to all chapters when the list is empty", () => {
    const r = parse("user=parvez&chapters=");
    expect(r.ok && r.opts.chapters).toEqual([...CHAPTER_IDS]);
  });
  it("uses the last chapter as poster when the poster isn't shown", () => {
    const r = parse("user=parvez&chapters=beginning,clock&poster=summary");
    expect(r.ok && r.opts.poster).toBe("clock");
  });
  it("keeps a real time zone and drops a made-up one", () => {
    const good = parse("user=parvez&tz=America/Los_Angeles");
    expect(good.ok && good.opts.tz).toBe("America/Los_Angeles");
    const bad = parse("user=parvez&tz=Mars/Base");
    expect(bad.ok && bad.opts.tz).toBeNull();
  });
  it("turns on the avatar with avatar=1", () => {
    const r = parse("user=parvez&avatar=1");
    expect(r.ok && r.opts.avatar).toBe(true);
  });
});
