/** A fake api.github.com for tests: answers by what the request asks for. */

export interface FakeOptions {
  owner?: "User" | "Organization" | null;
  status?: number;
  headers?: Record<string, string>;
  repos?: number;
  failCommits?: boolean;
  graphqlErrors?: { type?: string; message: string }[];
}

export interface FakeGitHub {
  fetch: typeof fetch;
  calls: { url: string; body: string; auth: string | null }[];
}

const repo = (i: number) => ({
  id: `R_${i}`,
  name: i === 0 ? "network_scanner" : `repo-${i}`,
  isFork: i % 5 === 4,
  stargazerCount: i === 0 ? 215 : 1,
  forkCount: i === 0 ? 30 : 0,
  createdAt: "2023-12-07T19:12:00Z",
  pushedAt: "2026-12-01T05:10:00Z",
  primaryLanguage: i % 3 === 0 ? { name: "Python" } : { name: "JavaScript" },
  languages: { edges: [{ size: 1000 + i, node: { name: "Python" } }] },
});

export function fakeGitHub(o: FakeOptions = {}): FakeGitHub {
  const calls: FakeGitHub["calls"] = [];
  const total = o.repos ?? 7;
  const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

  const f = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = String(input instanceof Request ? input.url : input);
    const body = typeof init?.body === "string" ? init.body : "";
    const auth = new Headers(init?.headers).get("authorization");
    calls.push({ url, body, auth });
    if (o.status && o.status !== 200) return json({ message: "nope" }, o.status, o.headers);
    if (url.includes("/search/users")) return json({ items: [{ id: 290000000 }] });
    if (o.graphqlErrors) return json({ errors: o.graphqlErrors });
    const q = JSON.parse(body) as { query: string; variables: Record<string, unknown> };
    if (q.query.includes("repositoryOwner")) {
      if (o.owner === null) return json({ data: { repositoryOwner: null } });
      if (o.owner === "Organization") return json({ data: { repositoryOwner: { __typename: "Organization" } } });
      const after = (q.variables.after as string | null) ?? null;
      const start = after ? Number(after) : 0;
      const nodes = Array.from({ length: Math.min(100, total - start) }, (_, k) => repo(start + k));
      const next = start + nodes.length;
      return json({
        data: {
          repositoryOwner: {
            __typename: "User",
            id: "U_parvez",
            databaseId: 126749,
            login: "parvez",
            createdAt: "2009-09-14T18:00:00Z",
            avatarUrl: "https://avatars.githubusercontent.com/u/126749?s=160&v=4",
            repositories: { pageInfo: { hasNextPage: next < total, endCursor: String(next) }, nodes },
          },
        },
      });
    }
    if (q.query.includes("contributionCalendar")) {
      const years: Record<string, unknown> = {};
      for (let y = 2009; y <= 2026; y++) years[`y${y}`] = { contributionCalendar: { totalContributions: y === 2026 ? 26 : 1 } };
      return json({
        data: {
          user: {
            ...years,
            cal: {
              contributionCalendar: {
                weeks: [
                  { contributionDays: [{ date: "2026-12-06", contributionCount: 2 }, { date: "2026-12-07", contributionCount: 0 }] },
                  { contributionDays: [{ date: "2026-12-08", contributionCount: 3 }] },
                ],
              },
            },
          },
        },
      });
    }
    if (q.query.includes("history")) {
      if (o.failCommits) return json({ message: "boom" }, 502);
      const ids = q.variables.ids as string[];
      return json({
        data: {
          nodes: ids.map(() => ({
            defaultBranchRef: { target: { history: { nodes: [{ authoredDate: "2026-12-01T23:30:00-08:00" }, { authoredDate: "2026-12-02T00:10:00-08:00" }] } } },
          })),
        },
      });
    }
    return json({ message: "unexpected" }, 500);
  };
  return { fetch: f as typeof fetch, calls };
}
