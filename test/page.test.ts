// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Loads the landing page's body into happy-dom and runs its own inline script,
// so the page can be tested the way a visitor uses it.

const html = readFileSync(resolve(process.cwd(), "public/index.html"), "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)![1]!;
const body = html.match(/<body>([\s\S]*)<\/body>/)![1]!.replace(/<script>[\s\S]*?<\/script>/, "");

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`no #${id}`);
  return el as T;
}

function page() {
  document.body.innerHTML = body;
  new Function(script)();
  const preview = byId<HTMLImageElement>("preview");
  const note = byId("preview-note");
  const snippet = byId("snippet");
  const error = byId("error");
  const submit = (name: string) => {
    byId<HTMLInputElement>("user").value = name;
    byId("form").dispatchEvent(new Event("submit", { cancelable: true }));
  };
  const fire = (type: "load" | "error") => preview.dispatchEvent(new Event(type));
  return { preview, note, snippet, error, submit, fire };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("preview loading state", () => {
  it("shows that a new story is loading while the old card is still on screen", () => {
    const p = page();
    p.submit("@ketan");
    expect(p.preview.getAttribute("src")).toMatch(/^\/story\/ketan(\?|$)/);
    expect(p.preview.classList.contains("loading")).toBe(true);
    expect(p.preview.getAttribute("aria-busy")).toBe("true");
    expect(p.note.textContent).toMatch(/^Loading @ketan's story/);
    expect(p.snippet.textContent).toContain("/story/ketan");
  });

  it("shows the name once the new card has loaded", () => {
    const p = page();
    p.submit("ketan");
    p.fire("load");
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.preview.hasAttribute("aria-busy")).toBe(false);
    expect(p.note.textContent).toBe("@ketan");
  });

  it("says so when the card can't be loaded", () => {
    const p = page();
    p.submit("ketan");
    p.fire("error");
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.note.textContent).toBe("Couldn't load @ketan's story. Try again in a minute.");
  });

  it("doesn't get stuck loading when the same card is asked for again", () => {
    const p = page();
    p.submit("ketan");
    p.fire("load");
    p.submit("ketan"); // same address: browsers fire no new load event
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.note.textContent).toBe("@ketan");
  });

  it("starts loading again for the next name", () => {
    const p = page();
    p.submit("ketan");
    p.fire("load");
    p.submit("mojombo");
    expect(p.note.textContent).toMatch(/^Loading @mojombo's story/);
    expect(p.preview.classList.contains("loading")).toBe(true);
  });

  it("ignores a load event that arrives when nothing is loading", () => {
    const p = page();
    p.fire("load"); // the example card finishing its first load
    expect(p.note.textContent).toBe("Example: @parvez");
  });

  it("leaves the preview alone for an invalid name", () => {
    const p = page();
    p.submit("not a name");
    expect(p.error.hidden).toBe(false);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez?tz=America/Los_Angeles");
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.note.textContent).toBe("Example: @parvez");
  });
});
