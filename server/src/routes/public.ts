import { Router } from "express";
import { db } from "../db/client";
import {
  issues,
  issueStats,
  votes,
  issueFacts,
  issueVariants,
} from "../db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { exportRateLimiter } from "../middleware/rateLimiter";
import { cacheGet, cacheSet } from "../lib/redis";

const router = Router();

/**
 * Public list: live issues with headline stats only (no PII).
 */
router.get("/issues", async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 30, 100);
    const cacheKey = `public:issues:list:${limit}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const rows = await db
      .select({
        id: issues.id,
        slug: issues.slug,
        title: issues.title,
        summary: issues.summary,
        scope: issues.scope,
        region: issues.region,
        totalVotes: issues.totalVotes,
        publishedAt: issues.publishedAt,
      })
      .from(issues)
      .where(eq(issues.status, "live"))
      .orderBy(desc(issues.publishedAt))
      .limit(limit);

    const payload = { data: rows };
    await cacheSet(cacheKey, JSON.stringify(payload), 120);
    return res.json(payload);
  } catch (err) {
    next(err);
  }
});

router.get("/issues/:slug/summary", async (req, res, next) => {
  try {
    const [issue] = await db
      .select()
      .from(issues)
      .where(eq(issues.slug, req.params.slug));

    if (!issue || issue.status !== "live") {
      return res.status(404).json({ error: "Not found" });
    }

    const [stats] = await db
      .select()
      .from(issueStats)
      .where(eq(issueStats.issueId, issue.id));

    return res.json({
      data: {
        slug: issue.slug,
        title: issue.title,
        summary: issue.summary,
        scope: issue.scope,
        region: issue.region,
        stats: stats
          ? {
              totalVotes: stats.totalVotes,
              increaseCount: stats.increaseCount,
              maintainCount: stats.maintainCount,
              decreaseCount: stats.decreaseCount,
              abolishCount: stats.abolishCount,
              unsureCount: stats.unsureCount,
              mindChangedPercent: stats.mindChangedPercent,
              evidenceViewedCount: stats.evidenceViewedCount,
            }
          : null,
      },
    });
  } catch (err) {
    next(err);
  }
});

/**
 * Export aggregated vote distributions for an issue (JSON or CSV). No user-level rows.
 * Columns documented for stability: date bucket + option counts are derived from votes.
 */
router.get("/issues/:issueId/export", exportRateLimiter, async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const format = (req.query.format as string) || "json";

    const [issue] = await db.select().from(issues).where(eq(issues.id, issueId));
    if (!issue) {
      return res.status(404).json({ error: "Issue not found" });
    }

    const aggregates = await db
      .select({
        standardOption: votes.standardOption,
        count: sql<number>`count(*)::int`,
      })
      .from(votes)
      .where(and(eq(votes.issueId, issueId), eq(votes.isActive, true), eq(votes.voteType, "standard")))
      .groupBy(votes.standardOption);

    const facts = await db
      .select({
        statement: issueFacts.statement,
        sourceLabel: issueFacts.sourceLabel,
      })
      .from(issueFacts)
      .where(eq(issueFacts.issueId, issueId));

    const variants = await db
      .select({
        label: issueVariants.label,
        questionText: issueVariants.questionText,
      })
      .from(issueVariants)
      .where(eq(issueVariants.issueId, issueId));

    if (format === "csv") {
      const lines = [
        "issue_slug,option,count",
        ...aggregates.map(
          (a) =>
            `${JSON.stringify(issue.slug)},${a.standardOption ?? "null"},${a.count}`
        ),
      ];
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="public-signal-${issue.slug}-votes.csv"`
      );
      return res.send(lines.join("\n"));
    }

    return res.json({
      data: {
        issue: {
          slug: issue.slug,
          title: issue.title,
          scope: issue.scope,
        },
        standardVoteAggregates: aggregates,
        factCount: facts.length,
        variantCount: variants.length,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
