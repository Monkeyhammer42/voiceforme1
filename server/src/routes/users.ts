import { Router } from "express";
import { db } from "../db/client";
import { users, reputationEvents } from "../db/schema";
import { eq, desc } from "drizzle-orm";
import { z } from "zod";
import { v4 as uuidv4 } from "uuid";

const router = Router();

const createUserSchema = z.object({
  postcodePrefix: z.string().max(4).optional(),
  ageBand: z.string().max(10).optional(),
  tenureType: z.enum(["renter", "owner", "other"]).optional(),
});

const patchUserSchema = z.object({
  postcodePrefix: z.string().max(4).optional().nullable(),
  ageBand: z.string().max(10).optional().nullable(),
  tenureType: z.enum(["renter", "owner", "other"]).optional().nullable(),
});

router.post("/", async (req, res, next) => {
  try {
    const parsed = createUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const anonymousId = uuidv4();
    const [user] = await db
      .insert(users)
      .values({
        anonymousId,
        ...parsed.data,
      })
      .returning();

    return res.status(201).json({ data: user });
  } catch (err) {
    next(err);
  }
});

router.patch("/:id", async (req, res, next) => {
  try {
    const parsed = patchUserSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: parsed.error.flatten() });
    }
    const data = parsed.data;
    const setPayload: {
      lastSeenAt: Date;
      postcodePrefix?: string | null;
      ageBand?: string | null;
      tenureType?: string | null;
    } = { lastSeenAt: new Date() };
    if (data.postcodePrefix !== undefined) {
      setPayload.postcodePrefix = data.postcodePrefix;
    }
    if (data.ageBand !== undefined) {
      setPayload.ageBand = data.ageBand;
    }
    if (data.tenureType !== undefined) {
      setPayload.tenureType = data.tenureType;
    }
    const [updated] = await db
      .update(users)
      .set(setPayload)
      .where(eq(users.id, req.params.id))
      .returning();
    if (!updated) return res.status(404).json({ error: "User not found" });
    return res.json({ data: updated });
  } catch (err) {
    next(err);
  }
});

router.get("/:id", async (req, res, next) => {
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.id, req.params.id));

    if (!user) return res.status(404).json({ error: "User not found" });

    const reputation = await db
      .select()
      .from(reputationEvents)
      .where(eq(reputationEvents.userId, user.id))
      .orderBy(desc(reputationEvents.createdAt))
      .limit(20);

    return res.json({ data: { ...user, reputationHistory: reputation } });
  } catch (err) {
    next(err);
  }
});

export default router;
