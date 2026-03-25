import { Router } from "express";
import {
  issues,
  issueStats,
  issueFacts,
  issueVariants,
  arguments_,
  policyComparisons,
  issueSupports,
  votes,
  auditLogs,
} from "../db/schema";
import { eq, desc, and, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "../db/client";
import { awardReputation } from "../lib/reputation";
import { recomputeIssueStats } from "../lib/stats";
import { submitRateLimiter } from "../middleware/rateLimiter";

const router = Router();

const uuidParam = z.string().uuid();

const createIssueSchema = z.object({
  title: z.string().min(5).max(200),
  summary: z.string().min(10).max(1000),
  description: z.string().optional(),
  scope: z.enum(["national", "local"]).default("national"),
  region: z.string().optional(),
  allowedVoteTypes: z
    .array(
      z.enum(["standard", "ranked", "tradeoff", "budget", "prediction"])
    )
    .optional(),
});

router.get("/", async (req, res, next) => {
  try {
    const scope = req.query.scope as string | undefined;
    const status = (req.query.status as string) || "live";
    const limit = Math.min(parseInt(req.query.limit as string) || 20, 100);
    const offset = parseInt(req.query.offset as string) || 0;
    const sort = (req.query.sort as string) || "published";

    const conditions = [
      eq(
        issues.status,
        status as "draft" | "live" | "closed" | "under_review"
      ),
    ];
    if (scope === "national" || scope === "local") {
      conditions.push(eq(issues.scope, scope));
    }

    const orderBy =
      sort === "trending"
        ? desc(issues.totalVotes)
        : sort === "newest"
          ? desc(issues.createdAt)
          : desc(issues.publishedAt);

    const rows = await db
      .select()
      .from(issues)
      .where(and(...conditions))
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);

    res.json({ data: rows, meta: { limit, offset, count: rows.length } });
  } catch (err) {
    next(err);
  }
});

router.post("/", submitRateLimiter, async (req, res, next) => {
  try {
    const parsed = createIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const data = parsed.data;
    const slug = data.title
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .slice(0, 100);

    const [issue] = await db
      .insert(issues)
      .values({
        slug: `${slug}-${Date.now()}`,
        title: data.title,
        summary: data.summary,
        description: data.description,
        scope: data.scope,
        region: data.region,
        status: "draft",
        allowedVoteTypes: data.allowedVoteTypes ?? ["standard"],
      })
      .returning();

    await db.insert(issueStats).values({ issueId: issue.id });

    return res.status(201).json({ data: issue });
  } catch (err) {
    next(err);
  }
});

const evidenceSchema = z.object({
  userId: z.string().uuid(),
});

router.post("/:issueId/evidence-viewed", async (req, res, next) => {
  try {
    const parsedId = uuidParam.safeParse(req.params.issueId);
    if (!parsedId.success) {
      return res.status(400).json({ error: "Invalid issue id" });
    }
    const issueId = parsedId.data;
    const parsed = evidenceSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { userId } = parsed.data;

    const [existingAudit] = await db
      .select()
      .from(auditLogs)
      .where(
        and(
          eq(auditLogs.issueId, issueId),
          eq(auditLogs.userId, userId),
          eq(auditLogs.action, "evidence_viewed")
        )
      )
      .limit(1);

    if (existingAudit) {
      return res.json({ success: true, already: true });
    }

    await db
      .update(votes)
      .set({ hasViewedEvidence: true, updatedAt: new Date() })
      .where(and(eq(votes.issueId, issueId), eq(votes.userId, userId)));

    await db.insert(auditLogs).values({
      userId,
      issueId,
      action: "evidence_viewed",
      entityType: "issue",
      metadata: {},
    });

    await db
      .update(issues)
      .set({
        evidenceViewedCount: sql`${issues.evidenceViewedCount} + 1`,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, issueId));

    await awardReputation(userId, "viewed_evidence", {
      entityId: issueId,
      entityType: "issue",
    });

    await recomputeIssueStats(issueId);

    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

const supportSchema = z.object({
  userId: z.string().uuid(),
});

router.post("/:issueId/support", async (req, res, next) => {
  try {
    const parsedId = uuidParam.safeParse(req.params.issueId);
    if (!parsedId.success) {
      return res.status(400).json({ error: "Invalid issue id" });
    }
    const issueId = parsedId.data;
    const parsed = supportSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const { userId } = parsed.data;

    const [issue] = await db
      .select()
      .from(issues)
      .where(eq(issues.id, issueId));
    if (!issue) {
      return res.status(404).json({ error: "Issue not found" });
    }

    try {
      await db.insert(issueSupports).values({ issueId, userId });
    } catch (e: unknown) {
      const err = e as { code?: string };
      if (err.code === "23505") {
        return res.json({ success: true, already: true });
      }
      throw e;
    }

    const [countRow] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(issueSupports)
      .where(eq(issueSupports.issueId, issueId));

    const supportCount = countRow?.c ?? 0;

    let newStatus = issue.status;
    if (
      issue.status === "draft" &&
      supportCount >= (issue.supportThreshold ?? 50)
    ) {
      newStatus = "under_review";
    }

    await db
      .update(issues)
      .set({
        supportCount,
        status: newStatus,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, issueId));

    return res.status(201).json({ success: true, supportCount, status: newStatus });
  } catch (err) {
    next(err);
  }
});

router.get("/:slug", async (req, res, next) => {
  try {
    const [issue] = await db
      .select()
      .from(issues)
      .where(eq(issues.slug, req.params.slug));

    if (!issue) {
      return res.status(404).json({ error: "Issue not found" });
    }

    const [stats] = await db
      .select()
      .from(issueStats)
      .where(eq(issueStats.issueId, issue.id));

    const facts = await db
      .select()
      .from(issueFacts)
      .where(eq(issueFacts.issueId, issue.id))
      .orderBy(issueFacts.displayOrder);

    const variants = await db
      .select()
      .from(issueVariants)
      .where(eq(issueVariants.issueId, issue.id));

    const args = await db
      .select()
      .from(arguments_)
      .where(
        and(
          eq(arguments_.issueId, issue.id),
          eq(arguments_.moderationStatus, "approved")
        )
      )
      .orderBy(desc(arguments_.upvotes));

    const policy = await db
      .select()
      .from(policyComparisons)
      .where(eq(policyComparisons.issueId, issue.id));

    return res.json({
      data: {
        ...issue,
        stats,
        facts,
        variants,
        arguments: args,
        policyComparisons: policy,
      },
    });
  } catch (err) {
    next(err);
  }
});

export default router;
