import { db } from "../db/client";
import { reputationEvents, users } from "../db/schema";
import { eq, sql } from "drizzle-orm";
type ReputationAction =
  | "viewed_evidence"
  | "submitted_argument"
  | "argument_upvoted"
  | "consistent_participation"
  | "vote_cast"
  | "issue_submitted"
  | "issue_approved";

const POINTS: Partial<Record<ReputationAction, number>> = {
  viewed_evidence: 2,
  vote_cast: 1,
  submitted_argument: 5,
  argument_upvoted: 1,
  issue_submitted: 3,
  issue_approved: 10,
  consistent_participation: 2,
};

export async function awardReputation(
  userId: string,
  action: ReputationAction,
  related?: { entityId?: string; entityType?: string }
): Promise<void> {
  const points = POINTS[action];
  if (points == null || points <= 0) return;

  await db.insert(reputationEvents).values({
    userId,
    action,
    points,
    relatedEntityId: related?.entityId,
    relatedEntityType: related?.entityType,
  });

  await db
    .update(users)
    .set({
      reputationScore: sql`${users.reputationScore} + ${points}`,
      lastSeenAt: new Date(),
    })
    .where(eq(users.id, userId));
}
