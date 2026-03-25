import { Router } from "express";
import { db } from "../db/client";
import { policyComparisons } from "../db/schema";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { requireModerationSecret } from "../middleware/moderationAuth";

const router = Router();

router.get("/issue/:issueId", async (req, res, next) => {
  try {
    const rows = await db
      .select()
      .from(policyComparisons)
      .where(eq(policyComparisons.issueId, req.params.issueId));
    return res.json({ data: rows });
  } catch (err) {
    next(err);
  }
});

const createSchema = z.object({
  issueId: z.string().uuid(),
  title: z.string().min(3).max(300),
  publicOpinionSummary: z.string().optional(),
  policyDecision: z.string().min(1),
  policyDecisionDate: z.string().optional(),
  sourceLabel: z.string().min(1),
  sourceUrl: z.string().url().optional().or(z.literal("")),
  divergenceScore: z.number().min(0).max(1).optional(),
});

router.post("/", requireModerationSecret, async (req, res, next) => {
  try {
    const parsed = createSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const d = parsed.data;
    const [row] = await db
      .insert(policyComparisons)
      .values({
        issueId: d.issueId,
        title: d.title,
        publicOpinionSummary: d.publicOpinionSummary,
        policyDecision: d.policyDecision,
        policyDecisionDate: d.policyDecisionDate
          ? new Date(d.policyDecisionDate)
          : undefined,
        sourceLabel: d.sourceLabel,
        sourceUrl: d.sourceUrl,
        divergenceScore: d.divergenceScore,
      })
      .returning();
    return res.status(201).json({ data: row });
  } catch (err) {
    next(err);
  }
});

const patchSchema = z.object({
  title: z.string().min(3).max(300).optional(),
  publicOpinionSummary: z.string().optional(),
  policyDecision: z.string().optional(),
  policyDecisionDate: z.string().optional().nullable(),
  sourceLabel: z.string().optional(),
  sourceUrl: z.string().url().optional().nullable(),
  divergenceScore: z.number().min(0).max(1).optional().nullable(),
});

router.patch("/:id", requireModerationSecret, async (req, res, next) => {
  try {
    const parsed = patchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const d = parsed.data;
    const [row] = await db
      .update(policyComparisons)
      .set({
        ...(d.title !== undefined && { title: d.title }),
        ...(d.publicOpinionSummary !== undefined && {
          publicOpinionSummary: d.publicOpinionSummary,
        }),
        ...(d.policyDecision !== undefined && { policyDecision: d.policyDecision }),
        ...(d.policyDecisionDate !== undefined && {
          policyDecisionDate: d.policyDecisionDate
            ? new Date(d.policyDecisionDate)
            : null,
        }),
        ...(d.sourceLabel !== undefined && { sourceLabel: d.sourceLabel }),
        ...(d.sourceUrl !== undefined && { sourceUrl: d.sourceUrl }),
        ...(d.divergenceScore !== undefined && {
          divergenceScore: d.divergenceScore,
        }),
      })
      .where(eq(policyComparisons.id, req.params.id))
      .returning();
    if (!row) return res.status(404).json({ error: "Not found" });
    return res.json({ data: row });
  } catch (err) {
    next(err);
  }
});

export default router;
