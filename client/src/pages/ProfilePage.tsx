import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/Layout";
import { apiJson, ApiError } from "@/api/client";
import { useUserStore } from "@/store/userStore";
import { useEnsureUser } from "@/hooks/useEnsureUser";

export default function ProfilePage() {
  const { loading, error, userId } = useEnsureUser();
  const { postcodePrefix, setPostcodePrefix } = useUserStore();
  const [prefix, setPrefix] = useState(postcodePrefix ?? "");
  const [ageBand, setAgeBand] = useState("");
  const [tenure, setTenure] = useState<"" | "renter" | "owner" | "other">("");
  const qc = useQueryClient();

  const userQ = useQuery({
    queryKey: ["user", userId],
    enabled: !!userId,
    queryFn: async () => {
      const res = await apiJson<{
        data: {
          id: string;
          anonymousId: string;
          reputationScore: number;
          postcodePrefix: string | null;
          ageBand: string | null;
          tenureType: string | null;
          reputationHistory: { action: string; points: number; createdAt: string }[];
        };
      }>(`/users/${userId}`);
      return res.data;
    },
  });

  useEffect(() => {
    setPrefix(postcodePrefix ?? "");
  }, [postcodePrefix]);

  useEffect(() => {
    if (!userQ.data) return;
    if (userQ.data.postcodePrefix) setPrefix(userQ.data.postcodePrefix);
    if (userQ.data.ageBand) setAgeBand(userQ.data.ageBand);
    if (userQ.data.tenureType) {
      setTenure(userQ.data.tenureType as typeof tenure);
    }
  }, [userQ.data]);

  const patch = useMutation({
    mutationFn: () =>
      apiJson(`/users/${userId}`, {
        method: "PATCH",
        body: JSON.stringify({
          postcodePrefix: prefix || null,
          ageBand: ageBand || null,
          tenureType: tenure || null,
        }),
      }),
    onSuccess: () => {
      setPostcodePrefix(prefix || null);
      qc.invalidateQueries({ queryKey: ["user", userId] });
    },
  });

  if (loading) {
    return (
      <Layout>
        <p className="text-zinc-500 text-sm">Preparing your session…</p>
      </Layout>
    );
  }
  if (error) {
    return (
      <Layout>
        <p className="text-red-600 text-sm">{error}</p>
      </Layout>
    );
  }

  return (
    <Layout>
      <h1 className="text-2xl font-semibold text-zinc-900 mb-2">Profile</h1>
      <p className="text-zinc-600 text-sm mb-6">
        Privacy-first: only coarse context is stored. No names or full
        postcodes.
      </p>

      {userQ.data && (
        <div className="rounded-lg border border-zinc-200 bg-white p-4 mb-6">
          <p className="text-sm text-zinc-600">
            Anonymous ID{" "}
            <code className="text-xs bg-zinc-100 px-1 rounded">
              {userQ.data.anonymousId.slice(0, 8)}…
            </code>
          </p>
          <p className="text-lg font-semibold mt-2">
            Reputation: {userQ.data.reputationScore}
          </p>
        </div>
      )}

      <form
        className="space-y-4 max-w-md"
        onSubmit={(e) => {
          e.preventDefault();
          patch.mutate();
        }}
      >
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Postcode prefix (outward code, up to 4 chars)
          </label>
          <input
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm uppercase"
            maxLength={4}
            value={prefix}
            onChange={(e) => setPrefix(e.target.value.toUpperCase())}
            placeholder="e.g. SW1A"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Age band (optional)
          </label>
          <input
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={ageBand}
            onChange={(e) => setAgeBand(e.target.value)}
            placeholder="e.g. 25-34"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-zinc-700 mb-1">
            Tenure (optional)
          </label>
          <select
            className="w-full rounded-md border border-zinc-300 px-3 py-2 text-sm"
            value={tenure}
            onChange={(e) =>
              setTenure(e.target.value as typeof tenure)
            }
          >
            <option value="">—</option>
            <option value="renter">Renter</option>
            <option value="owner">Owner</option>
            <option value="other">Other</option>
          </select>
        </div>
        <button
          type="submit"
          disabled={patch.isPending}
          className="rounded-md bg-zinc-900 text-white px-4 py-2 text-sm font-medium hover:bg-zinc-800 disabled:opacity-50"
        >
          {patch.isPending ? "Saving…" : "Save context"}
        </button>
        {patch.isError && (
          <p className="text-red-600 text-sm">
            {patch.error instanceof ApiError
              ? patch.error.message
              : "Save failed"}
          </p>
        )}
      </form>

      {userQ.data?.reputationHistory?.length ? (
        <div className="mt-8">
          <h2 className="text-sm font-medium text-zinc-700 mb-2">
            Recent reputation
          </h2>
          <ul className="text-sm text-zinc-600 space-y-1">
            {userQ.data.reputationHistory.slice(0, 10).map((r) => (
              <li key={r.createdAt + r.action}>
                {r.action}: +{r.points}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Layout>
  );
}
