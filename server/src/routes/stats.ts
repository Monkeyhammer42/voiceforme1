import { Router } from "express";
import { db } from "../db/client";
import { issueStats, votes, issues, manipulationFlags } from "../db/schema";
import { eq, and, desc, gte, sql } from "drizzle-orm";
import { cacheGet, cacheSet } from "../lib/redis";

const router = Router();

router.get("/issue/:issueId", async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const cacheKey = `stats:issue:${issueId}`;
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return res.json(JSON.parse(cached));
    }

    const [stats] = await db
      .select()
      .from(issueStats)
      .where(eq(issueStats.issueId, issueId));

    if (!stats) return res.status(404).json({ error: "Stats not found for this issue" });

    const flags = await db
      .select()
      .from(manipulationFlags)
      .where(and(eq(manipulationFlags.issueId, issueId), eq(manipulationFlags.isActive, true)));

    const payload = { data: { ...stats, manipulationFlags: flags } };
    await cacheSet(cacheKey, JSON.stringify(payload), 60);
    return res.json(payload);
  } catch (err) {
    next(err);
  }
});

/** Cross-issue snapshot for dashboards (top live issues by recorded standard ballot total). */
router.get("/trends", async (req, res, next) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 12, 50);
    const rows = await db
      .select({
        issueId: issueStats.issueId,
        slug: issues.slug,
        title: issues.title,
        totalVotes: issueStats.totalVotes,
        mindChangedPercent: issueStats.mindChangedPercent,
        updatedAt: issueStats.updatedAt,
      })
      .from(issueStats)
      .innerJoin(issues, eq(issueStats.issueId, issues.id))
      .where(eq(issues.status, "live"))
      .orderBy(desc(issueStats.totalVotes))
      .limit(limit);

    return res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

router.get("/issue/:issueId/timeseries", async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const days = parseInt(req.query.days as string) || 30;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const result = await db
      .select({
        date: sql<string>`DATE_TRUNC('day', ${votes.createdAt})::text`,
        option: votes.standardOption,
        count: sql<number>`COUNT(*)`,
      })
      .from(votes)
      .where(and(eq(votes.issueId, issueId), gte(votes.createdAt, since)))
      .groupBy(sql`DATE_TRUNC('day', ${votes.createdAt})`, votes.standardOption)
      .orderBy(sql`DATE_TRUNC('day', ${votes.createdAt})`);

    return res.json({ data: result });
  } catch (err) {
    next(err);
  }
});

router.get("/issue/:issueId/bias", async (req, res, next) => {
  try {
    const { issueId } = req.params;

    const result = await db
      .select({
        variantId: votes.variantId,
        option: votes.standardOption,
        count: sql<number>`COUNT(*)`,
      })
      .from(votes)
      .where(eq(votes.issueId, issueId))
      .groupBy(votes.variantId, votes.standardOption);

    return res.json({ data: result });
  } catch (err) {
    next(err);
  }
});

export default router;
