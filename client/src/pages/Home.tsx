import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { apiJson } from "@/api/client";

interface IssueRow {
  id: string;
  slug: string;
  title: string;
  summary: string;
  scope: string;
  region: string | null;
  totalVotes: number;
  publishedAt: string | null;
  createdAt: string;
}

function useIssues(sort: "trending" | "newest", scope?: string) {
  return useQuery({
    queryKey: ["issues", sort, scope],
    queryFn: async () => {
      const q = new URLSearchParams({
        status: "live",
        sort,
        limit: "20",
      });
      if (scope) q.set("scope", scope);
      const res = await apiJson<{ data: IssueRow[] }>(`/issues?${q}`);
      return res.data;
    },
  });
}

export default function Home() {
  const trending = useIssues("trending");
  const newest = useIssues("newest");
  const local = useIssues("trending", "local");

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-2">
        Live issues
      </h1>
      <p className="text-zinc-600 text-sm mb-8">
        Vote, read evidence, and explore how opinion shifts when context is
        shared.
      </p>

      <section className="mb-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Trending
        </h2>
        <IssueList query={trending} />
      </section>

      <section className="mb-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Newest
        </h2>
        <IssueList query={newest} />
      </section>

      <section>
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Local
        </h2>
        <IssueList query={local} empty="No local issues yet." />
      </section>
    </Layout>
  );
}

function IssueList({
  query,
  empty,
}: {
  query: ReturnType<typeof useIssues>;
  empty?: string;
}) {
  if (query.isLoading) {
    return <p className="text-zinc-500 text-sm">Loading…</p>;
  }
  if (query.error) {
    return (
      <p className="text-red-600 text-sm">
        {query.error instanceof Error ? query.error.message : "Failed to load"}
      </p>
    );
  }
  const rows = query.data ?? [];
  if (!rows.length) {
    return (
      <p className="text-zinc-500 text-sm">{empty ?? "Nothing here yet."}</p>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((issue) => (
        <li key={issue.id}>
          <Link href={`/issue/${issue.slug}`}>
            <a className="block rounded-lg border border-zinc-200 bg-white p-4 shadow-sm hover:border-zinc-300 transition-colors">
              <div className="flex justify-between gap-2 items-start">
                <span className="font-medium text-zinc-900">{issue.title}</span>
                <span className="text-xs text-zinc-500 whitespace-nowrap">
                  {issue.totalVotes} votes
                </span>
              </div>
              <p className="text-sm text-zinc-600 mt-1 line-clamp-2">
                {issue.summary}
              </p>
              <div className="mt-2 flex gap-2 text-xs text-zinc-500">
                <span className="uppercase">{issue.scope}</span>
                {issue.region && <span>{issue.region}</span>}
              </div>
            </a>
          </Link>
        </li>
      ))}
    </ul>
  );
}
