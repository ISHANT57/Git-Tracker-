# Git-Tracker (earlier version)

> **This is an earlier version of [sitare-github-tracker](https://github.com/ISHANT57/sitare-github-tracker), which is the maintained project.** Use that repository for the current code and docs.

A dashboard that tracks the daily GitHub activity of Sitare University students.

**Live (this version):** https://sitare-github-tracker-kw0h.onrender.com

## What it is

The first snapshot of the Sitare GitHub Activity Tracker. It syncs students from the `Sitare-University` GitHub organization, pulls their public activity from the GitHub API on a daily schedule, and shows a dashboard, leaderboard, student profiles, student comparison and inactivity alerts, with AI insights from Google Gemini. Compared with sitare-github-tracker it has no GitHub login or admin controls, no configurable scoring, weekly goals or webhook sync, and no tests.

## Tech stack

React, Vite, Tailwind CSS and Recharts on the frontend; Node.js, Express 5 and node-cron on the backend; PostgreSQL with Drizzle ORM; Google Gemini; pnpm workspaces and TypeScript.

## How to run

Requires Node.js 24, pnpm and a PostgreSQL database.

```bash
pnpm install

# Environment variables (set in your shell): DATABASE_URL or NEON_DATABASE_URL and
# GEMINI_API_KEY (both required: the server will not start without a Gemini key),
# GITHUB_TOKEN (optional, raises GitHub rate limits)
pnpm --filter @workspace/db run push
BASE_PATH=/ PORT=3000 pnpm --filter @workspace/github-tracker run build
pnpm --filter @workspace/api-server run build
NODE_ENV=production PORT=3000 pnpm --filter @workspace/api-server run start
```

Then open `http://localhost:3000`.
