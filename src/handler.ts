import { cachedNewestId, loadUser, type KV } from "./cache.js";
import { compute, validZone } from "./compute.js";
import { fetchNewestId, fetchRateLimit, fetchUser, GitHubError, type FetchResult } from "./github.js";
import { jsonResponse, svgResponse } from "./http.js";
import { isValidLogin, parseParams, userFromUrl } from "./params.js";
import { renderChapter, renderMessage, renderStory } from "./svg/render.js";
import type { ChapterId, RawData } from "./types.js";

export interface Deps {
  token: string | undefined;
  fetch: typeof fetch;
  kv: KV;
  now: () => Date;
  /** When set, only these logins (lower-case) are served. */
  allowedUsers: string[] | null;
}

const AVATAR_HOST = "avatars.githubusercontent.com";
const AVATAR_MAX_BYTES = 40 * 1024;

const MISSING: Record<ChapterId, [string, string]> = {
  beginning: ["Nothing to show yet", "This chapter needs a GitHub account."],
  "crown-jewel": ["No starred repos yet", "The crown jewel shows your most-starred public repo, once one has a star."],
  languages: ["No languages yet", "This chapter needs at least one public repo with code in it."],
  clock: ["Not enough commits yet", "The clock needs at least 20 of your commits in your own public repos."],
  "this-year": ["Nothing to show yet", "This chapter shows this year's contributions."],
  summary: ["Nothing to show yet", "The summary needs a GitHub account."],
};

type Loaded = { kind: "ok"; raw: RawData; stale: boolean } | { kind: "not-found" | "organisation" | "unavailable" | "no-token" };

async function load(login: string, deps: Deps): Promise<Loaded> {
  const token = deps.token;
  if (!token) return { kind: "no-token" };
  const now = deps.now();
  try {
    const { result, stale } = await loadUser(login, {
      kv: deps.kv,
      now,
      load: async (): Promise<FetchResult> => {
        const newestId = await cachedNewestId(deps.kv, () => fetchNewestId({ token, fetch: deps.fetch, now }));
        return fetchUser(login, { token, fetch: deps.fetch, now, newestId });
      },
    });
    return result.kind === "ok" ? { kind: "ok", raw: result.raw, stale } : { kind: result.kind };
  } catch (e) {
    // Log the kind of failure only; messages never contain the token.
    console.error("gitreel: GitHub fetch failed", e instanceof GitHubError ? `${e.status}${e.rateLimited ? " rate-limited" : ""}` : (e as Error)?.name);
    return { kind: "unavailable" };
  }
}

function allowed(login: string, deps: Deps): boolean {
  return !deps.allowedUsers || deps.allowedUsers.includes(login.toLowerCase());
}

/** The profile picture as a data: URI, only from GitHub's avatar host; null on any problem. */
async function fetchAvatar(url: string, deps: Deps): Promise<string | null> {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" || u.hostname !== AVATAR_HOST) return null;
    const res = await deps.fetch(u.toString(), { signal: AbortSignal.timeout(4000) });
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim();
    if (!res.ok || !["image/png", "image/jpeg", "image/gif", "image/webp"].includes(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength > AVATAR_MAX_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function handleStory(req: Request, deps: Deps): Promise<Response> {
  try {
    const parsed = parseParams(new URL(req.url));
    if (!parsed.ok) return svgResponse(renderMessage("gitreel needs a GitHub user name", parsed.error), "short");
    const opts = parsed.opts;
    if (!allowed(opts.user, deps)) {
      return svgResponse(renderMessage("Not available here", "This copy of gitreel only shows selected people."), "hour");
    }

    const data = await load(opts.user, deps);
    switch (data.kind) {
      case "no-token":
        return svgResponse(renderMessage("gitreel isn't set up yet", "The server has no GitHub token. Add GITHUB_TOKEN to its environment."), "short");
      case "unavailable":
        return svgResponse(renderMessage("GitHub is busy right now", "gitreel couldn't read GitHub just now. The card will be back in a few minutes."), "short");
      case "not-found":
        return svgResponse(renderMessage(`No GitHub user called ${opts.user}`, "Check the user name in the image link."), "hour");
      case "organisation":
        return svgResponse(renderMessage("gitreel shows people, not organisations", `${opts.user} is an organisation on GitHub.`), "hour");
    }

    const stats = compute(data.raw, { now: deps.now(), tz: opts.tz });
    const avatar = opts.avatar ? await fetchAvatar(data.raw.avatarUrl, deps) : null;
    const cache = data.stale ? "short" : "long";

    if (opts.chapter) {
      if (!stats.available.includes(opts.chapter)) {
        const [title, detail] = MISSING[opts.chapter];
        return svgResponse(renderMessage(title, detail), data.stale ? "short" : "hour");
      }
      return svgResponse(renderChapter(opts.chapter, stats, { avatar }), cache);
    }

    const chapters = opts.chapters.filter((c) => stats.available.includes(c));
    if (chapters.length === 0) {
      return svgResponse(renderMessage("Nothing to show yet", "None of the chosen chapters has enough data yet."), data.stale ? "short" : "hour");
    }
    const poster = chapters.includes(opts.poster) ? opts.poster : chapters[chapters.length - 1]!;
    return svgResponse(renderStory(stats, { chapters, poster, avatar }), cache);
  } catch (e) {
    console.error("gitreel: story failed", (e as Error)?.name, (e as Error)?.message);
    return svgResponse(renderMessage("Something went wrong", "gitreel couldn't draw this card. Please try again later."), "short");
  }
}

export async function handleStats(req: Request, deps: Deps): Promise<Response> {
  const url = new URL(req.url);
  const user = userFromUrl(url, "stats");
  if (!isValidLogin(user)) return jsonResponse({ error: "Use /api/stats/NAME with a valid GitHub user name." }, 400, "short");
  if (!allowed(user, deps)) return jsonResponse({ error: "This copy of gitreel only shows selected people." }, 403, "hour");
  const data = await load(user, deps);
  switch (data.kind) {
    case "no-token":
      return jsonResponse({ error: "The server has no GitHub token." }, 503, "none");
    case "unavailable":
      return jsonResponse({ error: "GitHub is unavailable right now." }, 503, "none");
    case "not-found":
      return jsonResponse({ error: `No GitHub user called ${user}.` }, 404, "hour");
    case "organisation":
      return jsonResponse({ error: `${user} is an organisation; gitreel shows people.` }, 404, "hour");
  }
  try {
    const stats = compute(data.raw, { now: deps.now(), tz: validZone(url.searchParams.get("tz")) });
    return jsonResponse(stats, 200, data.stale ? "short" : "long");
  } catch (e) {
    console.error("gitreel: stats failed", (e as Error)?.name, (e as Error)?.message);
    return jsonResponse({ error: "Something went wrong." }, 500, "none");
  }
}

export async function handleHealth(_req: Request, deps: Deps): Promise<Response> {
  if (!deps.token) return jsonResponse({ ok: false, reason: "no GitHub token configured" }, 503, "none");
  try {
    const r = await fetchRateLimit({ token: deps.token, fetch: deps.fetch, now: deps.now() });
    return jsonResponse({ ok: true, limit: r.limit, remaining: r.remaining, resetAt: r.resetAt }, 200, "none");
  } catch (e) {
    return jsonResponse({ ok: false, reason: e instanceof GitHubError ? `GitHub answered ${e.status}` : "GitHub unreachable" }, 503, "none");
  }
}
