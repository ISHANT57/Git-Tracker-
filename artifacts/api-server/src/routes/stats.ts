import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, studentsTable, dailyActivityTable } from "@workspace/db";
import { GetDailyStatsQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/stats/dashboard", async (_req, res): Promise<void> => {
  const students = await db.select().from(studentsTable);

  const today = new Date().toISOString().split("T")[0];
  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);
  const weekAgoStr = weekAgo.toISOString().split("T")[0];

  const allActivity = await db.select().from(dailyActivityTable);

  const todayActivity = allActivity.filter((a) => {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    return d === today;
  });

  const weekActivity = allActivity.filter((a) => {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    return d >= weekAgoStr;
  });

  const activeToday = new Set(todayActivity.filter((a) => a.commits > 0).map((a) => a.studentId)).size;
  const totalCommitsToday = todayActivity.reduce((s, a) => s + a.commits, 0);
  const totalCommitsWeek = weekActivity.reduce((s, a) => s + a.commits, 0);

  const weekScores = weekActivity.reduce((map, a) => {
    map.set(a.studentId, (map.get(a.studentId) ?? 0) + a.score);
    return map;
  }, new Map<number, number>());

  const avgScoreWeek = weekScores.size > 0
    ? Array.from(weekScores.values()).reduce((s, v) => s + v, 0) / weekScores.size
    : 0;

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];

  const activeStudentIds = new Set(
    allActivity
      .filter((a) => {
        const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
        return d >= sevenDaysAgoStr && a.commits > 0;
      })
      .map((a) => a.studentId)
  );

  const inactiveCount = students.filter((s) => !activeStudentIds.has(s.id)).length;
  const batches = new Set(students.map((s) => s.batch));

  const sortedByScore = [...students].sort((a, b) => b.score - a.score);
  const topPerformer = sortedByScore[0] ?? null;

  res.json({
    totalStudents: students.length,
    activeToday,
    totalCommitsToday,
    totalCommitsWeek,
    avgScoreWeek: Math.round(avgScoreWeek),
    inactiveCount,
    topPerformer: topPerformer
      ? {
          ...topPerformer,
          lastSyncAt: topPerformer.lastSyncAt ? topPerformer.lastSyncAt.toISOString() : null,
          createdAt: topPerformer.createdAt.toISOString(),
        }
      : null,
    batchCount: batches.size,
  });
});

router.get("/stats/daily", async (req, res): Promise<void> => {
  const parsed = GetDailyStatsQueryParams.safeParse(req.query);
  const days = parsed.success ? (parsed.data.days ?? 14) : 14;

  const allActivity = await db.select().from(dailyActivityTable);

  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - days);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  const recent = allActivity.filter((a) => {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    return d >= cutoffStr;
  });

  const byDate = new Map<string, { commits: number; students: Set<number>; prs: number; scores: number[] }>();

  for (const a of recent) {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    if (!byDate.has(d)) {
      byDate.set(d, { commits: 0, students: new Set(), prs: 0, scores: [] });
    }
    const entry = byDate.get(d)!;
    entry.commits += a.commits;
    entry.students.add(a.studentId);
    entry.prs += a.pullRequests;
    entry.scores.push(a.score);
  }

  const result = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      totalCommits: data.commits,
      activeStudents: data.students.size,
      totalPRs: data.prs,
      avgScore: data.scores.length > 0
        ? Math.round(data.scores.reduce((s, v) => s + v, 0) / data.scores.length)
        : 0,
    }));

  res.json(result);
});

router.get("/stats/alerts", async (_req, res): Promise<void> => {
  const students = await db.select().from(studentsTable);
  const allActivity = await db.select().from(dailyActivityTable);

  const sevenDaysAgo = new Date();
  sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
  const sevenDaysAgoStr = sevenDaysAgo.toISOString().split("T")[0];

  const activeIds = new Set(
    allActivity
      .filter((a) => {
        const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
        return d >= sevenDaysAgoStr && a.commits > 0;
      })
      .map((a) => a.studentId)
  );

  const inactiveStudents = students
    .filter((s) => !activeIds.has(s.id))
    .map((s) => ({
      ...s,
      lastSyncAt: s.lastSyncAt ? s.lastSyncAt.toISOString() : null,
      createdAt: s.createdAt.toISOString(),
    }));

  const topPerformers = [...students]
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)
    .map((s, idx) => ({
      rank: idx + 1,
      student: {
        ...s,
        lastSyncAt: s.lastSyncAt ? s.lastSyncAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      },
      score: s.score,
      commits: s.totalCommits,
      repos: s.totalRepos,
      stars: s.totalStars,
      change: 0,
    }));

  res.json({ inactiveStudents, topPerformers });
});

router.get("/stats/most-improved", async (_req, res): Promise<void> => {
  const students = await db.select().from(studentsTable);
  const allActivity = await db.select().from(dailyActivityTable);

  const now = new Date();
  const d7 = new Date(now); d7.setDate(d7.getDate() - 7);
  const d14 = new Date(now); d14.setDate(d14.getDate() - 14);
  const week1Start = d7.toISOString().split("T")[0];
  const week2Start = d14.toISOString().split("T")[0];
  const todayStr = now.toISOString().split("T")[0];

  const getDateStr = (a: { date: string | Date }) =>
    typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];

  // Week 1: last 7 days, Week 2: 7-14 days ago
  const week1 = allActivity.filter((a) => { const d = getDateStr(a); return d >= week1Start && d <= todayStr; });
  const week2 = allActivity.filter((a) => { const d = getDateStr(a); return d >= week2Start && d < week1Start; });

  const scoreByStudent = (acts: typeof allActivity) => {
    const m = new Map<number, number>();
    for (const a of acts) m.set(a.studentId, (m.get(a.studentId) ?? 0) + a.commits);
    return m;
  };

  const w1Map = scoreByStudent(week1);
  const w2Map = scoreByStudent(week2);

  const improved = students.map((s) => {
    const w1 = w1Map.get(s.id) ?? 0;
    const w2 = w2Map.get(s.id) ?? 0;
    const delta = w1 - w2;
    return { student: s, thisWeek: w1, lastWeek: w2, delta };
  })
    .filter((e) => e.delta > 0 || e.thisWeek > 0)
    .sort((a, b) => b.delta - a.delta || b.thisWeek - a.thisWeek)
    .slice(0, 5);

  res.json(improved.map((e) => ({
    student: {
      ...e.student,
      lastSyncAt: e.student.lastSyncAt?.toISOString() ?? null,
      createdAt: e.student.createdAt.toISOString(),
    },
    thisWeekCommits: e.thisWeek,
    lastWeekCommits: e.lastWeek,
    improvement: e.delta,
  })));
});

router.get("/stats/languages", async (_req, res): Promise<void> => {
  const allActivity = await db.select().from(dailyActivityTable);

  const langMap = new Map<string, number>();
  for (const a of allActivity) {
    for (const lang of a.languages ?? []) {
      langMap.set(lang, (langMap.get(lang) ?? 0) + 1);
    }
  }

  const total = Array.from(langMap.values()).reduce((s, v) => s + v, 0);
  const result = Array.from(langMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([language, count]) => ({
      language,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }));

  res.json(result);
});

router.get("/students/:username/percentile", async (req, res): Promise<void> => {
  const { username } = req.params;
  const students = await db.select().from(studentsTable);
  const sorted = [...students].sort((a, b) => b.score - a.score);
  const idx = sorted.findIndex((s) => s.username === username);

  if (idx === -1) {
    res.status(404).json({ error: "Student not found" });
    return;
  }

  const rank = idx + 1;
  const total = sorted.length;
  const percentile = total > 1 ? Math.round(((total - rank) / (total - 1)) * 100) : 100;

  res.json({ rank, total, percentile });
});

/* ── Commit-day heatmap ──────────────────────────────────────────────────── */
router.get("/stats/commit-heatmap", async (_req, res): Promise<void> => {
  const allActivity = await db.select().from(dailyActivityTable);

  const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // Day-of-week totals (for bar chart)
  const dayTotals: { commits: number; active: Set<number> }[] = Array.from({ length: 7 }, () => ({ commits: 0, active: new Set<number>() }));

  // Last 90 days grid
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - 90);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  const gridMap = new Map<string, number>(); // date → total commits

  for (const a of allActivity) {
    const dateStr = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    const d = new Date(dateStr + "T12:00:00Z");
    const dow = d.getUTCDay();
    dayTotals[dow].commits += a.commits;
    if (a.commits > 0) dayTotals[dow].active.add(a.studentId);

    if (dateStr >= cutoffStr) {
      gridMap.set(dateStr, (gridMap.get(dateStr) ?? 0) + a.commits);
    }
  }

  const dayStats = DAY_NAMES.map((name, i) => ({
    day: name,
    commits: dayTotals[i].commits,
    activeStudents: dayTotals[i].active.size,
  }));

  const peakDay = dayStats.reduce((a, b) => (b.commits > a.commits ? b : a), dayStats[0]);

  // Build a sorted grid for the last 90 days
  const grid = Array.from(gridMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, commits]) => ({
      date,
      commits,
      dow: new Date(date + "T12:00:00Z").getUTCDay(),
    }));

  const maxCommits = grid.reduce((m, g) => Math.max(m, g.commits), 0);

  res.json({ dayStats, peakDay: peakDay.day, grid, maxCommits });
});

/* ── Language trend chart ────────────────────────────────────────────────── */
router.get("/stats/language-trends", async (req, res): Promise<void> => {
  const months = Math.min(parseInt(req.query.months as string) || 6, 12);
  const allActivity = await db.select().from(dailyActivityTable);

  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - months);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  // month → lang → count
  const monthMap = new Map<string, Map<string, number>>();
  const totalLang = new Map<string, number>();

  for (const a of allActivity) {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    if (d < cutoffStr) continue;
    const month = d.substring(0, 7);
    if (!monthMap.has(month)) monthMap.set(month, new Map());
    const lm = monthMap.get(month)!;
    for (const lang of a.languages ?? []) {
      lm.set(lang, (lm.get(lang) ?? 0) + 1);
      totalLang.set(lang, (totalLang.get(lang) ?? 0) + 1);
    }
  }

  const topLangs = Array.from(totalLang.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 7)
    .map(([l]) => l);

  const sortedMonths = Array.from(monthMap.keys()).sort();
  const series = sortedMonths.map((month) => {
    const lm = monthMap.get(month)!;
    const entry: Record<string, string | number> = { month };
    for (const lang of topLangs) entry[lang] = lm.get(lang) ?? 0;
    return entry;
  });

  res.json({ series, languages: topLangs });
});

export default router;
