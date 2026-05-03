import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, studentsTable, dailyActivityTable } from "@workspace/db";
import { CompareBatchesQueryParams } from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/batches", async (_req, res): Promise<void> => {
  const students = await db.select().from(studentsTable);

  const batchMap = new Map<string, { count: number; totalScore: number; totalCommits: number }>();
  for (const s of students) {
    if (!batchMap.has(s.batch)) {
      batchMap.set(s.batch, { count: 0, totalScore: 0, totalCommits: 0 });
    }
    const entry = batchMap.get(s.batch)!;
    entry.count++;
    entry.totalScore += s.score;
    entry.totalCommits += s.totalCommits;
  }

  const result = Array.from(batchMap.entries()).map(([batch, data]) => ({
    batch,
    studentCount: data.count,
    avgScore: data.count > 0 ? Math.round(data.totalScore / data.count) : 0,
    totalCommits: data.totalCommits,
  }));

  res.json(result);
});

router.get("/batches/compare", async (req, res): Promise<void> => {
  const parsed = CompareBatchesQueryParams.safeParse(req.query);
  const period = parsed.success ? (parsed.data.period ?? "weekly") : "weekly";

  const students = await db.select().from(studentsTable);
  const allActivity = await db.select().from(dailyActivityTable);

  const cutoff = new Date();
  if (period === "daily") cutoff.setDate(cutoff.getDate() - 1);
  else if (period === "weekly") cutoff.setDate(cutoff.getDate() - 7);
  else if (period === "monthly") cutoff.setDate(cutoff.getDate() - 30);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  const recentActivity = allActivity.filter((a) => {
    const d = typeof a.date === "string" ? a.date : (a.date as Date).toISOString().split("T")[0];
    return d >= cutoffStr;
  });

  const batches = [...new Set(students.map((s) => s.batch))];

  const result = batches.map((batch) => {
    const batchStudents = students.filter((s) => s.batch === batch);
    const batchStudentIds = new Set(batchStudents.map((s) => s.id));

    const batchActivity = recentActivity.filter((a) => batchStudentIds.has(a.studentId));

    const totalCommits = batchActivity.reduce((s, a) => s + a.commits, 0);
    const totalScore = batchActivity.reduce((s, a) => s + a.score, 0);
    const activeIds = new Set(batchActivity.filter((a) => a.commits > 0).map((a) => a.studentId));

    const avgScore = batchStudents.length > 0
      ? Math.round(totalScore / batchStudents.length)
      : 0;

    const topStudent = [...batchStudents].sort((a, b) => b.score - a.score)[0] ?? null;

    return {
      batch,
      avgScore,
      totalCommits,
      activeCount: activeIds.size,
      topStudent: topStudent
        ? {
            ...topStudent,
            lastSyncAt: topStudent.lastSyncAt ? topStudent.lastSyncAt.toISOString() : null,
            createdAt: topStudent.createdAt.toISOString(),
          }
        : null,
    };
  });

  res.json(result);
});

export default router;
