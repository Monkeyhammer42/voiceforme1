import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { Layout } from "@/components/Layout";
import { apiJson } from "@/api/client";

interface TrendRow {
  issueId: string;
  slug: string;
  title: string;
  totalVotes: number;
  mindChangedPercent: number;
}

export default function TrendsPage() {
  const q = useQuery({
    queryKey: ["stats", "trends"],
    queryFn: async () => {
      const res = await apiJson<{ data: TrendRow[] }>("/stats/trends?limit=20");
      return res.data;
    },
  });

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-2">Trends</h1>
      <p className="text-zinc-600 text-sm mb-8">
        Issues with the most recorded standard ballots and mind-change signal.
      </p>
      {q.isLoading && <p className="text-zinc-500 text-sm">Loading…</p>}
      {q.error && (
        <p className="text-red-600 text-sm">
          {q.error instanceof Error ? q.error.message : "Failed to load"}
        </p>
      )}
      {q.data && (
        <ul className="space-y-2">
          {q.data.map((row, i) => (
            <li
              key={row.issueId}
              className="flex items-center justify-between rounded-lg border border-zinc-200 bg-white px-4 py-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-zinc-400 text-sm w-5">{i + 1}</span>
                <Link href={`/issue/${row.slug}`}>
                  <a className="font-medium text-zinc-900 truncate hover:underline">
                    {row.title}
                  </a>
                </Link>
              </div>
              <div className="text-right text-xs text-zinc-600 shrink-0 ml-2">
                <div>{row.totalVotes} std. votes</div>
                <div>{row.mindChangedPercent.toFixed(0)}% mind change</div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Layout>
  );
}
