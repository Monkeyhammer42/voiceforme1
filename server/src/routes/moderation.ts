import { Router } from "express";
import { db } from "../db/client";
import { issues, arguments_, manipulationFlags } from "../db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireModerationSecret } from "../middleware/moderationAuth";
import { awardReputation } from "../lib/reputation";

const router = Router();

router.use(requireModerationSecret);

const moderateIssueSchema = z.object({
  status: z.enum(["approved", "rejected", "needs_revision"]),
  notes: z.string().optional(),
});

const flagSchema = z.object({
  issueId: z.string().uuid(),
  flagType: z.string().min(3).max(60),
  severity: z.enum(["low", "medium", "high", "critical"]),
  details: z.record(z.unknown()).optional(),
});

router.patch("/issues/:id", async (req, res, next) => {
  try {
    const parsed = moderateIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const [before] = await db
      .select()
      .from(issues)
      .where(eq(issues.id, req.params.id));

    const [updated] = await db
      .update(issues)
      .set({
        moderationStatus: parsed.data.status,
        moderationNotes: parsed.data.notes,
        status: parsed.data.status === "approved" ? "live" : "under_review",
        publishedAt: parsed.data.status === "approved" ? new Date() : undefined,
        updatedAt: new Date(),
      })
      .where(eq(issues.id, req.params.id))
      .returning();

    if (
      parsed.data.status === "approved" &&
      before?.submittedByUserId &&
      updated
    ) {
      await awardReputation(before.submittedByUserId, "issue_approved", {
        entityId: updated.id,
        entityType: "issue",
      });
    }

    return res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

router.patch("/arguments/:id", async (req, res, next) => {
  try {
    const parsed = moderateIssueSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const [updated] = await db
      .update(arguments_)
      .set({ moderationStatus: parsed.data.status, updatedAt: new Date() })
      .where(eq(arguments_.id, req.params.id))
      .returning();

    return res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

router.post("/flags", async (req, res, next) => {
  try {
    const parsed = flagSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }

    const [flag] = await db
      .insert(manipulationFlags)
      .values(parsed.data)
      .returning();

    return res.status(201).json({ data: flag });
  } catch (err) {
    next(err);
  }
});

export default router;
