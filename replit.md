# Public Signal

A real-time, bias-aware public opinion and civic decision-making platform for the UK.

## Architecture

**Monorepo layout:**
- `server/` — Express + TypeScript backend API
- `client/` — Vite + React + TypeScript frontend
- `drizzle/` — Generated database migration files
- `scripts/` — Dev utilities (concurrent process launcher)

**Tech Stack:**
- Frontend: Vite 8 + React 19 + TypeScript + TailwindCSS v4 + Zustand + React Query + wouter
- Backend: Node.js 20 + Express + TypeScript + Drizzle ORM
- Database: PostgreSQL (Replit managed)
- Validation: Zod
- Caching/Rate limiting: ioredis (Redis optional, degrades gracefully without REDIS_URL)

## Running in Dev

Single workflow: `node scripts/dev.js`
- Backend API: `http://localhost:3001`
- Frontend: `http://localhost:5000` (proxies `/api/*` to 3001)

## Database Schema

All tables are in PostgreSQL. Enum types are defined first.

**Core tables:**
- `users` — anonymous user identities (no PII)
- `issues` — civic topics with scope (national/local), status lifecycle
- `issue_variants` — multiple question phrasings per issue (for bias detection)
- `issue_facts` — sourced evidence per issue
- `arguments` — structured for/against arguments with moderation
- `argument_upvotes` — unique upvotes per user per argument

**Voting tables:**
- `votes` — master vote record with type, phase, confidence weighting
- `vote_versions` — before/after evidence history
- `ranked_votes` — ranked preference data
- `tradeoff_votes` — trade-off choice data
- `budget_allocations` — budget distribution votes
- `predictions` — prediction votes

**Analysis & integrity:**
- `issue_stats` — aggregated stats per issue (denormalized for performance)
- `manipulation_flags` — detection of coordinated/bot activity
- `audit_logs` — full action log
- `reputation_events` — user reputation history
- `issue_supports` — support threshold tracking for submitted issues
- `policy_comparisons` — public opinion vs actual policy decisions

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| GET | /api/health | Health + DB check |
| GET | /api/issues | List live issues |
| GET | /api/issues/:slug | Issue detail + facts + variants + arguments |
| POST | /api/issues | Create draft issue |
| POST | /api/votes/standard | Cast standard vote |
| POST | /api/votes/ranked | Cast ranked vote |
| POST | /api/votes/budget | Cast budget allocation vote |
| POST | /api/votes/prediction | Cast prediction vote |
| GET | /api/votes/issue/:id/user/:uid | Get user's votes on issue |
| POST | /api/users | Register anonymous user |
| GET | /api/users/:id | Get user + reputation history |
| GET | /api/stats/issue/:id | Aggregated issue stats |
| GET | /api/stats/issue/:id/timeseries | Vote timeseries |
| GET | /api/stats/issue/:id/bias | Per-variant bias breakdown |
| GET | /api/arguments/issue/:id | Arguments for/against |
| POST | /api/arguments | Submit argument |
| POST | /api/arguments/:id/upvote | Upvote an argument |
| PATCH | /api/moderation/issues/:id | Moderate issue |
| PATCH | /api/moderation/arguments/:id | Moderate argument |
| POST | /api/moderation/flags | Flag manipulation |

## Confidence Weighting

- low: 0.5
- medium: 1.0
- high: 1.5

## Vote Phases

- `before_evidence` — gut reaction vote
- `after_evidence` — informed vote (tracked separately for mind-change stats)

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection (set by Replit)
- `REDIS_URL` — Optional Redis for caching/rate limiting
- `PORT` — Backend port (default: 3001)
- `ALLOWED_ORIGIN` — CORS origin (default: *)

## Deployment

Build: `npm run build` (TypeScript compile + Vite bundle)
Run: `node dist/server/src/index.js`
Target: Autoscale
