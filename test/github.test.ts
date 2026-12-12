import { describe, expect, it } from "vitest";
import { fetchNewestId, fetchUser, GitHubError } from "../src/github.js";
import { fakeGitHub } from "./fake-github.js";

const TOKEN = "ghp_secret_test_token";
const now = new Date("2026-12-12T12:00:00Z");
const deps = (gh: ReturnType<typeof fakeGitHub>) => ({ token: TOKEN, fetch: gh.fetch, now, newestId: 290000000 });

describe("fetchUser", () => {
  it("maps a person's data", async () => {
    const gh = fakeGitHub();
    const r = await fetchUser("Parvez", deps(gh));
    expect(r.kind).toBe("ok");
    if (r.kind !== "ok") return;
    const raw = r.raw;
    expect(raw.login).toBe("parvez");
    expect(raw.databaseId).toBe(126749);
    expect(raw.repos).toHaveLength(7);
    expect(raw.repos[0]).toEqual({
      name: "network_scanner",
      isFork: false,
      stars: 215,
      forks: 30,
      createdAt: "2023-12-07T19:12:00Z",
      pushedAt: "2026-12-01T05:10:00Z",
      language: "Python",
      languages: [{ name: "Python", size: 1000 }],
    });
    expect(raw.yearTotals[0]).toEqual({ year: 2009, total: 1 });
    expect(raw.yearTotals.at(-1)).toEqual({ year: 2026, total: 26 });
    expect(raw.days).toEqual([
      { date: "2026-12-06", count: 2 },
      { date: "2026-12-07", count: 0 },
      { date: "2026-12-08", count: 3 },
    ]);
    expect(raw.commitTimes.length).toBeGreaterThan(0);
    expect(raw.newestId).toBe(290000000);
    expect(raw.fetchedAt).toBe(now.toISOString());
  });
  it("asks for commits only from own repos, newest first, at most 15", async () => {
    const gh = fakeGitHub({ repos: 40 });
    await fetchUser("parvez", deps(gh));
    const call = gh.calls.find((c) => c.body.includes("history"))!;
    const ids = JSON.parse(call.body).variables.ids as string[];
    expect(ids).toHaveLength(15);
    expect(ids).not.toContain("R_4"); // repo 4 is a fork in the fake
  });
  it("pages through repos", async () => {
    const gh = fakeGitHub({ repos: 230 });
    const r = await fetchUser("parvez", deps(gh));
    expect(r.kind === "ok" && r.raw.repos.length).toBe(230);
  });
  it("says when the name is an organisation", async () => {
    expect((await fetchUser("vercel", deps(fakeGitHub({ owner: "Organization" })))).kind).toBe("organisation");
  });
  it("says when nobody has that name", async () => {
    expect((await fetchUser("nobody-here", deps(fakeGitHub({ owner: null })))).kind).toBe("not-found");
  });
  it("still works without commits", async () => {
    const r = await fetchUser("parvez", deps(fakeGitHub({ failCommits: true })));
    expect(r.kind === "ok" && r.raw.commitTimes).toEqual([]);
  });
  it("sends the token only as an authorization header", async () => {
    const gh = fakeGitHub();
    await fetchUser("parvez", deps(gh));
    for (const c of gh.calls) {
      expect(c.auth).toBe(`bearer ${TOKEN}`);
      expect(c.url).toMatch(/^https:\/\/api\.github\.com\//);
      expect(c.body).not.toContain(TOKEN);
    }
  });
  it("reports rate limits", async () => {
    const gh = fakeGitHub({ status: 403, headers: { "x-ratelimit-remaining": "0" } });
    const err = await fetchUser("parvez", deps(gh)).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GitHubError);
    expect((err as GitHubError).rateLimited).toBe(true);
    expect(String((err as Error).message)).not.toContain(TOKEN);
  });
  it("reports GraphQL errors without data", async () => {
    const err = await fetchUser("parvez", deps(fakeGitHub({ graphqlErrors: [{ type: "RATE_LIMITED", message: "slow down" }] }))).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GitHubError);
    expect((err as GitHubError).rateLimited).toBe(true);
  });
  it("reports a rejected token", async () => {
    const err = await fetchUser("parvez", deps(fakeGitHub({ status: 401 }))).catch((e: unknown) => e);
    expect((err as GitHubError).status).toBe(401);
  });
});

describe("fetchNewestId", () => {
  it("returns the newest account id", async () => {
    const gh = fakeGitHub();
    expect(await fetchNewestId({ token: TOKEN, fetch: gh.fetch, now })).toBe(290000000);
    expect(gh.calls[0]!.url).toContain("created%3A%3E%3D2026-12-11");
  });
  it("returns null instead of failing", async () => {
    expect(await fetchNewestId({ token: TOKEN, fetch: fakeGitHub({ status: 500 }).fetch, now })).toBeNull();
  });
});
