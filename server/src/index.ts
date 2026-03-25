import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";

import { globalRateLimiter, voteRateLimiter } from "./middleware/rateLimiter";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler";

import healthRouter from "./routes/health";
import issuesRouter from "./routes/issues";
import votesRouter from "./routes/votes";
import usersRouter from "./routes/users";
import statsRouter from "./routes/stats";
import argumentsRouter from "./routes/arguments";
import moderationRouter from "./routes/moderation";
import policyRouter from "./routes/policy";
import publicRouter from "./routes/public";
import { db } from "./db/client";
import { issues } from "./db/schema";
import { eq } from "drizzle-orm";
import { recomputeIssueStats, runManipulationHeuristics } from "./lib/stats";

const app = express();
const PORT = parseInt(process.env.PORT || "3001", 10);

app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);

app.use(
  cors({
    origin: process.env.ALLOWED_ORIGIN || "*",
    credentials: true,
  })
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(globalRateLimiter);

app.use("/api/health", healthRouter);
app.use("/api/issues", issuesRouter);
app.use("/api/votes", voteRateLimiter, votesRouter);
app.use("/api/users", usersRouter);
app.use("/api/stats", statsRouter);
app.use("/api/arguments", argumentsRouter);
app.use("/api/moderation", moderationRouter);
app.use("/api/policy", policyRouter);
app.use("/api/public", publicRouter);

app.use(notFoundHandler);
app.use(errorHandler);

const HOST = process.env.HOST || "0.0.0.0";

app.listen(PORT, HOST, () => {
  console.log(`[Public Signal API] running on http://${HOST}:${PORT}`);
});

const STATS_CRON_MS = parseInt(process.env.STATS_CRON_MS || "", 10) || 10 * 60 * 1000;

setInterval(async () => {
  try {
    const live = await db
      .select({ id: issues.id })
      .from(issues)
      .where(eq(issues.status, "live"))
      .limit(500);
    for (const row of live) {
      await recomputeIssueStats(row.id);
      await runManipulationHeuristics(row.id);
    }
  } catch (e) {
    console.warn("[cron] stats/manipulation refresh failed", e);
  }
}, STATS_CRON_MS);

export default app;
