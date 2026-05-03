# Student GitHub Activity Tracker Dashboard

## Overview

A full-stack production-ready web application that tracks GitHub activity of multiple students daily, displaying analytics, rankings, and insights.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite + Tailwind CSS + Recharts
- **Scheduling**: node-cron (daily sync at 2:00 AM)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)

## Architecture

### Frontend (`artifacts/github-tracker`)
- React + Vite + Tailwind CSS
- Recharts for all data visualization
- Wouter for client-side routing
- TanStack React Query (via Orval-generated hooks)
- Pages: Dashboard, Leaderboard, Students list, Student profile, Batches, Alerts

### Backend (`artifacts/api-server`)
- Express 5 + Node.js
- Pino structured logging
- Daily cron job (node-cron) syncs all students' GitHub data at 2:00 AM
- GitHub REST API integration (rate-limit aware)
- Routes: /students, /leaderboard, /stats/*, /batches, /sync

### Database (`lib/db`)
- PostgreSQL + Drizzle ORM
- Tables: `students`, `daily_activity`

### API Contract (`lib/api-spec`)
- OpenAPI 3.1 spec at `lib/api-spec/openapi.yaml`
- Generated React Query hooks in `lib/api-client-react`
- Generated Zod validation schemas in `lib/api-zod`

## Features

1. **Dashboard Overview** — KPIs: total students, active today, commits today/week, avg score, inactive count
2. **Student Profile** — GitHub stats, top repos, language pie chart, 30-day activity graph, streak tracking
3. **Leaderboard** — Ranked by score, filterable by period (daily/weekly/monthly/all-time) and batch
4. **Daily Activity Tracking** — Per-day commit/PR/issue/repo data stored historically
5. **Alerts System** — Inactive students (no commits in 7 days), top performer highlights
6. **Smart Scoring** — Score = (commits×3) + (repos×5) + (stars×2) + (PRs×4) + (issues×1)
7. **Batch Comparison** — Side-by-side batch performance with avg score, commits, active count
8. **GitHub API Integration** — Fetches public events, repos, user data; respects rate limits

## Environment Variables

- `DATABASE_URL` — PostgreSQL connection string (auto-set by Replit)
- `GITHUB_TOKEN` — (optional) GitHub personal access token to increase API rate limits
- `SESSION_SECRET` — Session secret
- `PORT` — Auto-assigned by Replit per artifact
- `BASE_PATH` — Auto-assigned by Replit per artifact

## Notes

- The orval zod config uses `mode: "single"` to avoid duplicate type exports
- `lib/api-zod/src/index.ts` exports only from `./generated/api` (not `./generated/types`)
- Daily cron job runs at 2:00 AM server time; manual sync available via POST /api/sync/all
- GitHub token not required but greatly increases rate limits (60 → 5000 req/hour)
