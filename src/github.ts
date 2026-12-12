import type { RawData, RawRepo } from "./types.js";

/** Reads public GitHub data for one person: three GraphQL requests and one cached REST search. */

const API = "https://api.github.com";
const TIMEOUT_MS = 8000;
const MAX_REPO_PAGES = 5;
const CLOCK_REPOS = 15;

export type FetchResult = { kind: "ok"; raw: RawData } | { kind: "not-found" } | { kind: "organisation" };

export class GitHubError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly rateLimited: boolean,
  ) {
    super(message);
    this.name = "GitHubError";
  }
}

export interface GitHubDeps {
  token: string;
  fetch: typeof fetch;
  now: Date;
}

function headers(token: string): Record<string, string> {
  return {
    authorization: `bearer ${token}`,
    accept: "application/vnd.github+json",
    "x-github-api-version": "2022-11-28",
    "user-agent": "gitreel (+https://github.com/parvez/gitreel)",
  };
}

/** Error text never includes the token or the response body, only status and error types. */
function httpError(res: Response): GitHubError {
  const remaining = res.headers.get("x-ratelimit-remaining");
  const limited = res.status === 429 || ((res.status === 403 || res.status === 429) && (remaining === "0" || res.headers.has("retry-after")));
  return new GitHubError(`GitHub answered HTTP ${res.status}`, res.status, limited);
}

interface GqlError {
  type?: string;
  message?: string;
}

async function graphql<T>(deps: GitHubDeps, query: string, variables: Record<string, unknown>): Promise<{ data: T | null; errors: GqlError[] }> {
  const res = await deps.fetch(`${API}/graphql`, {
    method: "POST",
    headers: { ...headers(deps.token), "content-type": "application/json" },
    body: JSON.stringify({ query, variables }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw httpError(res);
  const body = (await res.json()) as { data?: T | null; errors?: GqlError[] };
  const errors = body.errors ?? [];
  if (!body.data) {
    const limited = errors.some((e) => e.type === "RATE_LIMITED");
    const types = [...new Set(errors.map((e) => e.type ?? "ERROR"))].join(", ");
    throw new GitHubError(`GitHub GraphQL error: ${types || "no data"}`, 200, limited);
  }
  return { data: body.data, errors };
}

const PROFILE = `query($login: String!, $after: String) {
  repositoryOwner(login: $login) {
    __typename
    ... on User {
      id
      databaseId
      login
      createdAt
      avatarUrl(size: 160)
      repositories(first: 100, after: $after, ownerAffiliations: [OWNER], privacy: PUBLIC, orderBy: {field: PUSHED_AT, direction: DESC}) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          name
          isFork
          stargazerCount
          forkCount
          createdAt
          pushedAt
          primaryLanguage { name }
          languages(first: 10, orderBy: {field: SIZE, direction: DESC}) { edges { size node { name } } }
        }
      }
    }
  }
}`;

interface RepoNode {
  id: string;
  name: string;
  isFork: boolean;
  stargazerCount: number;
  forkCount: number;
  createdAt: string;
  pushedAt: string | null;
  primaryLanguage: { name: string } | null;
  languages: { edges: { size: number; node: { name: string } }[] } | null;
}

interface ProfileData {
  repositoryOwner:
    | null
    | { __typename: "Organization" }
    | {
        __typename: "User";
        id: string;
        databaseId: number;
        login: string;
        createdAt: string;
        avatarUrl: string;
        repositories: { pageInfo: { hasNextPage: boolean; endCursor: string | null }; nodes: (RepoNode | null)[] };
      };
}

function contributionsQuery(fromYear: number, now: Date): string {
  const thisYear = now.getUTCFullYear();
  const years: string[] = [];
  for (let y = fromYear; y <= thisYear; y++) {
    const to = y === thisYear ? now.toISOString() : `${y}-12-31T23:59:59Z`;
    years.push(`y${y}: contributionsCollection(from: "${y}-01-01T00:00:00Z", to: "${to}") { contributionCalendar { totalContributions } }`);
  }
  return `query($login: String!) {
  user(login: $login) {
    cal: contributionsCollection { contributionCalendar { weeks { contributionDays { date contributionCount } } } }
    ${years.join("\n    ")}
  }
}`;
}

type ContribData = {
  user: (Record<string, { contributionCalendar: { totalContributions?: number; weeks?: { contributionDays: { date: string; contributionCount: number }[] }[] } } | null>) | null;
};

const COMMITS = `query($ids: [ID!]!, $uid: ID!) {
  nodes(ids: $ids) {
    ... on Repository {
      defaultBranchRef { target { ... on Commit { history(first: 100, author: {id: $uid}) { nodes { authoredDate } } } } }
    }
  }
}`;

type CommitData = {
  nodes: ({ defaultBranchRef: { target: { history?: { nodes: { authoredDate: string }[] } } | null } | null } | null)[];
};

export async function fetchUser(login: string, deps: GitHubDeps & { newestId: number | null }): Promise<FetchResult> {
  const first = await graphql<ProfileData>(deps, PROFILE, { login, after: null });
  const owner = first.data!.repositoryOwner;
  if (!owner) return { kind: "not-found" };
  if (owner.__typename === "Organization") return { kind: "organisation" };
  if (owner.__typename !== "User") return { kind: "not-found" };

  const nodes: RepoNode[] = owner.repositories.nodes.filter((n): n is RepoNode => !!n);
  let page = owner.repositories.pageInfo;
  for (let i = 1; i < MAX_REPO_PAGES && page.hasNextPage; i++) {
    const next = await graphql<ProfileData>(deps, PROFILE, { login, after: page.endCursor });
    const o = next.data!.repositoryOwner;
    if (!o || o.__typename !== "User") break;
    nodes.push(...o.repositories.nodes.filter((n): n is RepoNode => !!n));
    page = o.repositories.pageInfo;
  }

  const joinYear = new Date(owner.createdAt).getUTCFullYear();
  const clockIds = nodes.filter((n) => !n.isFork).slice(0, CLOCK_REPOS).map((n) => n.id);

  const [contrib, commitTimes] = await Promise.all([
    graphql<ContribData>(deps, contributionsQuery(joinYear, deps.now), { login }),
    clockIds.length ? fetchCommitTimes(deps, clockIds, owner.id) : Promise.resolve([]),
  ]);

  const user = contrib.data!.user ?? {};
  const days: RawData["days"] = [];
  for (const w of user["cal"]?.contributionCalendar.weeks ?? []) {
    for (const d of w.contributionDays) days.push({ date: d.date, count: d.contributionCount });
  }
  const yearTotals: RawData["yearTotals"] = [];
  for (let y = joinYear; y <= deps.now.getUTCFullYear(); y++) {
    yearTotals.push({ year: y, total: user[`y${y}`]?.contributionCalendar.totalContributions ?? 0 });
  }

  const repos: RawRepo[] = nodes.map((n) => ({
    name: n.name,
    isFork: n.isFork,
    stars: n.stargazerCount,
    forks: n.forkCount,
    createdAt: n.createdAt,
    pushedAt: n.pushedAt ?? n.createdAt,
    language: n.primaryLanguage?.name ?? null,
    languages: (n.languages?.edges ?? []).map((e) => ({ name: e.node.name, size: e.size })),
  }));

  return {
    kind: "ok",
    raw: {
      login: owner.login,
      databaseId: owner.databaseId,
      createdAt: owner.createdAt,
      avatarUrl: owner.avatarUrl,
      repos,
      yearTotals,
      days,
      commitTimes,
      newestId: deps.newestId,
      fetchedAt: deps.now.toISOString(),
    },
  };
}

/** Commit times for the clock. A failure here only hides the clock. */
async function fetchCommitTimes(deps: GitHubDeps, ids: string[], uid: string): Promise<string[]> {
  try {
    const r = await graphql<CommitData>(deps, COMMITS, { ids, uid });
    const out: string[] = [];
    for (const n of r.data!.nodes) for (const c of n?.defaultBranchRef?.target?.history?.nodes ?? []) out.push(c.authoredDate);
    return out;
  } catch (e) {
    if (e instanceof GitHubError && e.rateLimited) throw e;
    return [];
  }
}

/** Id of the newest GitHub account, for "earlier than X% of GitHub". Never throws. */
export async function fetchNewestId(deps: GitHubDeps): Promise<number | null> {
  try {
    const since = new Date(deps.now.getTime() - 86_400_000).toISOString().slice(0, 10);
    const q = new URLSearchParams({ q: `created:>=${since}`, sort: "joined", order: "desc", per_page: "1" });
    const res = await deps.fetch(`${API}/search/users?${q}`, { headers: headers(deps.token), signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return null;
    const body = (await res.json()) as { items?: { id?: number }[] };
    const id = body.items?.[0]?.id;
    return typeof id === "number" && id > 0 ? id : null;
  } catch {
    return null;
  }
}

/** How much of the hourly GraphQL budget is left. */
export async function fetchRateLimit(deps: GitHubDeps): Promise<{ limit: number; remaining: number; resetAt: string }> {
  const r = await graphql<{ rateLimit: { limit: number; remaining: number; resetAt: string } }>(deps, "query { rateLimit { limit remaining resetAt } }", {});
  return r.data!.rateLimit;
}
