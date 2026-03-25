import { useState, useEffect } from "react";
import { useParams, Link } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { apiJson, ApiError } from "@/api/client";
import { useEnsureUser } from "@/hooks/useEnsureUser";

type StandardOption =
  | "increase"
  | "maintain"
  | "decrease"
  | "abolish"
  | "unsure";

const OPTIONS: StandardOption[] = [
  "increase",
  "maintain",
  "decrease",
  "abolish",
  "unsure",
];

export default function IssuePage() {
  const { slug } = useParams();
  const { userId, loading: userLoading, error: userErr } = useEnsureUser();
  const qc = useQueryClient();

  const issueQ = useQuery({
    queryKey: ["issue", slug],
    queryFn: async () => {
      const res = await apiJson<{
        data: {
          id: string;
          title: string;
          summary: string;
          allowedVoteTypes: string[];
          facts: { id: string; statement: string; sourceLabel: string; sourceUrl: string | null }[];
          variants: { id: string; label: string; questionText: string; isDefault: boolean }[];
          arguments: { id: string; side: string; text: string; upvotes: number }[];
          policyComparisons: { title: string; policyDecision: string; sourceLabel: string }[];
        };
      }>(`/issues/${slug}`);
      return res.data;
    },
  });

  const [evidenceDone, setEvidenceDone] = useState(false);
  const [phase, setPhase] = useState<"before_evidence" | "after_evidence">(
    "before_evidence"
  );
  const [variantId, setVariantId] = useState<string | undefined>();
  const [option, setOption] = useState<StandardOption | null>(null);
  const [confidence, setConfidence] = useState<"low" | "medium" | "high">(
    "medium"
  );
  const [voteMsg, setVoteMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!issueQ.data?.variants?.length) return;
    if (variantId) return;
    const d =
      issueQ.data.variants.find((v) => v.isDefault) ?? issueQ.data.variants[0];
    if (d) setVariantId(d.id);
  }, [issueQ.data, variantId]);

  const evidenceMutation = useMutation({
    mutationFn: async () => {
      if (!issueQ.data || !userId) throw new Error("Not ready");
      return apiJson(`/issues/${issueQ.data.id}/evidence-viewed`, {
        method: "POST",
        body: JSON.stringify({ userId }),
      });
    },
    onSuccess: () => {
      setEvidenceDone(true);
      qc.invalidateQueries({ queryKey: ["issue", slug] });
    },
  });

  const voteMutation = useMutation({
    mutationFn: async () => {
      if (!issueQ.data || !userId || !option) throw new Error("Incomplete");
      return apiJson("/votes/standard", {
        method: "POST",
        body: JSON.stringify({
          issueId: issueQ.data.id,
          userId,
          variantId,
          option,
          confidence,
          phase,
          hasViewedEvidence: evidenceDone,
        }),
      });
    },
    onSuccess: () => {
      setVoteMsg("Vote recorded. You can switch to post-evidence phase or see results.");
      qc.invalidateQueries({ queryKey: ["issue", slug] });
      qc.invalidateQueries({ queryKey: ["stats"] });
    },
    onError: (e) => {
      setVoteMsg(
        e instanceof ApiError ? e.message : "Could not record vote."
      );
    },
  });

  if (userLoading || issueQ.isLoading) {
    return (
      <Layout>
        <p className="text-zinc-500 text-sm">Loading…</p>
      </Layout>
    );
  }
  if (userErr) {
    return (
      <Layout>
        <p className="text-red-600 text-sm">{userErr}</p>
      </Layout>
    );
  }
  if (issueQ.error || !issueQ.data) {
    return (
      <Layout>
        <p className="text-red-600 text-sm">Issue not found.</p>
      </Layout>
    );
  }

  const issue = issueQ.data;
  const defaultVariant = issue.variants.find((v) => v.isDefault) ?? issue.variants[0];

  return (
    <Layout>
      <p className="text-xs text-zinc-500 mb-2">
        <Link href="/">
          <a className="hover:underline">Home</a>
        </Link>{" "}
        / {issue.title}
      </p>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-3">{issue.title}</h1>
      <p className="text-zinc-700 text-sm leading-relaxed mb-8">{issue.summary}</p>

      <section className="mb-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Evidence
        </h2>
        <ul className="space-y-4">
          {issue.facts.map((f) => (
            <li
              key={f.id}
              className="rounded-lg border border-zinc-200 bg-white p-4 text-sm"
            >
              <p className="text-zinc-900">{f.statement}</p>
              <p className="text-zinc-500 mt-2 text-xs">
                Source: {f.sourceLabel}
                {f.sourceUrl && (
                  <>
                    {" "}
                    <a
                      href={f.sourceUrl}
                      className="text-blue-700 hover:underline"
                      target="_blank"
                      rel="noreferrer"
                    >
                      link
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-md bg-zinc-900 text-white px-4 py-2 text-sm"
            onClick={() => evidenceMutation.mutate()}
            disabled={evidenceMutation.isPending}
          >
            I’ve read the evidence
          </button>
          <button
            type="button"
            className="text-sm text-zinc-600 underline"
            onClick={() => setEvidenceDone(false)}
          >
            Skip for now
          </button>
        </div>
      </section>

      {issue.policyComparisons.length > 0 && (
        <section className="mb-10">
          <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
            Policy context
          </h2>
          <ul className="space-y-2 text-sm">
            {issue.policyComparisons.map((p) => (
              <li key={p.title} className="rounded-md bg-zinc-100 px-3 py-2">
                <span className="font-medium">{p.title}</span> — {p.policyDecision}{" "}
                <span className="text-zinc-500">({p.sourceLabel})</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mb-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Vote
        </h2>
        {issue.variants.length > 0 && (
          <div className="mb-4">
            <label className="block text-xs text-zinc-600 mb-1">
              Question framing (bias testing)
            </label>
            <select
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
              value={variantId ?? defaultVariant?.id ?? ""}
              onChange={(e) => setVariantId(e.target.value)}
            >
              {issue.variants.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label}: {v.questionText.slice(0, 80)}
                  {v.questionText.length > 80 ? "…" : ""}
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mb-4">
          {OPTIONS.map((o) => (
            <button
              key={o}
              type="button"
              onClick={() => setOption(o)}
              className={`rounded-full px-3 py-1.5 text-sm border ${
                option === o
                  ? "border-zinc-900 bg-zinc-900 text-white"
                  : "border-zinc-300 bg-white text-zinc-800"
              }`}
            >
              {o}
            </button>
          ))}
        </div>

        <div className="mb-4">
          <label className="block text-xs text-zinc-600 mb-1">Phase</label>
          <select
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={phase}
            onChange={(e) =>
              setPhase(e.target.value as typeof phase)
            }
          >
            <option value="before_evidence">Before evidence (gut)</option>
            <option value="after_evidence">After evidence</option>
          </select>
        </div>

        <div className="mb-4">
          <label className="block text-xs text-zinc-600 mb-1">Confidence</label>
          <select
            className="rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={confidence}
            onChange={(e) =>
              setConfidence(e.target.value as typeof confidence)
            }
          >
            <option value="low">Low (weight 0.5)</option>
            <option value="medium">Medium (1)</option>
            <option value="high">High (1.5)</option>
          </select>
        </div>

        <button
          type="button"
          disabled={!option || voteMutation.isPending}
          onClick={() => {
            setVoteMsg(null);
            voteMutation.mutate();
          }}
          className="rounded-md bg-zinc-900 text-white px-4 py-2 text-sm font-medium disabled:opacity-50"
        >
          {voteMutation.isPending ? "Submitting…" : "Submit vote"}
        </button>
        {voteMsg && (
          <p className="mt-3 text-sm text-zinc-700">{voteMsg}</p>
        )}
      </section>

      <section className="mb-10">
        <h2 className="text-sm font-medium uppercase tracking-wide text-zinc-500 mb-3">
          Structured arguments
        </h2>
        <div className="grid md:grid-cols-2 gap-4">
          <div>
            <h3 className="text-xs font-medium text-green-800 mb-2">For</h3>
            <ul className="space-y-2 text-sm">
              {issue.arguments
                .filter((a) => a.side === "for")
                .map((a) => (
                  <li key={a.id} className="rounded border border-zinc-200 p-2">
                    {a.text}
                    <span className="text-zinc-400 text-xs ml-2">
                      ↑{a.upvotes}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
          <div>
            <h3 className="text-xs font-medium text-amber-900 mb-2">Against</h3>
            <ul className="space-y-2 text-sm">
              {issue.arguments
                .filter((a) => a.side === "against")
                .map((a) => (
                  <li key={a.id} className="rounded border border-zinc-200 p-2">
                    {a.text}
                    <span className="text-zinc-400 text-xs ml-2">
                      ↑{a.upvotes}
                    </span>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      </section>

      <div className="flex gap-4">
        <Link href={`/results/${slug}`}>
          <a className="text-sm font-medium text-blue-700 hover:underline">
            Open results & transparency →
          </a>
        </Link>
      </div>
    </Layout>
  );
}
