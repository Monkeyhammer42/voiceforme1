import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  real,
  jsonb,
  uuid,
  varchar,
  index,
  uniqueIndex,
  pgEnum,
} from "drizzle-orm/pg-core";

export const issueStatusEnum = pgEnum("issue_status", [
  "draft",
  "live",
  "closed",
  "under_review",
]);

export const issueScopeEnum = pgEnum("issue_scope", ["national", "local"]);

export const voteTypeEnum = pgEnum("vote_type", [
  "standard",
  "ranked",
  "tradeoff",
  "budget",
  "prediction",
]);

export const standardOptionEnum = pgEnum("standard_option", [
  "increase",
  "maintain",
  "decrease",
  "abolish",
  "unsure",
]);

export const confidenceLevelEnum = pgEnum("confidence_level", [
  "low",
  "medium",
  "high",
]);

export const votePhaseEnum = pgEnum("vote_phase", ["before_evidence", "after_evidence"]);

export const argumentSideEnum = pgEnum("argument_side", ["for", "against"]);

export const manipulationSeverityEnum = pgEnum("manipulation_severity", [
  "low",
  "medium",
  "high",
  "critical",
]);

export const reputationActionEnum = pgEnum("reputation_action", [
  "viewed_evidence",
  "submitted_argument",
  "argument_upvoted",
  "consistent_participation",
  "vote_cast",
  "issue_submitted",
  "issue_approved",
]);

export const moderationStatusEnum = pgEnum("moderation_status", [
  "pending",
  "approved",
  "rejected",
  "needs_revision",
]);

export const auditActionEnum = pgEnum("audit_action", [
  "vote_cast",
  "vote_changed",
  "issue_created",
  "issue_status_changed",
  "argument_submitted",
  "argument_upvoted",
  "flag_created",
  "user_registered",
  "evidence_viewed",
]);

export const users = pgTable(
  "users",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    anonymousId: varchar("anonymous_id", { length: 64 }).notNull().unique(),
    postcodePrefix: varchar("postcode_prefix", { length: 4 }),
    ageBand: varchar("age_band", { length: 10 }),
    tenureType: varchar("tenure_type", { length: 20 }),
    reputationScore: integer("reputation_score").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    lastSeenAt: timestamp("last_seen_at").defaultNow().notNull(),
  },
  (t) => ({
    anonIdIdx: uniqueIndex("users_anonymous_id_idx").on(t.anonymousId),
    postcodePrefixIdx: index("users_postcode_prefix_idx").on(t.postcodePrefix),
  })
);

export const issues = pgTable(
  "issues",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: varchar("slug", { length: 120 }).notNull().unique(),
    title: text("title").notNull(),
    summary: text("summary").notNull(),
    description: text("description"),
    scope: issueScopeEnum("scope").default("national").notNull(),
    region: varchar("region", { length: 100 }),
    status: issueStatusEnum("status").default("draft").notNull(),
    allowedVoteTypes: jsonb("allowed_vote_types")
      .$type<
        ("standard" | "ranked" | "tradeoff" | "budget" | "prediction")[]
      >()
      .default([]),
    submittedByUserId: uuid("submitted_by_user_id").references(() => users.id),
    moderationStatus: moderationStatusEnum("moderation_status").default("pending"),
    moderationNotes: text("moderation_notes"),
    supportThreshold: integer("support_threshold").default(50),
    supportCount: integer("support_count").default(0),
    totalVotes: integer("total_votes").default(0).notNull(),
    evidenceViewedCount: integer("evidence_viewed_count").default(0).notNull(),
    mindChangedCount: integer("mind_changed_count").default(0).notNull(),
    publishedAt: timestamp("published_at"),
    closedAt: timestamp("closed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    slugIdx: uniqueIndex("issues_slug_idx").on(t.slug),
    statusIdx: index("issues_status_idx").on(t.status),
    scopeIdx: index("issues_scope_idx").on(t.scope),
    regionIdx: index("issues_region_idx").on(t.region),
    createdAtIdx: index("issues_created_at_idx").on(t.createdAt),
  })
);

export const issueVariants = pgTable(
  "issue_variants",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    label: varchar("label", { length: 80 }).notNull(),
    questionText: text("question_text").notNull(),
    isDefault: boolean("is_default").default(false).notNull(),
    voteCount: integer("vote_count").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    issueVariantIdx: index("issue_variants_issue_id_idx").on(t.issueId),
  })
);

export const issueFacts = pgTable(
  "issue_facts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    statement: text("statement").notNull(),
    sourceLabel: text("source_label").notNull(),
    sourceUrl: text("source_url"),
    perspective: varchar("perspective", { length: 60 }),
    displayOrder: integer("display_order").default(0).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    issueFactsIssueIdx: index("issue_facts_issue_id_idx").on(t.issueId),
  })
);

export const arguments_ = pgTable(
  "arguments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    submittedByUserId: uuid("submitted_by_user_id").references(() => users.id),
    side: argumentSideEnum("side").notNull(),
    text: text("text").notNull(),
    upvotes: integer("upvotes").default(0).notNull(),
    isCurated: boolean("is_curated").default(false).notNull(),
    moderationStatus: moderationStatusEnum("moderation_status").default("approved"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    argumentsIssueIdx: index("arguments_issue_id_idx").on(t.issueId),
    argumentsSideIdx: index("arguments_side_idx").on(t.side),
  })
);

export const argumentUpvotes = pgTable(
  "argument_upvotes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    argumentId: uuid("argument_id")
      .notNull()
      .references(() => arguments_.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    argUpvoteUnique: uniqueIndex("argument_upvotes_unique_idx").on(
      t.argumentId,
      t.userId
    ),
  })
);

export const votes = pgTable(
  "votes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    variantId: uuid("variant_id").references(() => issueVariants.id),
    voteType: voteTypeEnum("vote_type").default("standard").notNull(),
    phase: votePhaseEnum("phase").default("before_evidence").notNull(),
    standardOption: standardOptionEnum("standard_option"),
    confidenceLevel: confidenceLevelEnum("confidence_level"),
    confidenceWeight: real("confidence_weight").default(1.0),
    hasViewedEvidence: boolean("has_viewed_evidence").default(false).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    votesIssueIdx: index("votes_issue_id_idx").on(t.issueId),
    votesUserIdx: index("votes_user_id_idx").on(t.userId),
    votesActiveUnique: uniqueIndex("votes_active_unique_idx").on(
      t.issueId,
      t.userId,
      t.phase,
      t.voteType
    ),
    votesCreatedAtIdx: index("votes_created_at_idx").on(t.createdAt),
  })
);

export const voteVersions = pgTable(
  "vote_versions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    phase: votePhaseEnum("phase").notNull(),
    standardOption: standardOptionEnum("standard_option"),
    confidenceLevel: confidenceLevelEnum("confidence_level"),
    snapshotData: jsonb("snapshot_data"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    voteVersionsVoteIdx: index("vote_versions_vote_id_idx").on(t.voteId),
    voteVersionsIssueIdx: index("vote_versions_issue_id_idx").on(t.issueId),
  })
);

export const rankedVotes = pgTable(
  "ranked_votes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rankings: jsonb("rankings").$type<{ option: string; rank: number }[]>().notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    rankedVotesIssueIdx: index("ranked_votes_issue_id_idx").on(t.issueId),
  })
);

export const tradeoffVotes = pgTable(
  "tradeoff_votes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    chosenOption: text("chosen_option").notNull(),
    acceptedTradeoff: text("accepted_tradeoff").notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    tradeoffVotesIssueIdx: index("tradeoff_votes_issue_id_idx").on(t.issueId),
  })
);

export const budgetAllocations = pgTable(
  "budget_allocations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    totalBudget: integer("total_budget").notNull(),
    allocations: jsonb("allocations")
      .$type<{ category: string; amount: number }[]>()
      .notNull(),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    budgetAllocationsIssueIdx: index("budget_allocations_issue_id_idx").on(t.issueId),
  })
);

export const predictions = pgTable(
  "predictions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    voteId: uuid("vote_id")
      .notNull()
      .references(() => votes.id, { onDelete: "cascade" }),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    predictedOption: standardOptionEnum("predicted_option").notNull(),
    confidence: confidenceLevelEnum("confidence").notNull(),
    reasoning: text("reasoning"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    predictionsIssueIdx: index("predictions_issue_id_idx").on(t.issueId),
  })
);

export const issueStats = pgTable(
  "issue_stats",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" })
      .unique(),
    totalVotes: integer("total_votes").default(0).notNull(),
    weightedVoteSum: real("weighted_vote_sum").default(0).notNull(),
    increaseCount: integer("increase_count").default(0).notNull(),
    maintainCount: integer("maintain_count").default(0).notNull(),
    decreaseCount: integer("decrease_count").default(0).notNull(),
    abolishCount: integer("abolish_count").default(0).notNull(),
    unsureCount: integer("unsure_count").default(0).notNull(),
    lowConfidenceCount: integer("low_confidence_count").default(0).notNull(),
    mediumConfidenceCount: integer("medium_confidence_count").default(0).notNull(),
    highConfidenceCount: integer("high_confidence_count").default(0).notNull(),
    evidenceViewedCount: integer("evidence_viewed_count").default(0).notNull(),
    mindChangedCount: integer("mind_changed_count").default(0).notNull(),
    mindChangedPercent: real("mind_changed_percent").default(0).notNull(),
    demographicSkew: jsonb("demographic_skew"),
    variantDivergence: jsonb("variant_divergence"),
    consensusClusters: jsonb("consensus_clusters"),
    timeseriesData: jsonb("timeseries_data"),
    lastComputedAt: timestamp("last_computed_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (t) => ({
    issueStatsIssueIdx: uniqueIndex("issue_stats_issue_id_unique_idx").on(t.issueId),
  })
);

export const manipulationFlags = pgTable(
  "manipulation_flags",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    flagType: varchar("flag_type", { length: 60 }).notNull(),
    severity: manipulationSeverityEnum("severity").notNull(),
    details: jsonb("details"),
    isActive: boolean("is_active").default(true).notNull(),
    resolvedAt: timestamp("resolved_at"),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    manipFlagsIssueIdx: index("manipulation_flags_issue_id_idx").on(t.issueId),
    manipFlagsActiveIdx: index("manipulation_flags_active_idx").on(t.isActive),
  })
);

export const auditLogs = pgTable(
  "audit_logs",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id").references(() => users.id),
    issueId: uuid("issue_id").references(() => issues.id),
    action: auditActionEnum("action").notNull(),
    entityType: varchar("entity_type", { length: 60 }),
    entityId: uuid("entity_id"),
    metadata: jsonb("metadata"),
    ipHash: varchar("ip_hash", { length: 64 }),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    auditLogsUserIdx: index("audit_logs_user_id_idx").on(t.userId),
    auditLogsIssueIdx: index("audit_logs_issue_id_idx").on(t.issueId),
    auditLogsActionIdx: index("audit_logs_action_idx").on(t.action),
    auditLogsCreatedAtIdx: index("audit_logs_created_at_idx").on(t.createdAt),
  })
);

export const reputationEvents = pgTable(
  "reputation_events",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    action: reputationActionEnum("action").notNull(),
    points: integer("points").notNull(),
    relatedEntityId: uuid("related_entity_id"),
    relatedEntityType: varchar("related_entity_type", { length: 60 }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    reputationEventsUserIdx: index("reputation_events_user_id_idx").on(t.userId),
  })
);

export const issueSupports = pgTable(
  "issue_supports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    issueSupportsUnique: uniqueIndex("issue_supports_unique_idx").on(
      t.issueId,
      t.userId
    ),
  })
);

export const policyComparisons = pgTable(
  "policy_comparisons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    issueId: uuid("issue_id")
      .notNull()
      .references(() => issues.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    publicOpinionSummary: text("public_opinion_summary"),
    policyDecision: text("policy_decision").notNull(),
    policyDecisionDate: timestamp("policy_decision_date"),
    sourceLabel: text("source_label").notNull(),
    sourceUrl: text("source_url"),
    divergenceScore: real("divergence_score"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (t) => ({
    policyComparisonsIssueIdx: index("policy_comparisons_issue_id_idx").on(t.issueId),
  })
);
