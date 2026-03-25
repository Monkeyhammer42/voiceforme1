import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { apiJson, ApiError } from "@/api/client";

export default function SubmitPage() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [scope, setScope] = useState<"national" | "local">("national");
  const [region, setRegion] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      apiJson<{ data: { id: string; slug: string } }>("/issues", {
        method: "POST",
        body: JSON.stringify({
          title,
          summary,
          scope,
          region: scope === "local" ? region || undefined : undefined,
          allowedVoteTypes: ["standard", "ranked", "prediction"],
        }),
      }),
    onSuccess: (res) => {
      setMsg(`Draft created. Slug: ${res.data.slug}. It will be reviewed.`);
      qc.invalidateQueries({ queryKey: ["issues"] });
      setTitle("");
      setSummary("");
      setRegion("");
    },
    onError: (e) => {
      setMsg(
        e instanceof ApiError ? e.message : "Could not submit. Try again."
      );
    },
  });

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-2">
        Propose an issue
      </h1>
      <p className="text-zinc-600 text-sm mb-6">
        Draft issues stay private until moderation. Neutral wording is required.
      </p>
      <form
        className="space-y-4 max-w-lg"
        onSubmit={(e) => {
          e.preventDefault();
          setMsg(null);
          mutation.mutate();
        }}
      >
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Title
          </label>
          <input
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
            minLength={5}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Summary
          </label>
          <textarea
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm min-h-[100px]"
            value={summary}
            onChange={(e) => setSummary(e.target.value)}
            required
            minLength={10}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Scope
          </label>
          <select
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={scope}
            onChange={(e) =>
              setScope(e.target.value as "national" | "local")
            }
          >
            <option value="national">National</option>
            <option value="local">Local</option>
          </select>
        </div>
        {scope === "local" && (
          <div>
            <label className="block text-sm font-medium text-zinc-700 mb-1">
              Region
            </label>
            <input
              className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
              value={region}
              onChange={(e) => setRegion(e.target.value)}
              placeholder="e.g. Greater Manchester"
            />
          </div>
        )}
        <button
          type="submit"
          disabled={mutation.isPending}
          className="rounded-md bg-zinc-900 text-white px-4 py-2 text-sm font-medium hover:bg-zinc-800 disabled:opacity-50"
        >
          {mutation.isPending ? "Submitting…" : "Submit draft"}
        </button>
      </form>
      {msg && (
        <p className="mt-4 text-sm text-zinc-700 bg-zinc-100 rounded-md p-3">
          {msg}
        </p>
      )}
    </Layout>
  );
}
