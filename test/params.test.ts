import { describe, expect, it } from "vitest";
import { isValidLogin, parseParams, userFromUrl } from "../src/params.js";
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

describe("user name in the path", () => {
  const at = (path: string) => parseParams(new URL(`https://x.test${path}`));
  it("reads /api/story/NAME", () => {
    const r = at("/api/story/parvez");
    expect(r.ok && r.opts.user).toBe("parvez");
  });
  it("keeps the other options in the query", () => {
    const r = at("/api/story/parvez?chapter=clock&tz=America/Los_Angeles");
    expect(r.ok && r.opts.chapter).toBe("clock");
    expect(r.ok && r.opts.tz).toBe("America/Los_Angeles");
  });
  it("accepts a trailing slash", () => {
    const r = at("/api/story/parvez/");
    expect(r.ok && r.opts.user).toBe("parvez");
  });
  it("prefers the path over ?user=", () => {
    const r = at("/api/story/parvez?user=octocat");
    expect(r.ok && r.opts.user).toBe("parvez");
  });
  it("rejects a bad name in the path", () => {
    expect(at("/api/story/-bad").ok).toBe(false);
    expect(at("/api/story/a%2Fb").ok).toBe(false);
    expect(at("/api/story/").ok).toBe(false);
  });
  it("reads the short /story/NAME", () => {
    const r = at("/story/parvez?chapter=clock");
    expect(r.ok && r.opts.user).toBe("parvez");
    expect(r.ok && r.opts.chapter).toBe("clock");
  });
  it("does not mix up the two endpoints", () => {
    expect(userFromUrl(new URL("https://x.test/stats/parvez"), "story")).toBe("");
    expect(userFromUrl(new URL("https://x.test/story/parvez"), "stats")).toBe("");
  });
  it("works for the stats endpoint too", () => {
    expect(userFromUrl(new URL("https://x.test/stats/parvez"), "stats")).toBe("parvez");
    expect(userFromUrl(new URL("https://x.test/api/stats/parvez"), "stats")).toBe("parvez");
    expect(userFromUrl(new URL("https://x.test/api/stats?user=parvez"), "stats")).toBe("parvez");
  });
});
