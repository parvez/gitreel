"""Screenshot cards the way GitHub shows them: inside an <img>, no scripts.

    python3 scripts/shoot.py <dir with *.svg> <out.png>

Needs Playwright for Python and a Chrome/Chromium (CHROME env var to choose).
Writes a contact sheet of every chapter, then frames of story.svg at chosen
times and its reduced-motion view.
"""

import asyncio
import os
import sys
from pathlib import Path

from playwright.async_api import async_playwright

ORDER = ["beginning", "crown-jewel", "languages", "clock", "this-year", "summary"]
STORY_TIMES = [3.0, 6.3, 9.0, 21.0, 33.0]


async def main(src: Path, out: Path) -> None:
    cards = [n for n in ORDER if (src / f"{n}.svg").exists()]
    tiles = [f'<img src="{(src / f"{n}.svg").resolve().as_uri()}" width="840" height="420">' for n in cards]
    story = (src / "story.svg").resolve().as_uri() if (src / "story.svg").exists() else None
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
        page = await browser.new_page(viewport={"width": 1720, "height": 900}, device_scale_factor=1)
        grid = "".join(f"<div>{t}</div>" for t in tiles)
        html = f'<html><body style="margin:0;padding:12px;background:#0d1117;display:grid;grid-template-columns:repeat(2,840px);gap:12px">{grid}</body></html>'
        tmp = out.with_suffix(".html")
        tmp.write_text(html)
        await page.goto(tmp.resolve().as_uri())
        await page.wait_for_timeout(1500)
        await page.screenshot(path=str(out), full_page=True)
        if story:
            frames = []
            for t in STORY_TIMES:
                frames.append(f'<div style="color:#8b949e;font:12px monospace">t={t}s</div><img id="s{int(t*10)}" src="{story}" width="840" height="420">')
            tmp.write_text(f'<html><body style="margin:0;padding:12px;background:#0d1117;display:grid;grid-template-columns:repeat(2,840px);gap:6px 12px">{"".join(frames)}</body></html>')
            await page.goto(tmp.resolve().as_uri())
            await page.wait_for_timeout(1500)
            # Animations inside <img> can't be scrubbed, so render each frame from an inline copy instead.
            await page.set_content('<html><body style="margin:0;background:#0d1117"></body></html>')
            svg = (src / "story.svg").read_text()
            shots = []
            for t in STORY_TIMES:
                await page.set_content(f'<html><body style="margin:0;padding:0;background:#0d1117">{svg}</body></html>')
                await page.evaluate(f"document.getAnimations().forEach(a => {{ a.pause(); a.currentTime = {t * 1000}; }})")
                path = out.with_name(f"{out.stem}-story-t{t}.png")
                await page.screenshot(path=str(path), clip={"x": 0, "y": 0, "width": 840, "height": 420})
                shots.append(path.name)
            print("story frames:", ", ".join(shots))
        tmp.unlink(missing_ok=True)
        await browser.close()
        if story:
            # Playwright's reduced-motion emulation doesn't reach inside <img>;
            # Chrome's system-level flag does, like a real OS setting.
            browser = await p.chromium.launch(
                executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"),
                args=["--no-sandbox", "--force-prefers-reduced-motion"],
            )
            page = await browser.new_page(viewport={"width": 840, "height": 420})
            tmp.write_text(f'<html><body style="margin:0;background:#0d1117"><img src="{story}" width="840" height="420"></body></html>')
            await page.goto(tmp.resolve().as_uri())
            await page.wait_for_timeout(2500)
            await page.screenshot(path=str(out.with_name(f"{out.stem}-story-reduced.png")))
            tmp.unlink(missing_ok=True)
            await browser.close()
    print(f"wrote {out}")


if __name__ == "__main__":
    asyncio.run(main(Path(sys.argv[1]), Path(sys.argv[2])))
