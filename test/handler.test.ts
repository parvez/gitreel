import { describe, expect, it } from "vitest";
import { memoryKV } from "../src/cache.js";
import { handleHealth, handleStats, handleStory, type Deps } from "../src/handler.js";
import { fakeGitHub, type FakeOptions } from "./fake-github.js";

const TOKEN = "ghp_secret_test_token";
let clock = new Date("2026-12-12T12:00:00Z");

function setup(o: FakeOptions = {}, over: Partial<Deps> = {}) {
  const gh = fakeGitHub(o);
  const deps: Deps = { token: TOKEN, fetch: gh.fetch, kv: memoryKV(() => clock), now: () => clock, allowedUsers: null, ...over };
  return { gh, deps };
}
const story = (q: string, deps: Deps) => handleStory(new Request(`https://gitreel.test/api/story?${q}`), deps);

describe("handleStory", () => {
  it("serves a cacheable SVG story", async () => {
    clock = new Date("2026-12-12T12:00:00Z");
    const { deps } = setup();
    const res = await story("user=parvez", deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/svg+xml; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
    expect(res.headers.get("vercel-cdn-cache-control")).toBe("max-age=86400, stale-while-revalidate=604800");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
    const svg = await res.text();
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("@keyframes");
    expect(svg).not.toContain(TOKEN);
  });
  it("serves one still chapter", async () => {
    const { deps } = setup();
    const svg = await (await story("user=parvez&chapter=crown-jewel", deps)).text();
    expect(svg).toContain("network_scanner");
    expect(svg).not.toContain("@keyframes");
  });
  it("uses the cache for the next request, whatever the case of the name", async () => {
    const { gh, deps } = setup();
    await story("user=parvez", deps);
    const calls = gh.calls.length;
    await story("user=Parvez&chapter=summary", deps);
    expect(gh.calls.length).toBe(calls);
  });
  it("refreshes after a day", async () => {
    clock = new Date("2026-12-12T12:00:00Z");
    const { gh, deps } = setup();
    await story("user=parvez", deps);
    const calls = gh.calls.length;
    clock = new Date("2026-12-13T12:30:00Z");
    await story("user=parvez", deps);
    expect(gh.calls.length).toBeGreaterThan(calls);
    clock = new Date("2026-12-12T12:00:00Z");
  });
  it("serves older data with a short cache when GitHub fails", async () => {
    clock = new Date("2026-12-12T12:00:00Z");
    const kv = memoryKV(() => clock);
    await story("user=parvez", setup({}, { kv }).deps);
    clock = new Date("2026-12-14T12:00:00Z");
    const failing = setup({ status: 502 }, { kv });
    const res = await story("user=parvez", failing.deps);
    expect(failing.gh.calls.length).toBeGreaterThan(0);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain("network_scanner");
    expect(res.headers.get("cache-control")).toBe("public, max-age=600");
    clock = new Date("2026-12-12T12:00:00Z");
  });
  it("shows an unavailable card when GitHub fails and nothing is cached", async () => {
    const res = await story("user=parvez", setup({ status: 403, headers: { "x-ratelimit-remaining": "0" } }).deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=600");
    expect(await res.text()).toContain("GitHub is busy");
  });
  it("explains a bad or missing user name", async () => {
    const res = await story("user=-bad", setup().deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("public, max-age=600");
    expect(await res.text()).toContain("valid GitHub user name");
    const missing = await (await story("", setup().deps)).text();
    expect(missing).toContain("/story/YOUR-NAME");
    expect(missing).not.toContain("/api/story");
  });
  it("says when nobody has that name", async () => {
    const res = await story("user=nobody-here", setup({ owner: null }).deps);
    expect(await res.text()).toContain("No GitHub user called nobody-here");
    expect(res.headers.get("cache-control")).toBe("public, max-age=3600");
  });
  it("says it shows people, not organisations", async () => {
    expect(await (await story("user=vercel", setup({ owner: "Organization" }).deps)).text()).toContain("not organisations");
  });
  it("explains a chapter without enough data", async () => {
    const svg = await (await story("user=parvez&chapter=clock", setup().deps)).text();
    expect(svg).toContain("Not enough commits");
  });
  it("leaves out chapters without data from the story", async () => {
    const svg = await (await story("user=parvez", setup().deps)).text();
    expect(svg.match(/<g class="ch[ "]/g)).toHaveLength(5); // no clock: the fake has too few commits
  });
  it("needs a token", async () => {
    const svg = await (await story("user=parvez", setup({}, { token: undefined }).deps)).text();
    expect(svg).toContain("set up yet");
  });
  it("only shows allowed people when a list is set", async () => {
    const { deps } = setup({}, { allowedUsers: ["parvez"] });
    expect(await (await story("user=octocat", deps)).text()).toContain("only shows");
    expect((await (await story("user=Parvez", deps)).text()).length).toBeGreaterThan(50_000);
  });
  it("embeds the avatar only from GitHub's avatar host", async () => {
    const png = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
    const gh = fakeGitHub();
    const seen: string[] = [];
    const f: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.startsWith("https://avatars.githubusercontent.com/")) {
        seen.push(url);
        return new Response(png, { headers: { "content-type": "image/png" } });
      }
      return gh.fetch(input, init);
    };
    const { deps } = setup({}, { fetch: f });
    const svg = await (await story("user=parvez&chapter=summary&avatar=1", deps)).text();
    expect(seen).toHaveLength(1);
    expect(svg).toContain("data:image/png;base64,");
  });
});

describe("path-style links", () => {
  it("serves /api/story/NAME", async () => {
    const res = await handleStory(new Request("https://gitreel.test/api/story/parvez?chapter=crown-jewel"), setup().deps);
    expect(await res.text()).toContain("network_scanner");
  });
  it("serves the short /story/NAME", async () => {
    const res = await handleStory(new Request("https://gitreel.test/story/parvez?chapter=crown-jewel"), setup().deps);
    expect(await res.text()).toContain("network_scanner");
  });
  it("serves the short /stats/NAME", async () => {
    const res = await handleStats(new Request("https://gitreel.test/stats/parvez"), setup().deps);
    expect((await res.json()).login).toBe("parvez");
  });
  it("serves /api/stats/NAME", async () => {
    const res = await handleStats(new Request("https://gitreel.test/api/stats/parvez"), setup().deps);
    expect((await res.json()).login).toBe("parvez");
  });
});

describe("handleStats", () => {
  it("returns the computed facts as JSON", async () => {
    const res = await handleStats(new Request("https://gitreel.test/api/stats?user=parvez"), setup().deps);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("application/json");
    const body = await res.json();
    expect(body.login).toBe("parvez");
    expect(body.title).toMatch(/^The /);
    expect(JSON.stringify(body)).not.toContain(TOKEN);
  });
  it("uses proper status codes", async () => {
    expect((await handleStats(new Request("https://gitreel.test/api/stats?user=-x"), setup().deps)).status).toBe(400);
    expect((await handleStats(new Request("https://gitreel.test/api/stats?user=nobody"), setup({ owner: null }).deps)).status).toBe(404);
    expect((await handleStats(new Request("https://gitreel.test/api/stats?user=p"), setup({ status: 502 }).deps)).status).toBe(503);
  });
});

describe("handleHealth", () => {
  it("reports the remaining GitHub budget without secrets", async () => {
    const gh = fakeGitHub();
    const f: typeof fetch = async (input, init) => {
      if (typeof init?.body === "string" && init.body.includes("rateLimit")) {
        return Response.json({ data: { rateLimit: { limit: 5000, remaining: 4990, resetAt: "2026-12-12T13:00:00Z" } } });
      }
      return gh.fetch(input, init);
    };
    const res = await handleHealth(new Request("https://gitreel.test/api/health"), setup({}, { fetch: f }).deps);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, limit: 5000, remaining: 4990, resetAt: "2026-12-12T13:00:00Z" });
  });
  it("says when there is no token", async () => {
    const res = await handleHealth(new Request("https://gitreel.test/api/health"), setup({}, { token: undefined }).deps);
    expect(res.status).toBe(503);
  });
});
