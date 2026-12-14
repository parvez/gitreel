import { validZone } from "./compute.js";
import { CHAPTER_IDS, type ChapterId } from "./types.js";

export interface StoryOptions {
  /** As typed in the link; GitHub logins are case-insensitive. */
  user: string;
  /** One still chapter, or null for the story. */
  chapter: ChapterId | null;
  chapters: ChapterId[];
  poster: ChapterId;
  tz: string | null;
  avatar: boolean;
}

const LOGIN = /^[A-Za-z0-9](?:[A-Za-z0-9]|-(?=[A-Za-z0-9])){0,38}$/;

export function isValidLogin(s: string): boolean {
  return LOGIN.test(s);
}

function isChapter(s: string): s is ChapterId {
  return (CHAPTER_IDS as readonly string[]).includes(s);
}

/**
 * The user name from /<endpoint>/NAME or /api/<endpoint>/NAME, or else from
 * ?user=NAME. The path form wins when both are present.
 */
export function userFromUrl(url: URL, endpoint: "story" | "stats"): string {
  const m = new RegExp(`^/(?:api/)?${endpoint}/([^/]+)/?$`).exec(url.pathname);
  if (m) {
    try {
      return decodeURIComponent(m[1]!).trim();
    } catch {
      return "";
    }
  }
  return (url.searchParams.get("user") ?? "").trim();
}

export function parseParams(url: URL): { ok: true; opts: StoryOptions } | { ok: false; error: string } {
  const q = url.searchParams;
  const user = userFromUrl(url, "story");
  if (!user) return { ok: false, error: "Put your GitHub user name at the end of the link: /story/YOUR-NAME" };
  if (!isValidLogin(user)) return { ok: false, error: "That isn't a valid GitHub user name." };

  const one = q.get("chapter");
  const chapter = one && isChapter(one) ? one : null;

  const listed = (q.get("chapters") ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(isChapter);
  const chapters = listed.length ? [...new Set(listed)] : [...CHAPTER_IDS];

  const wanted = q.get("poster") ?? "summary";
  const poster = isChapter(wanted) && chapters.includes(wanted) ? wanted : chapters[chapters.length - 1]!;

  return { ok: true, opts: { user, chapter, chapters, poster, tz: validZone(q.get("tz")), avatar: q.get("avatar") === "1" } };
}
