import { Router } from "express";
import { db } from "../db/client";
import {
  votes,
  voteVersions,
  rankedVotes,
  tradeoffVotes,
  budgetAllocations,
  predictions,
  auditLogs,
} from "../db/schema";
import { eq, and } from "drizzle-orm";
import { z } from "zod";
import { recomputeIssueStats, runManipulationHeuristics } from "../lib/stats";
import { awardReputation } from "../lib/reputation";

const router = Router();

const confidenceWeights: Record<string, number> = {
  low: 0.5,
  medium: 1.0,
  high: 1.5,
};

const standardVoteSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  variantId: z.string().uuid().optional(),
  option: z.enum(["increase", "maintain", "decrease", "abolish", "unsure"]),
  confidence: z.enum(["low", "medium", "high"]),
  phase: z.enum(["before_evidence", "after_evidence"]).default("before_evidence"),
  hasViewedEvidence: z.boolean().default(false),
});

const rankedVoteSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  rankings: z.array(
    z.object({ option: z.string(), rank: z.number().int().min(1) })
  ),
  confidence: z.enum(["low", "medium", "high"]),
  phase: z.enum(["before_evidence", "after_evidence"]).default("before_evidence"),
});

const budgetVoteSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  totalBudget: z.number().int().positive(),
  allocations: z.array(
    z.object({ category: z.string(), amount: z.number().int().min(0) })
  ),
  confidence: z.enum(["low", "medium", "high"]),
  phase: z.enum(["before_evidence", "after_evidence"]).default("before_evidence"),
});

const predictionVoteSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  predictedOption: z.enum([
    "increase",
    "maintain",
    "decrease",
    "abolish",
    "unsure",
  ]),
  confidence: z.enum(["low", "medium", "high"]),
  reasoning: z.string().optional(),
  phase: z.enum(["before_evidence", "after_evidence"]).default("before_evidence"),
});

const tradeoffVoteSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  chosenOption: z.string().min(1).max(500),
  acceptedTradeoff: z.string().min(1).max(2000),
  confidence: z.enum(["low", "medium", "high"]),
  phase: z.enum(["before_evidence", "after_evidence"]).default("before_evidence"),
});

async function afterVoteCommit(issueId: string): Promise<void> {
  await recomputeIssueStats(issueId);
  await runManipulationHeuristics(issueId);
}

router.post("/standard", async (req, res, next) => {
  try {
    const parsed = standardVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;

    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, data.issueId),
          eq(votes.userId, data.userId),
          eq(votes.phase, data.phase),
          eq(votes.voteType, "standard"),
          eq(votes.isActive, true)
        )
      );

    const weight = confidenceWeights[data.confidence];

    if (existingVote) {
      await db.insert(voteVersions).values({
        voteId: existingVote.id,
        issueId: existingVote.issueId,
        userId: existingVote.userId,
        phase: existingVote.phase,
        standardOption: existingVote.standardOption,
        confidenceLevel: existingVote.confidenceLevel,
        snapshotData: { changedAt: new Date().toISOString() },
      });

      await db
        .update(votes)
        .set({
          standardOption: data.option,
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
          hasViewedEvidence: data.hasViewedEvidence,
          variantId: data.variantId ?? existingVote.variantId,
          updatedAt: new Date(),
        })
        .where(eq(votes.id, existingVote.id));
    } else {
      await db.insert(votes).values({
        issueId: data.issueId,
        userId: data.userId,
        variantId: data.variantId,
        voteType: "standard",
        phase: data.phase,
        standardOption: data.option,
        confidenceLevel: data.confidence,
        confidenceWeight: weight,
        hasViewedEvidence: data.hasViewedEvidence,
      });
      await awardReputation(data.userId, "vote_cast", {
        entityId: data.issueId,
        entityType: "issue",
      });
    }

    await db.insert(auditLogs).values({
      userId: data.userId,
      issueId: data.issueId,
      action: existingVote ? "vote_changed" : "vote_cast",
      entityType: "vote",
      metadata: {
        option: data.option,
        phase: data.phase,
        confidence: data.confidence,
      },
    });

    await afterVoteCommit(data.issueId);

    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post("/ranked", async (req, res, next) => {
  try {
    const parsed = rankedVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;
    const weight = confidenceWeights[data.confidence];

    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, data.issueId),
          eq(votes.userId, data.userId),
          eq(votes.phase, data.phase),
          eq(votes.voteType, "ranked"),
          eq(votes.isActive, true)
        )
      );

    if (existingVote) {
      await db.insert(voteVersions).values({
        voteId: existingVote.id,
        issueId: existingVote.issueId,
        userId: existingVote.userId,
        phase: existingVote.phase,
        snapshotData: { rankings: true, changedAt: new Date().toISOString() },
      });
      await db
        .update(votes)
        .set({
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
          updatedAt: new Date(),
        })
        .where(eq(votes.id, existingVote.id));
      await db
        .update(rankedVotes)
        .set({ rankings: data.rankings })
        .where(eq(rankedVotes.voteId, existingVote.id));
    } else {
      const [vote] = await db
        .insert(votes)
        .values({
          issueId: data.issueId,
          userId: data.userId,
          voteType: "ranked",
          phase: data.phase,
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
        })
        .returning();
      await db.insert(rankedVotes).values({
        voteId: vote.id,
        issueId: data.issueId,
        userId: data.userId,
        rankings: data.rankings,
      });
      await awardReputation(data.userId, "vote_cast", {
        entityId: data.issueId,
        entityType: "issue",
      });
    }

    await afterVoteCommit(data.issueId);
    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post("/budget", async (req, res, next) => {
  try {
    const parsed = budgetVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;

    const totalAllocated = data.allocations.reduce((sum, a) => sum + a.amount, 0);
    if (totalAllocated > data.totalBudget) {
      return res.status(400).json({ error: "Total allocations exceed budget" });
    }

    const weight = confidenceWeights[data.confidence];

    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, data.issueId),
          eq(votes.userId, data.userId),
          eq(votes.phase, data.phase),
          eq(votes.voteType, "budget"),
          eq(votes.isActive, true)
        )
      );

    if (existingVote) {
      await db.insert(voteVersions).values({
        voteId: existingVote.id,
        issueId: existingVote.issueId,
        userId: existingVote.userId,
        phase: existingVote.phase,
        snapshotData: { budget: true, changedAt: new Date().toISOString() },
      });
      await db
        .update(votes)
        .set({
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
          updatedAt: new Date(),
        })
        .where(eq(votes.id, existingVote.id));
      await db
        .update(budgetAllocations)
        .set({
          totalBudget: data.totalBudget,
          allocations: data.allocations,
        })
        .where(eq(budgetAllocations.voteId, existingVote.id));
    } else {
      const [vote] = await db
        .insert(votes)
        .values({
          issueId: data.issueId,
          userId: data.userId,
          voteType: "budget",
          phase: data.phase,
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
        })
        .returning();
      await db.insert(budgetAllocations).values({
        voteId: vote.id,
        issueId: data.issueId,
        userId: data.userId,
        totalBudget: data.totalBudget,
        allocations: data.allocations,
      });
      await awardReputation(data.userId, "vote_cast", {
        entityId: data.issueId,
        entityType: "issue",
      });
    }

    await afterVoteCommit(data.issueId);
    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post("/prediction", async (req, res, next) => {
  try {
    const parsed = predictionVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;
    const weight = confidenceWeights[data.confidence];

    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, data.issueId),
          eq(votes.userId, data.userId),
          eq(votes.phase, data.phase),
          eq(votes.voteType, "prediction"),
          eq(votes.isActive, true)
        )
      );

    if (existingVote) {
      await db.insert(voteVersions).values({
        voteId: existingVote.id,
        issueId: existingVote.issueId,
        userId: existingVote.userId,
        phase: existingVote.phase,
        snapshotData: { prediction: true, changedAt: new Date().toISOString() },
      });
      await db
        .update(votes)
        .set({
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
          updatedAt: new Date(),
        })
        .where(eq(votes.id, existingVote.id));
      await db
        .update(predictions)
        .set({
          predictedOption: data.predictedOption,
          confidence: data.confidence,
          reasoning: data.reasoning,
        })
        .where(eq(predictions.voteId, existingVote.id));
    } else {
      const [vote] = await db
        .insert(votes)
        .values({
          issueId: data.issueId,
          userId: data.userId,
          voteType: "prediction",
          phase: data.phase,
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
        })
        .returning();
      await db.insert(predictions).values({
        voteId: vote.id,
        issueId: data.issueId,
        userId: data.userId,
        predictedOption: data.predictedOption,
        confidence: data.confidence,
        reasoning: data.reasoning,
      });
      await awardReputation(data.userId, "vote_cast", {
        entityId: data.issueId,
        entityType: "issue",
      });
    }

    await afterVoteCommit(data.issueId);
    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.post("/tradeoff", async (req, res, next) => {
  try {
    const parsed = tradeoffVoteSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;
    const weight = confidenceWeights[data.confidence];

    const [existingVote] = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, data.issueId),
          eq(votes.userId, data.userId),
          eq(votes.phase, data.phase),
          eq(votes.voteType, "tradeoff"),
          eq(votes.isActive, true)
        )
      );

    if (existingVote) {
      await db.insert(voteVersions).values({
        voteId: existingVote.id,
        issueId: existingVote.issueId,
        userId: existingVote.userId,
        phase: existingVote.phase,
        snapshotData: { tradeoff: true, changedAt: new Date().toISOString() },
      });
      await db
        .update(votes)
        .set({
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
          updatedAt: new Date(),
        })
        .where(eq(votes.id, existingVote.id));
      await db
        .update(tradeoffVotes)
        .set({
          chosenOption: data.chosenOption,
          acceptedTradeoff: data.acceptedTradeoff,
        })
        .where(eq(tradeoffVotes.voteId, existingVote.id));
    } else {
      const [vote] = await db
        .insert(votes)
        .values({
          issueId: data.issueId,
          userId: data.userId,
          voteType: "tradeoff",
          phase: data.phase,
          confidenceLevel: data.confidence,
          confidenceWeight: weight,
        })
        .returning();
      await db.insert(tradeoffVotes).values({
        voteId: vote.id,
        issueId: data.issueId,
        userId: data.userId,
        chosenOption: data.chosenOption,
        acceptedTradeoff: data.acceptedTradeoff,
      });
      await awardReputation(data.userId, "vote_cast", {
        entityId: data.issueId,
        entityType: "issue",
      });
    }

    await afterVoteCommit(data.issueId);
    return res.status(201).json({ success: true });
  } catch (err) {
    next(err);
  }
});

router.get("/issue/:issueId/user/:userId", async (req, res, next) => {
  try {
    const { issueId, userId } = req.params;

    const userVotes = await db
      .select()
      .from(votes)
      .where(
        and(
          eq(votes.issueId, issueId),
          eq(votes.userId, userId),
          eq(votes.isActive, true)
        )
      );

    return res.json({ data: userVotes });
  } catch (err) {
    next(err);
  }
});

export default router;
