import { Router } from "express";
import { db } from "../db/client";
import { arguments_, argumentUpvotes } from "../db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { z } from "zod";
import { awardReputation } from "../lib/reputation";

const router = Router();

const createArgumentSchema = z.object({
  issueId: z.string().uuid(),
  userId: z.string().uuid(),
  side: z.enum(["for", "against"]),
  text: z.string().min(20).max(2000),
});

router.get("/issue/:issueId", async (req, res, next) => {
  try {
    const { issueId } = req.params;
    const side = req.query.side as "for" | "against" | undefined;

    const conditions = [
      eq(arguments_.issueId, issueId),
      eq(arguments_.moderationStatus, "approved"),
    ];
    if (side === "for" || side === "against") {
      conditions.push(eq(arguments_.side, side));
    }

    const args = await db
      .select()
      .from(arguments_)
      .where(and(...conditions))
      .orderBy(desc(arguments_.upvotes))
      .limit(50);

    return res.json({ data: args });
  } catch (err) {
    next(err);
  }
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = createArgumentSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;

    const [arg] = await db
      .insert(arguments_)
      .values({
        issueId: data.issueId,
        submittedByUserId: data.userId,
        side: data.side,
        text: data.text,
        moderationStatus: "pending",
      })
      .returning();

    await awardReputation(data.userId, "submitted_argument", {
      entityId: arg.id,
      entityType: "argument",
    });

    return res.status(201).json({ data: arg });
  } catch (err) {
    next(err);
  }
});

router.post("/:id/upvote", async (req, res, next) => {
  try {
    const { id } = req.params;
    const { userId } = req.body;

    if (!userId) return res.status(400).json({ error: "userId required" });

    await db.insert(argumentUpvotes).values({
      argumentId: id,
      userId,
    });

    await db
      .update(arguments_)
      .set({ upvotes: sql`${arguments_.upvotes} + 1` })
      .where(eq(arguments_.id, id));

    const [argRow] = await db
      .select()
      .from(arguments_)
      .where(eq(arguments_.id, id));
    if (
      argRow?.submittedByUserId &&
      argRow.submittedByUserId !== userId
    ) {
      await awardReputation(argRow.submittedByUserId, "argument_upvoted", {
        entityId: id,
        entityType: "argument",
      });
    }

    return res.json({ success: true });
  } catch (err: any) {
    if (err.code === "23505") {
      return res.status(409).json({ error: "Already upvoted" });
    }
    next(err);
  }
});

export default router;
