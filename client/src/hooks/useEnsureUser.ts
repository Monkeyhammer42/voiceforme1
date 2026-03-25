import { useEffect, useState } from "react";
import { apiJson } from "@/api/client";
import { useUserStore } from "@/store/userStore";

export function useEnsureUser() {
  const { userId, anonymousId, setUser } = useUserStore();
  const [loading, setLoading] = useState(!userId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (userId && anonymousId) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await apiJson<{
          data: { id: string; anonymousId: string };
        }>("/users", {
          method: "POST",
          body: JSON.stringify({}),
        });
        if (!cancelled) {
          setUser(res.data.id, res.data.anonymousId);
          setLoading(false);
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Could not create session");
          setLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, anonymousId, setUser]);

  return { userId, anonymousId, loading, error };
}
