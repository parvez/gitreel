# gitreel: design

Date: 2026-12-12
Status: approved 2026-12-12 (Parvez asked for it to be built overnight with the calls below)
Repo (to be created): `github.com/parvez/gitreel`
Public instance: `https://gitreel-app.vercel.app` (Vercel project `gitreel`; `gitreel.vercel.app` was taken)

## 1. Why

Parvez wants his GitHub profile to show a story card in the style of
[GitHub Unwrapped](https://github.com/nikhils4/github-unwrapped) instead of the
two `github-readme-stats` cards it shows today, and he wants to open-source it
so anyone can put the same card on their own profile with one line in their
README.

GitHub Unwrapped is an animated web story. It can't be embedded in a README
(GitHub shows README images through its own image proxy, with no scripts and no
clicks), and its only README embed is a small text badge. gitreel brings the
story into the README as an image that animates by itself.

## 2. What people get

```md
<!-- the animated story: chapters fade from one to the next, looping -->
<img src="https://gitreel-app.vercel.app/api/story/parvez" alt="parvez on GitHub">

<!-- one chapter, still -->
<img src="https://gitreel-app.vercel.app/api/story/parvez?chapter=crown-jewel" alt="parvez's most-starred repo">
```

A wide card (840 x 420), dark and colourful, one colour scheme per chapter,
with embedded fonts so it looks the same everywhere. The look is the mockup
Parvez approved on 2026-12-12 (`story-chapters.png`, `story-animated.svg`).

### Chapters (v1, in default order)

| id | Shows | Visual |
|---|---|---|
| `beginning` | Member number (`#126,749`), join date, days on GitHub, "earlier than 99.96% of GitHub today" | 10 x 10 dot grid, first dot lit |
| `crown-jewel` | Most-starred own repo: name, stars, share of all stars, start date, language | Top 5 repos as bars |
| `languages` | Top languages two ways: by code size and by number of repos | Two bar lists |
| `clock` | Peak commit hour in the person's local time, a label (night owl, early bird, daylight coder, evening coder), weekend share, sample size | 24-hour radial clock |
| `this-year` | Contributions so far this calendar year, best streak this year | Contributions by year, join year to now |
| `summary` | Coder title (e.g. "The Restless Veteran"), one-line tagline, six stat tiles | Monogram + tiles |

## 3. Goals

- One `<img>` line gives anyone their own animated story card.
- `chapter=<id>` gives one chapter as a still image (Parvez's "static specific card" option).
- Options in the link: which chapters and in what order, the still chapter for
  people who have turned off animation, time zone.
- Data at most a day old.
- Looks like the approved mockups; fonts embedded; works in GitHub light and dark themes (the card has its own background).
- Respects "reduce motion": the animated card shows one chapter, still.
- Anyone can run their own copy with a "Deploy to Vercel" button and their own GitHub token.
- Clear credit to GitHub Unwrapped.

## 4. Non-goals (v1)

- Clicking, pausing or stepping through chapters (impossible in a README image).
- Private repositories or private contributions on the public instance.
- Colour themes, light variant, other card sizes.
- A GitHub Action version (possible later; the renderer is written so it can be reused).
- Organisation accounts.
- Analytics, accounts, sign-in.

## 5. Anti-goals (would count as failure even if it "works")

- Becoming another stats service that is often broken because one shared token runs out.
- Exposing the GitHub token in any response, log or error message.
- Looking like GitHub Unwrapped's branding (its name, "No." edition line, its domain, its wording).
- Cards so heavy they slow profile pages down (budget: 160 KB for the story, 75 KB per chapter, plus up to 40 KB when `avatar=1`; the embedded fonts alone are about 55 KB).
- Showing wrong facts with confidence (e.g. a clock built from five commits).

## 6. Constraints

- **Vercel Hobby plan** (free), per month: 1M function invocations, 4 CPU-hours
  active CPU, 100 GB fast data transfer, 1M CDN requests. Going over usually
  pauses the project for up to 30 days, so caching is a requirement, not an
  optimisation.
- **GitHub API:** one token for everyone; 5,000 points an hour for GraphQL and
  5,000 requests an hour for REST.
- **GitHub's image proxy** fetches README images server-side: no scripts, no
  external resources inside the SVG, and slow responses may show as broken
  images. Everything (fonts included) must be inside the SVG, and cached cards
  must come back fast.
- **SVG as an image:** CSS animation and `@media (prefers-reduced-motion)` work;
  JavaScript, external fonts and external images don't.
- **Licences:** GitHub Unwrapped is MIT (2026, Nikhil Singh). Bricolage
  Grotesque and JetBrains Mono are SIL OFL 1.1.

## 7. Approaches considered

| | How people use it | Trade-offs |
|---|---|---|
| A. GitHub Action | Each person adds a workflow to their own profile repo; it writes the images to a branch there | No server or shared limits, but a 5-minute setup per person, and no "one line" embed |
| **B. Hosted on Vercel (chosen)** | One `<img>` line; options in the link | Easiest for people; Parvez runs the service; one shared GitHub token; Hobby limits |
| C. Both | Action plus hosted demo | Most work |

**Chosen: B on Vercel** (Parvez's call), plus a "Deploy your own" button so
heavy users can run a copy with their own token. The renderer is a separate
module with no Vercel dependencies, so an Action (A) can be added later without
rewriting it.

## 8. Decisions

Decided by Parvez:
- Animated story card with an option to show a single chapter still.
- The six chapters above, in that order, with the approved look.
- Open source, hosted on Vercel, named **gitreel**.

My calls (Parvez can overrule any of these):
1. **TypeScript** on Vercel (Node runtime). The Python mock renderer is ported, not reused.
2. **Monogram by default**, built from the first letter of the login and a pattern seeded by the account number. `avatar=1` embeds the person's GitHub picture instead (fetched by the server, embedded as data, adds 10–40 KB).
3. **MIT licence** for gitreel, with GitHub Unwrapped's copyright notice kept for the ported coder-title rules.
4. **Coder titles:** GitHub Unwrapped's scoring rules (which title wins), but the taglines rewritten in gitreel's own words.
5. **Clock from commits, not activity events:** GitHub's GraphQL commit times keep the author's original UTC offset, so local hours come straight from each commit. `tz=<IANA zone>` overrides it (all commits converted to that zone).
6. **Fewer than 20 commits** of the person's own: the clock chapter is left out of the story; asking for it directly gives a "not enough commits yet" card.
7. **Default poster** (the chapter shown when motion is turned off): `summary`.
8. **Chapter timing:** 6 seconds each, 0.6-second crossfade where the next chapter fades in over the previous one.
9. Stars, forks, "repos built" and languages count **own, public, non-fork** repos only.
10. Start on **Hobby**; revisit Pro ($20/month, spending controls instead of a hard pause) if usage nears the limits.

## 9. Design

### 9.1 URL and options

One endpoint: `GET /api/story/NAME` (also `GET /api/story?user=NAME`; the path form wins if both are given)

| Parameter | Values | Default |
|---|---|---|
| `user` | GitHub login (validated: 1–39 chars, letters, digits, single hyphens) | required |
| `chapter` | one chapter id → still image of that chapter | none (animated story) |
| `chapters` | comma-separated ids, in display order | all six |
| `poster` | chapter id shown when motion is reduced | `summary` |
| `tz` | IANA zone, e.g. `America/Los_Angeles` | each commit's own offset |
| `avatar` | `1` to use the GitHub profile picture | monogram |

Unknown or repeated chapter ids are ignored; an empty list falls back to all.
If `poster` isn't among the chapters shown, the last chapter shown is the poster.
Invalid `user` gives an error card (still a valid SVG, HTTP 200, so README
images never show as broken), plus a short cache time.

Also: `GET /` serves a small landing page (what it is, the embed line, a live
example, credits). `GET /api/stats/NAME` returns the computed facts as
JSON (public data only), for checking and for people who want to build on it.
`GET /api/health` reports token rate-limit headroom (no
secrets) for monitoring.

### 9.2 Data

All reads use one GitHub token held in the `GITHUB_TOKEN` environment variable
(fine-grained, no repository access, which still reads public data).

Per person, three GraphQL queries, run in parallel where possible:

1. **Profile and repos:** `databaseId`, `createdAt`, `login`, avatar URL;
   owned public repos (paged, 100 at a time) with `name`, `isFork`,
   `stargazerCount`, `forkCount`, `createdAt`, `pushedAt`,
   `primaryLanguage`, `languages(first: 10) { edges { size node { name } } }`.
2. **Contributions:** one aliased `contributionsCollection(from, to)` per
   calendar year from the join year to now, each returning only
   `contributionCalendar { totalContributions }`, plus one un-ranged
   `contributionsCollection` (GitHub's default: the last 12 months) returning
   the daily calendar. The daily calendar always covers the current calendar
   year to date, so it feeds both this year's streak and the coder title.
3. **Commits for the clock:** for the 15 most recently pushed own repos,
   `defaultBranchRef.target.history(first: 100, author: { id: <user node id> }) { nodes { authoredDate } }`.
   Up to 300 newest commits are used.

Once a day, globally (not per person): the newest GitHub account id, from REST
`/search/users?q=created:>=<yesterday>&sort=joined&order=desc&per_page=1`
(the same method GitHub Unwrapped uses).

Derived facts (all in a pure `compute(raw) -> Stats` function):

- Member number = `databaseId`; earlier-than % = `100 * (1 - id / newestId)`, 2 decimals, capped at 99.99. If the newest-account lookup fails, that line is left out.
- Years and days on GitHub from `createdAt`.
- Crown jewel = own repo with the most stars; share = its stars / all own stars.
- Languages by code = summed `languages` sizes; by repos = count of `primaryLanguage`. Top 4 each, percentages rounded, shares under 0.1% dropped.
- This year = current-year calendar total; best streak = longest run of days with ≥ 1 contribution in the current year.
- This-year headline, first rule that matches: no contributions → "A quiet year."; this year is the biggest of any year and at least 3 times the average of the previous three years → "The comeback."; biggest of any year → "Your biggest year yet."; otherwise → "Still shipping."
- Summary tiles, in order: years on GitHub, repos built, stars, forks, contributions this year, best streak this year. A tile with no data (e.g. no contributions) is replaced by top language by repos.
- Contributions by year from the yearly totals.
- Clock: local hour of each commit (own offset, or `tz`); peak = busiest hour; label by peak (22:00–04:59 night owl, 05:00–09:59 early bird, 10:00–17:59 daylight coder, 18:00–21:59 evening coder); weekend share = Saturday and Sunday commits.
- Coder title and tagline: ported scoring (section 8, call 4). Its inputs follow GitHub Unwrapped: "one-day repos" (last push within a day of creation, repo older than 60 days), "untouched" (no push for 730 days), languages counted by primary language, and the contribution figures (streak, days off, weekend share, best day) from the rolling last-12-months calendar, as GitHub Unwrapped does.

### 9.3 Caching and the GitHub budget

- **Data cache:** each person's raw GitHub data cached for 24 hours, keyed by
  login (lower-cased), so all chapters and option combinations (including
  `tz`) share one fetch; `compute()` runs per request and is cheap.
  Implementation is the builder's choice among Vercel's runtime cache or a small
  KV store; it must survive across function instances.
- **CDN cache:** every image response sends
  `Cache-Control: public, max-age=3600` and
  `CDN-Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800`,
  so the CDN serves a card for a day and refreshes it in the background.
- **When GitHub refuses** (rate limit or outage): serve the last cached data if
  any (even older than a day); otherwise an "unavailable, try later" card with a
  10-minute cache.
- **Budget:** roughly 3 GraphQL queries (estimated under 50 points) per person
  per day, so about 100 people refreshing per hour fit in the 5,000-point budget
  even before caching. The builder measures real costs (`rateLimit { cost }`)
  and records them.
- **Abuse:** caching first. A per-IP firewall rate limit is deferred: almost all
  README traffic arrives from GitHub's image proxy, a handful of IPs, so a per-IP
  limit would throttle the main client. Revisit with real traffic.

### 9.4 Rendering

- Pure functions: `renderChapter(id, stats, options) -> svg string` and
  `renderStory(stats, options) -> svg string`. No I/O, so they can be tested and
  reused by a future Action.
- Card 840 x 420, 28 px corner radius, clipped.
- Fonts: Bricolage Grotesque (400, 600, 800) and JetBrains Mono (400, 600),
  subset ahead of time to printable ASCII plus `·…—–’×` (JetBrains Mono 600 to
  capitals, digits and punctuation, since it is only used for labels), stored
  as WOFF2 in a generated module and embedded as base64 `@font-face` (no
  per-request font work). Only the weights a card uses are embedded.
- The fonts have no star character, so the star next to star counts is drawn
  as a small SVG shape.
- Text widths measured from the font metrics (precomputed advance-width tables)
  so long names shrink to fit instead of overflowing.
- Story animation: CSS keyframes over `chapters x 6 s`; the first chapter is
  shown from the start, middle chapters fade in over the previous one, the last
  fades out over the first; bars, grids and the big numbers animate in at the
  start of their chapter. `prefers-reduced-motion: reduce` stops everything and
  shows only the poster chapter.
- Every piece of text from GitHub (repo names, languages, login) is XML-escaped.
- `<title>` and `aria-label` on the SVG describe the card, e.g. "parvez on GitHub: The Restless Veteran".
- Footer of each chapter: `@login`, "updated <date>", progress dots.

### 9.5 Errors and edge cases

| Case | Behaviour |
|---|---|
| User doesn't exist | "No GitHub user called X" card, 1-hour cache |
| Organisation, not a user | "gitreel shows people, not organisations" card |
| No own public repos | Crown jewel and languages chapters left out |
| Fewer than 20 own commits | Clock left out (call 6) |
| No contributions this year | This-year chapter says so; by-year bars still drawn |
| Account under a year old | "On GitHub" tile in days; by-year bars start at the join year |
| Very long repo or language names | Shrunk to fit, then truncated with an ellipsis |
| GitHub unavailable | Section 9.3 |

### 9.6 Security

- `GITHUB_TOKEN` only in Vercel's encrypted environment variables; never in
  responses, logs or error text.
- Input validation on every parameter; unknown parameters ignored.
- The only outbound requests are to `api.github.com` and, with `avatar=1`,
  `avatars.githubusercontent.com`.
- The repo uses the same protections as network_scanner: Dependabot, CodeQL,
  secret scanning with push protection, pinned actions, zizmor, branch
  protection.

### 9.7 Self-hosting

- "Deploy to Vercel" button in the README: clones the repo into the person's
  Vercel account and asks for `GITHUB_TOKEN`.
- Optional `ALLOWED_USERS` (comma-separated) restricts a private copy to the
  listed logins.
- A self-hosted copy may use a token with access to the owner's private
  repositories; that is the owner's choice and documented as such.

### 9.8 Credits and licences

- README "Credits" section naming GitHub Unwrapped with a link, and saying which
  parts came from it (the idea and look, the coder-title scoring).
- `LICENSE` (MIT) for gitreel, plus `THIRD_PARTY_NOTICES.md` with GitHub
  Unwrapped's MIT notice and the OFL notices for both fonts; font licence files
  shipped with the fonts.

### 9.9 Testing

- Unit tests for `compute()` with fixture data, including every edge case in 9.5.
- Snapshot tests for each chapter's SVG from a fixed fixture.
- A visual check script that renders the cards in headless Chrome inside an
  `<img>` (as GitHub does) and saves PNGs, including frames of the animation and
  the reduced-motion view.
- A size check that fails if a card is over its budget (section 5).

### 9.10 Rollout

1. Parvez creates the empty public repo `parvez/gitreel` and adds it to the Claude app.
2. Build in pull requests; security setup on the repo (as for network_scanner).
3. Parvez creates the fine-grained token; the Vercel project `gitreel` is linked to the repo and the token is added as an environment variable.
4. Deploy; check Parvez's card and a few other public profiles; measure query costs.
5. Pull request to `parvez/parvez` replacing the two stats cards with the gitreel story.

## 10. Left to the builder

- Next.js route handlers or plain Vercel functions.
- The data-cache mechanism (section 9.3).
- Exact GraphQL query shapes and paging, within section 9.2.
- File layout, test framework, lint setup.
- Wording of error cards and the landing page.

## 11. Open questions for Parvez

None blocking. Section 8's "my calls" are the items to check.
