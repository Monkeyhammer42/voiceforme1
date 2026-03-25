import { useParams, Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Layout } from "@/components/Layout";
import { apiJson } from "@/api/client";

export default function ResultsPage() {
  const { slug } = useParams();

  const issueQ = useQuery({
    queryKey: ["issue", slug],
    queryFn: async () => {
      const res = await apiJson<{ data: { id: string; title: string } }>(
        `/issues/${slug}`
      );
      return res.data;
    },
  });

  const statsQ = useQuery({
    queryKey: ["stats", issueQ.data?.id],
    enabled: !!issueQ.data?.id,
    queryFn: async () => {
      const id = issueQ.data!.id;
      const res = await apiJson<{
        data: {
          totalVotes: number;
          increaseCount: number;
          maintainCount: number;
          decreaseCount: number;
          abolishCount: number;
          unsureCount: number;
          lowConfidenceCount: number;
          mediumConfidenceCount: number;
          highConfidenceCount: number;
          mindChangedPercent: number;
          evidenceViewedCount: number;
          manipulationFlags: {
            id: string;
            flagType: string;
            severity: string;
          }[];
        };
      }>(`/stats/issue/${id}`);
      return res.data;
    },
  });

  const seriesQ = useQuery({
    queryKey: ["timeseries", issueQ.data?.id],
    enabled: !!issueQ.data?.id,
    queryFn: async () => {
      const id = issueQ.data!.id;
      const res = await apiJson<{
        data: { date: string; option: string | null; count: string }[];
      }>(`/stats/issue/${id}/timeseries?days=30`);
      return res.data;
    },
  });

  const biasQ = useQuery({
    queryKey: ["bias", issueQ.data?.id],
    enabled: !!issueQ.data?.id,
    queryFn: async () => {
      const id = issueQ.data!.id;
      const res = await apiJson<{
        data: {
          variantId: string | null;
          option: string | null;
          count: string;
        }[];
      }>(`/stats/issue/${id}/bias`);
      return res.data;
    },
  });

  if (issueQ.isLoading) {
    return (
      <Layout>
        <p className="text-zinc-500 text-sm">Loading…</p>
      </Layout>
    );
  }
  if (!issueQ.data) {
    return (
      <Layout>
        <p className="text-red-600 text-sm">Not found.</p>
      </Layout>
    );
  }

  const chartRows = normalizeTimeseries(seriesQ.data ?? []);

  return (
    <Layout>
      <p className="text-xs text-zinc-500 mb-2">
        <Link href={`/issue/${slug}`}>
          <a className="hover:underline">Issue</a>
        </Link>{" "}
        / Results
      </p>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-2">
        {issueQ.data.title}
      </h1>
      <p className="text-zinc-600 text-sm mb-8">
        Transparency panel: aggregates only; individual ballots stay anonymous.
      </p>

      {statsQ.data && (
        <section className="mb-8 grid sm:grid-cols-2 gap-4">
          <StatCard label="Standard ballots (in stats row)" value={statsQ.data.totalVotes} />
          <StatCard
            label="Mind change (both phases)"
            value={`${statsQ.data.mindChangedPercent.toFixed(1)}%`}
          />
          <StatCard
            label="Evidence viewers (users)"
            value={statsQ.data.evidenceViewedCount}
          />
          <StatCard
            label="Confidence split (L/M/H)"
            value={`${statsQ.data.lowConfidenceCount} / ${statsQ.data.mediumConfidenceCount} / ${statsQ.data.highConfidenceCount}`}
          />
        </section>
      )}

      <section className="mb-8">
        <h2 className="text-sm font-medium text-zinc-700 mb-2">Option mix</h2>
        {statsQ.data && (
          <ul className="text-sm text-zinc-700 space-y-1">
            <li>Increase: {statsQ.data.increaseCount}</li>
            <li>Maintain: {statsQ.data.maintainCount}</li>
            <li>Decrease: {statsQ.data.decreaseCount}</li>
            <li>Abolish: {statsQ.data.abolishCount}</li>
            <li>Unsure: {statsQ.data.unsureCount}</li>
          </ul>
        )}
      </section>

      <section className="mb-8">
        <h2 className="text-sm font-medium text-zinc-700 mb-2">
          Activity over time (standard votes)
        </h2>
        <div className="h-64 w-full">
          {chartRows.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartRows}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e4e4e7" />
                <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="increase" stroke="#18181b" dot={false} />
                <Line type="monotone" dataKey="maintain" stroke="#71717a" dot={false} />
                <Line type="monotone" dataKey="decrease" stroke="#a1a1aa" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-zinc-500 text-sm">Not enough time-series data yet.</p>
          )}
        </div>
      </section>

      <section className="mb-8">
        <h2 className="text-sm font-medium text-zinc-700 mb-2">
          Wording / variant divergence (bias signal)
        </h2>
        {biasQ.data?.length ? (
          <ul className="text-xs text-zinc-600 space-y-1 font-mono">
            {biasQ.data.map((b, i) => (
              <li key={i}>
                variant {b.variantId ?? "∅"} · {b.option ?? "?"} · {b.count}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-zinc-500 text-sm">No variant splits yet.</p>
        )}
      </section>

      <section>
        <h2 className="text-sm font-medium text-zinc-700 mb-2">
          Integrity flags
        </h2>
        {statsQ.data?.manipulationFlags?.length ? (
          <ul className="space-y-2">
            {statsQ.data.manipulationFlags.map((f) => (
              <li
                key={f.id}
                className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
              >
                {f.flagType} ({f.severity})
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-zinc-500 text-sm">No active flags.</p>
        )}
      </section>

      <p className="mt-8 text-xs text-zinc-500">
        Limitations: self-selected participants; weights reflect stated confidence,
        not ground truth. Use exports for research with care.
      </p>
    </Layout>
  );
}

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-white p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-lg font-semibold text-zinc-900 mt-1">{value}</p>
    </div>
  );
}

function normalizeTimeseries(
  rows: { date: string; option: string | null; count: string }[]
) {
  const byDate: Record<
    string,
    {
      date: string;
      increase: number;
      maintain: number;
      decrease: number;
      abolish: number;
      unsure: number;
    }
  > = {};

  for (const r of rows) {
    const d = r.date.trim();
    if (!byDate[d]) {
      byDate[d] = {
        date: d,
        increase: 0,
        maintain: 0,
        decrease: 0,
        abolish: 0,
        unsure: 0,
      };
    }
    const c = parseInt(r.count, 10) || 0;
    const o = r.option ?? "unsure";
    if (o === "increase") byDate[d].increase += c;
    else if (o === "maintain") byDate[d].maintain += c;
    else if (o === "decrease") byDate[d].decrease += c;
    else if (o === "abolish") byDate[d].abolish += c;
    else byDate[d].unsure += c;
  }

  return Object.values(byDate).sort((a, b) => a.date.localeCompare(b.date));
}
