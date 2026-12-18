// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Loads the landing page's body into happy-dom and runs its own inline script,
// so the page can be tested the way a visitor uses it.

const html = readFileSync(resolve(process.cwd(), "public/index.html"), "utf8");
const parsed = new DOMParser().parseFromString(html, "text/html");
const scriptEl = parsed.querySelector("script")!;
const script = scriptEl.textContent!;
scriptEl.remove();
const body = parsed.body.innerHTML;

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

function change(id: string, value: boolean | string) {
  const el = byId<HTMLInputElement | HTMLSelectElement>(id);
  if (typeof value === "boolean") (el as HTMLInputElement).checked = value;
  else el.value = value;
  el.dispatchEvent(new Event("change", { bubbles: true }));
}
function type(value: string) {
  const el = byId<HTMLInputElement>("user");
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
}
const wait = (ms = 300) => vi.advanceTimersByTime(ms);
const link = (p: ReturnType<typeof page>) => p.snippet.textContent!.match(/src="([^"]+)"/)![1];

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
    expect(p.note.textContent).toBe("@parvez");
  });

  it("leaves the preview alone for an invalid name", () => {
    const p = page();
    p.submit("not a name");
    expect(p.error.hidden).toBe(false);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.note.textContent).toBe("@parvez");
  });
});

describe("live options", () => {
  const CHAPTERS = ["beginning", "crown-jewel", "languages", "clock", "this-year", "summary"];


  it("starts with every chapter on, the summary as poster, and each commit's own time", () => {
    page();
    for (const c of CHAPTERS) expect(byId<HTMLInputElement>(`chapter-${c}`).checked).toBe(true);
    expect(byId<HTMLInputElement>("mode-story").checked).toBe(true);
    expect(byId<HTMLSelectElement>("poster").value).toBe("summary");
    expect(byId<HTMLSelectElement>("tz").value).toBe("");
    expect(byId<HTMLInputElement>("avatar").checked).toBe(false);
  });

  it("lists the visitor's zone right after the default, then every zone", () => {
    page();
    const values = [...byId<HTMLSelectElement>("tz").options].map((o) => o.value);
    expect(values[0]).toBe("");
    expect(values[1]).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
    expect(values).toContain("Europe/Berlin");
  });

  it("still lists the visitor's zone where the browser can't list every zone", () => {
    const intl = Intl as unknown as { supportedValuesOf?: unknown };
    const saved = intl.supportedValuesOf;
    delete intl.supportedValuesOf;
    try {
      page();
      const values = [...byId<HTMLSelectElement>("tz").options].map((o) => o.value);
      expect(values).toEqual(["", Intl.DateTimeFormat().resolvedOptions().timeZone]);
    } finally {
      intl.supportedValuesOf = saved;
    }
  });

  it("waits for a short pause before redrawing", () => {
    const p = page();
    change("avatar", true);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
    wait();
    expect(p.preview.getAttribute("src")).toBe("/story/parvez?avatar=1");
  });

  it("keeps the link plain when nothing differs from the defaults", () => {
    const p = page();
    change("avatar", true);
    change("avatar", false);
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez");
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
  });

  it("lists the chapters that play when some are off, and moves the poster off a removed chapter", () => {
    const p = page();
    change("chapter-clock", false);
    change("chapter-summary", false);
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?chapters=beginning,crown-jewel,languages,this-year");
    const poster = byId<HTMLSelectElement>("poster");
    expect([...poster.options].map((o) => o.value)).toEqual(["beginning", "crown-jewel", "languages", "this-year"]);
    expect(poster.value).toBe("this-year");
  });

  it("adds the poster only when it isn't the server's own choice", () => {
    const p = page();
    change("poster", "languages");
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?poster=languages");
    change("poster", "summary");
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez");
  });

  it("never lets the last chapter be turned off", () => {
    page();
    for (const c of CHAPTERS) change(`chapter-${c}`, false);
    const on = CHAPTERS.filter((c) => byId<HTMLInputElement>(`chapter-${c}`).checked);
    expect(on).toEqual(["summary"]);
  });

  it("uses one still chapter in still mode, and ignores the story-only choices", () => {
    const p = page();
    change("chapter-clock", false);
    change("poster", "languages");
    change("mode-still", true);
    expect(byId<HTMLSelectElement>("still").hidden).toBe(false);
    expect(byId<HTMLInputElement>("chapter-beginning").disabled).toBe(true);
    expect(byId<HTMLSelectElement>("poster").disabled).toBe(true);
    change("still", "clock");
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?chapter=clock");
    change("mode-story", true);
    expect(byId<HTMLSelectElement>("still").hidden).toBe(true);
    expect(byId<HTMLInputElement>("chapter-beginning").disabled).toBe(false);
  });

  it("puts options in a fixed order", () => {
    const p = page();
    change("chapter-clock", false);
    change("poster", "languages");
    change("tz", "Europe/Berlin");
    change("avatar", true);
    wait();
    expect(link(p)).toBe(
      "https://gitreel.banners.sh/story/parvez?chapters=beginning,crown-jewel,languages,this-year,summary&poster=languages&tz=Europe/Berlin&avatar=1",
    );
    change("mode-still", true);
    change("still", "clock");
    wait();
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?chapter=clock&tz=Europe/Berlin&avatar=1");
  });

  it("applies the options to parvez until another name is typed", () => {
    const p = page();
    change("avatar", true);
    wait();
    expect(p.preview.getAttribute("src")).toBe("/story/parvez?avatar=1");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?avatar=1");
    p.submit("ketan");
    expect(p.preview.getAttribute("src")).toBe("/story/ketan?avatar=1");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/ketan?avatar=1");
  });

  it("doesn't stay loading when an option is flipped and flipped back", () => {
    const p = page();
    change("avatar", true);
    wait();
    p.fire("load");
    change("avatar", false);
    change("avatar", true);
    wait();
    expect(p.preview.classList.contains("loading")).toBe(false);
    expect(p.note.textContent).toBe("@parvez");
  });

  it("keeps the preview and link when an invalid name is entered after changing options", () => {
    const p = page();
    change("avatar", true);
    wait();
    p.submit("bad name");
    expect(p.error.hidden).toBe(false);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez?avatar=1");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez?avatar=1");
  });
});

describe("one live builder", () => {
  it("uses a typed name with the options, with no button to press", () => {
    const p = page();
    type("ketan");
    for (const c of ["beginning", "crown-jewel", "languages", "clock", "this-year"]) change(`chapter-${c}`, false);
    change("tz", "America/Los_Angeles");
    wait(800);
    expect(link(p)).toBe("https://gitreel.banners.sh/story/ketan?chapters=summary&tz=America/Los_Angeles");
    expect(p.preview.getAttribute("src")).toBe("/story/ketan?chapters=summary&tz=America/Los_Angeles");
  });

  it("starts with parvez in the name box, the card and the link", () => {
    const p = page();
    expect(byId<HTMLInputElement>("user").value).toBe("parvez");
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
    expect(p.note.textContent).toBe("@parvez");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez");
  });

  it("has no submit button", () => {
    page();
    expect(document.querySelector('button[type="submit"]')).toBeNull();
  });

  it("updates the link as you type, and the card after a pause", () => {
    const p = page();
    type("ketan");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/ketan");
    wait(799);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
    wait(1);
    expect(p.preview.getAttribute("src")).toBe("/story/ketan");
    expect(p.note.textContent).toMatch(/^Loading @ketan's story/);
  });

  it("shows the card at once on Enter", () => {
    const p = page();
    type("ketan");
    p.submit("ketan");
    expect(p.preview.getAttribute("src")).toBe("/story/ketan");
  });

  it("goes back to parvez when the name is cleared", () => {
    const p = page();
    type("ketan");
    wait(800);
    type("");
    expect(link(p)).toBe("https://gitreel.banners.sh/story/parvez");
    wait(800);
    expect(p.preview.getAttribute("src")).toBe("/story/parvez");
    expect(p.error.hidden).toBe(true);
  });

  it("waits for a pause before calling a typed name invalid, and keeps the last good one", () => {
    const p = page();
    type("ketan");
    type("ketan-");
    expect(p.error.hidden).toBe(true);
    expect(link(p)).toBe("https://gitreel.banners.sh/story/ketan");
    wait(800);
    expect(p.error.hidden).toBe(false);
    type("ketan-x");
    expect(p.error.hidden).toBe(true);
    expect(link(p)).toBe("https://gitreel.banners.sh/story/ketan-x");
  });

  it("copies the link", async () => {
    const p = page();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    type("ketan");
    const copy = byId<HTMLButtonElement>("copy");
    copy.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith(p.snippet.textContent);
    expect(copy.textContent).toBe("Copied");
    wait(1500);
    expect(copy.textContent).toBe("Copy");
  });
});
