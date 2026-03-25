import { db } from "../db/client";
import { issues, issueStats, votes, users, manipulationFlags } from "../db/schema";
import { eq, and, sql, gte } from "drizzle-orm";
import { cacheDel } from "./redis";

const CONFIDENCE_WEIGHTS = { low: 0.5, medium: 1, high: 1.5 } as const;

export async function invalidateIssueStatsCache(issueId: string): Promise<void> {
  await cacheDel(`stats:issue:${issueId}`);
  await cacheDel(`public:issue:${issueId}`);
}

/**
 * Recomputes denormalized aggregates for an issue from raw vote rows.
 */
export async function recomputeIssueStats(issueId: string): Promise<void> {
  const standardVotes = await db
    .select({
      id: votes.id,
      userId: votes.userId,
      standardOption: votes.standardOption,
      confidenceLevel: votes.confidenceLevel,
      confidenceWeight: votes.confidenceWeight,
      variantId: votes.variantId,
      phase: votes.phase,
      hasViewedEvidence: votes.hasViewedEvidence,
      postcodePrefix: users.postcodePrefix,
      ageBand: users.ageBand,
    })
    .from(votes)
    .leftJoin(users, eq(votes.userId, users.id))
    .where(
      and(eq(votes.issueId, issueId), eq(votes.isActive, true), eq(votes.voteType, "standard"))
    );

  let increaseCount = 0;
  let maintainCount = 0;
  let decreaseCount = 0;
  let abolishCount = 0;
  let unsureCount = 0;
  let lowConfidenceCount = 0;
  let mediumConfidenceCount = 0;
  let highConfidenceCount = 0;
  let weightedVoteSum = 0;

  const variantBuckets = new Map<
    string | null,
    Record<string, number>
  >();

  for (const v of standardVotes) {
    const w =
      v.confidenceWeight ??
      (v.confidenceLevel
        ? CONFIDENCE_WEIGHTS[v.confidenceLevel as keyof typeof CONFIDENCE_WEIGHTS]
        : 1);
    weightedVoteSum += w;

    switch (v.standardOption) {
      case "increase":
        increaseCount++;
        break;
      case "maintain":
        maintainCount++;
        break;
      case "decrease":
        decreaseCount++;
        break;
      case "abolish":
        abolishCount++;
        break;
      case "unsure":
        unsureCount++;
        break;
      default:
        break;
    }

    switch (v.confidenceLevel) {
      case "low":
        lowConfidenceCount++;
        break;
      case "medium":
        mediumConfidenceCount++;
        break;
      case "high":
        highConfidenceCount++;
        break;
      default:
        break;
    }

    const key = v.variantId ?? null;
    if (!variantBuckets.has(key)) variantBuckets.set(key, {});
    const opt = v.standardOption ?? "unsure";
    const b = variantBuckets.get(key)!;
    b[opt] = (b[opt] ?? 0) + 1;
  }

  const byPrefix: Record<string, { increase: number; total: number }> = {};
  for (const v of standardVotes) {
    const p = v.postcodePrefix ?? "unknown";
    if (!byPrefix[p]) byPrefix[p] = { increase: 0, total: 0 };
    byPrefix[p].total++;
    if (v.standardOption === "increase") byPrefix[p].increase++;
  }

  const demographicSkew: Record<string, unknown> = { byPostcodePrefix: byPrefix };

  const ageBuckets: Record<string, number> = {};
  for (const v of standardVotes) {
    const a = v.ageBand ?? "unknown";
    ageBuckets[a] = (ageBuckets[a] ?? 0) + 1;
  }
  demographicSkew.ageBands = ageBuckets;

  let variantDivergence: Record<string, unknown> | null = null;
  const variantIds = [...variantBuckets.keys()].filter(Boolean) as string[];
  if (variantIds.length >= 2) {
    const shares: Record<string, Record<string, number>> = {};
    for (const [vid, opts] of variantBuckets) {
      if (vid == null) continue;
      const tot = Object.values(opts).reduce((a, b) => a + b, 0);
      shares[vid] = {};
      for (const [opt, c] of Object.entries(opts)) {
        shares[vid][opt] = tot ? c / tot : 0;
      }
    }
    const first = variantIds[0];
    const second = variantIds[1];
    const s0 = shares[first];
    const s1 = shares[second];
    let maxDiff = 0;
    for (const k of new Set([...Object.keys(s0), ...Object.keys(s1)])) {
      const d = Math.abs((s0[k] ?? 0) - (s1[k] ?? 0));
      if (d > maxDiff) maxDiff = d;
    }
    variantDivergence = {
      maxOptionShareDelta: maxDiff,
      variantIds: [first, second],
    };
  }

  const beforeByUser = new Map<string, string>();
  const afterByUser = new Map<string, string>();
  for (const v of standardVotes) {
    if (v.phase === "before_evidence" && v.standardOption) {
      beforeByUser.set(v.userId, v.standardOption);
    }
    if (v.phase === "after_evidence" && v.standardOption) {
      afterByUser.set(v.userId, v.standardOption);
    }
  }
  let mindChangedCount = 0;
  let bothPhases = 0;
  for (const [uid, after] of afterByUser) {
    const before = beforeByUser.get(uid);
    if (before != null) {
      bothPhases++;
      if (before !== after) mindChangedCount++;
    }
  }
  const mindChangedPercent = bothPhases ? (mindChangedCount / bothPhases) * 100 : 0;

  const consensusClusters = computeConsensusClustersV1(standardVotes);

  const [ballotRow] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(votes)
    .where(and(eq(votes.issueId, issueId), eq(votes.isActive, true)));

  const ballotTotal = ballotRow?.c ?? 0;
  const standardTotal = standardVotes.length;

  const evidenceViewers = new Set(
    standardVotes.filter((v) => v.hasViewedEvidence).map((v) => v.userId)
  );
  const evidenceViewedCount = evidenceViewers.size;

  await db
    .update(issueStats)
    .set({
      totalVotes: standardTotal,
      weightedVoteSum,
      increaseCount,
      maintainCount,
      decreaseCount,
      abolishCount,
      unsureCount,
      lowConfidenceCount,
      mediumConfidenceCount,
      highConfidenceCount,
      mindChangedCount,
      mindChangedPercent,
      demographicSkew,
      variantDivergence,
      consensusClusters,
      evidenceViewedCount,
      lastComputedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(eq(issueStats.issueId, issueId));

  await db
    .update(issues)
    .set({
      totalVotes: ballotTotal,
      mindChangedCount,
      evidenceViewedCount,
      updatedAt: new Date(),
    })
    .where(eq(issues.id, issueId));

  await invalidateIssueStatsCache(issueId);
}

function computeConsensusClustersV1(
  rows: { standardOption: string | null; postcodePrefix: string | null }[]
): Record<string, unknown> {
  const total = rows.length || 1;
  const optionCounts: Record<string, number> = {};
  for (const r of rows) {
    const o = r.standardOption ?? "unsure";
    optionCounts[o] = (optionCounts[o] ?? 0) + 1;
  }
  let top = "unsure";
  let topC = 0;
  for (const [o, c] of Object.entries(optionCounts)) {
    if (c > topC) {
      top = o;
      topC = c;
    }
  }
  return {
    version: 1,
    modalOption: top,
    agreementAcrossSample: topC / total,
  };
}

/**
 * Simple heuristics: rapid vote burst, single-option dominance spike.
 */
export async function runManipulationHeuristics(issueId: string): Promise<void> {
  const oneMinuteAgo = new Date(Date.now() - 60 * 1000);
  const [burst] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(votes)
    .where(and(eq(votes.issueId, issueId), gte(votes.createdAt, oneMinuteAgo)));

  if ((burst?.c ?? 0) > 30) {
    await insertFlagIfNew(issueId, "rapid_vote_burst", "high", {
      votesLastMinute: burst?.c,
    });
  }

  const since = new Date(Date.now() - 10 * 60 * 1000);
  const recent = await db
    .select({ standardOption: votes.standardOption })
    .from(votes)
    .where(
      and(
        eq(votes.issueId, issueId),
        gte(votes.createdAt, since),
        eq(votes.voteType, "standard")
      )
    );

  if (recent.length >= 20) {
    const counts: Record<string, number> = {};
    for (const r of recent) {
      const o = r.standardOption ?? "unsure";
      counts[o] = (counts[o] ?? 0) + 1;
    }
    const max = Math.max(...Object.values(counts));
    if (max / recent.length > 0.85) {
      await insertFlagIfNew(issueId, "coordinated_option_spike", "medium", {
        dominantShare: max / recent.length,
        windowMinutes: 10,
      });
    }
  }
}

async function insertFlagIfNew(
  issueId: string,
  flagType: string,
  severity: "low" | "medium" | "high" | "critical",
  details: Record<string, unknown>
): Promise<void> {
  const existing = await db
    .select()
    .from(manipulationFlags)
    .where(
      and(
        eq(manipulationFlags.issueId, issueId),
        eq(manipulationFlags.flagType, flagType),
        eq(manipulationFlags.isActive, true)
      )
    )
    .limit(1);

  if (existing.length) return;

  await db.insert(manipulationFlags).values({
    issueId,
    flagType,
    severity,
    details,
  });
}
