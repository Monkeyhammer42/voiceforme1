import "dotenv/config";
import { sql } from "drizzle-orm";
import { db, pool } from "../server/src/db/client";
import {
  issues,
  issueStats,
  issueVariants,
  issueFacts,
  arguments_,
  policyComparisons,
} from "../server/src/db/schema";

async function main() {
  const [{ c }] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(issues);

  if ((c ?? 0) > 0) {
    console.log("Issues already present — skipping seed. Clear DB to re-seed.");
    await pool.end();
    process.exit(0);
  }

  const now = new Date();

  const seeds: {
    slug: string;
    title: string;
    summary: string;
    scope: "national" | "local";
    region?: string;
    variants: { label: string; questionText: string; isDefault: boolean }[];
    facts: { statement: string; sourceLabel: string; sourceUrl?: string }[];
    args: { side: "for" | "against"; text: string }[];
    policy?: { title: string; policyDecision: string; sourceLabel: string };
  }[] = [
    {
      slug: "nhs-funding-priority",
      title: "NHS funding priority vs other public services",
      summary:
        "How should the UK balance NHS funding with schools, local government, and defence in the next spending review?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText:
            "Should the government prioritise NHS funding over other services?",
          isDefault: true,
        },
        {
          label: "Emphasis on crisis",
          questionText:
            "Given NHS pressures, should funding shift decisively toward health even if others are squeezed?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "UK health spending as a share of GDP has risen over the past decade but remains near peer averages.",
          sourceLabel: "ONS / HM Treasury (illustrative)",
        },
        {
          statement:
            "Local authorities have faced real-terms pressure on social care and children’s services.",
          sourceLabel: "LGA summaries (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Health is a universal risk — prioritising NHS reduces catastrophic harm and supports workforce retention.",
        },
        {
          side: "against",
          text: "Over-weighting health can hollow out prevention in housing, education, and local services that drive demand.",
        },
      ],
      policy: {
        title: "Recent spending review direction",
        policyDecision:
          "Government maintained multi-year NHS envelopes while capping other departments (illustrative).",
        sourceLabel: "Parliamentary debate record (illustrative)",
      },
    },
    {
      slug: "housing-supply-reform",
      title: "Housing supply and planning reform",
      summary:
        "Should planning rules be loosened to accelerate homebuilding in high-demand areas, and what safeguards matter?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Do you support stronger incentives for new housing supply?",
          isDefault: true,
        },
        {
          label: "Local voice",
          questionText:
            "Should local communities retain veto power even if national targets are missed?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "House prices relative to incomes have risen sharply in several UK regions since 2000.",
          sourceLabel: "ONS house price data (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "More supply is the durable route to affordability when paired with infrastructure investment.",
        },
        {
          side: "against",
          text: "Uncontrolled development can strain transport, schools, and green space without compensating investment.",
        },
      ],
    },
    {
      slug: "net-zero-pace",
      title: "Pace of net-zero transition",
      summary:
        "Should the UK accelerate decarbonisation timelines for industry and home heating, or stabilise costs first?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Should the UK accelerate net-zero timelines?",
          isDefault: true,
        },
        {
          label: "Cost framing",
          questionText:
            "Should decarbonisation slow if household bills rise sharply?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "Electricity generation emissions have fallen as renewables share grew.",
          sourceLabel: "DESNZ / grid data (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Credible transition plans reduce stranded assets and attract investment.",
        },
        {
          side: "against",
          text: "Rapid mandates without subsidies can regress public support and hurt low-income households.",
        },
      ],
    },
    {
      slug: "manchester-local-transport",
      title: "Greater Manchester local transport funding",
      summary:
        "Should more transport funding be devolved to combined authorities versus central grant competitions?",
      scope: "local",
      region: "Greater Manchester",
      variants: [
        {
          label: "Neutral",
          questionText: "Support devolved transport budgets for Greater Manchester?",
          isDefault: true,
        },
        {
          label: "Accountability",
          questionText:
            "Should devolution require published service outcomes every year?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "Combined authorities can integrate bus and active travel programmes across districts.",
          sourceLabel: "TfGM strategy docs (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Local control aligns investment with congestion hotspots and housing growth.",
        },
        {
          side: "against",
          text: "Fragmented accountability can duplicate overhead without national network coherence.",
        },
      ],
    },
    {
      slug: "education-attendance",
      title: "School attendance and mental health support",
      summary:
        "What balance should schools strike between strict attendance targets and mental-health accommodations?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Prioritise attendance targets or flexible support?",
          isDefault: true,
        },
        {
          label: "Outcomes",
          questionText:
            "Should funding follow pupils with sustained absence to specialist support?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "Persistent absence rates rose post-pandemic across several age groups.",
          sourceLabel: "DfE statistics (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Predictable attendance supports learning continuity and reduces attainment gaps.",
        },
        {
          side: "against",
          text: "Rigid targets can worsen anxiety without adequate counselling capacity.",
        },
      ],
    },
    {
      slug: "digital-privacy",
      title: "Public-sector use of personal data",
      summary:
        "Should the UK expand secure data sharing across departments to improve services, with stricter oversight?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Expand careful data sharing for better services?",
          isDefault: true,
        },
        {
          label: "Rights",
          questionText:
            "Should individuals receive cash-like compensation for major data breaches?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "The ICO can levy fines for serious breaches of UK GDPR principles.",
          sourceLabel: "ICO guidance (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Interoperability reduces error and administrative burden for citizens.",
        },
        {
          side: "against",
          text: "Centralisation increases catastrophic breach impact and trust erosion.",
        },
      ],
    },
    {
      slug: "immigration-skills",
      title: "Immigration routes for skills shortages",
      summary:
        "Should shortage occupations lists be expanded faster to fill NHS and construction gaps?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Expand skills-based immigration for shortage sectors?",
          isDefault: true,
        },
        {
          label: "Training first",
          questionText:
            "Should domestic training quotas be met before expanding visas?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "Employer sponsorship routes exist for specific occupations with salary thresholds.",
          sourceLabel: "Home Office guidance (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Targeted visas prevent critical service collapse while tax revenues fund public services.",
        },
        {
          side: "against",
          text: "Visa expansion without training investment can suppress wages for domestic entrants.",
        },
      ],
    },
    {
      slug: "scotland-devolution",
      title: "Further devolution to Scotland",
      summary:
        "Should additional tax and welfare levers move to Holyrood within the UK framework?",
      scope: "national",
      variants: [
        {
          label: "Neutral",
          questionText: "Support further devolution of fiscal levers to Scotland?",
          isDefault: true,
        },
        {
          label: "Solidarity",
          questionText:
            "Should block grant adjustments be more transparent to the public?",
          isDefault: false,
        },
      ],
      facts: [
        {
          statement:
            "The Barnett formula determines changes to Scottish Government funding from UK spending decisions.",
          sourceLabel: "HMT explainer (illustrative)",
        },
      ],
      args: [
        {
          side: "for",
          text: "Closer accountability to Scottish voters can improve policy fit.",
        },
        {
          side: "against",
          text: "Complex fiscal splits can obscure UK-wide redistribution and risk disputes.",
        },
      ],
    },
  ];

  for (const s of seeds) {
    const [issue] = await db
      .insert(issues)
      .values({
        slug: s.slug,
        title: s.title,
        summary: s.summary,
        scope: s.scope,
        region: s.region,
        status: "live",
        moderationStatus: "approved",
        allowedVoteTypes: ["standard", "ranked", "tradeoff", "budget", "prediction"],
        publishedAt: now,
        supportThreshold: 50,
        supportCount: 0,
      })
      .returning();

    await db.insert(issueStats).values({ issueId: issue.id });

    for (const v of s.variants) {
      await db.insert(issueVariants).values({
        issueId: issue.id,
        label: v.label,
        questionText: v.questionText,
        isDefault: v.isDefault,
      });
    }

    let order = 0;
    for (const f of s.facts) {
      await db.insert(issueFacts).values({
        issueId: issue.id,
        statement: f.statement,
        sourceLabel: f.sourceLabel,
        sourceUrl: f.sourceUrl,
        displayOrder: order++,
      });
    }

    for (const a of s.args) {
      await db.insert(arguments_).values({
        issueId: issue.id,
        side: a.side,
        text: a.text,
        isCurated: true,
        moderationStatus: "approved",
      });
    }

    if (s.policy) {
      await db.insert(policyComparisons).values({
        issueId: issue.id,
        title: s.policy.title,
        policyDecision: s.policy.policyDecision,
        sourceLabel: s.policy.sourceLabel,
        publicOpinionSummary: "Illustrative comparison row for demos.",
      });
    }
  }

  console.log(`Seeded ${seeds.length} live issues with facts, variants, arguments.`);
  await pool.end();
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
