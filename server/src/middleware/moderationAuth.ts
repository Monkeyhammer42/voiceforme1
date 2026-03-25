import type { RequestHandler } from "express";

/**
 * When MODERATION_SECRET is set, require matching X-Moderation-Secret header for protected routes.
 */
export const requireModerationSecret: RequestHandler = (req, res, next) => {
  const secret = process.env.MODERATION_SECRET;
  if (!secret) {
    return next();
  }
  const header = req.headers["x-moderation-secret"];
  if (header !== secret) {
    return res.status(403).json({ error: "Forbidden" });
  }
  next();
};
