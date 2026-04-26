import { Router, type IRouter } from "express";
import { eq, and, sql, count, gte } from "drizzle-orm";
import {
  db,
  usersTable,
  classesTable,
  studentsTable,
  attendanceSessionsTable,
  attendanceRecordsTable,
} from "@workspace/db";
import {
  GetAdminStatsResponse,
  GetTeacherStatsResponse,
  GetConfigResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

router.get("/config", async (_req, res): Promise<void> => {
  res.json(
    GetConfigResponse.parse({
      aiAttendanceEnabled:
        (process.env.AI_ATTENDANCE_ENABLED ?? "true").toLowerCase() !== "false",
      confidenceThreshold: Number(process.env.CONFIDENCE_THRESHOLD ?? "0.6"),
      frameIntervalMs: Number(process.env.FRAME_INTERVAL_MS ?? "400"),
    }),
  );
});

router.get(
  "/admin/stats",
  requireAuth(["admin"]),
  async (_req, res): Promise<void> => {
    const [tCount] = await db
      .select({ c: count(usersTable.id) })
      .from(usersTable)
      .where(eq(usersTable.role, "teacher"));
    const [cCount] = await db.select({ c: count(classesTable.id) }).from(classesTable);
    const [sCount] = await db.select({ c: count(studentsTable.id) }).from(studentsTable);

    const t = today();
    const [todaySessions] = await db
      .select({ c: count(attendanceSessionsTable.id) })
      .from(attendanceSessionsTable)
      .where(eq(attendanceSessionsTable.date, t));

    // Attendance rate today: total marked records / (total students * sessions today)
    const [rateRow] = await db
      .select({
        marked: sql<number>`count(${attendanceRecordsTable.id})::int`,
        sessions: sql<number>`count(distinct ${attendanceSessionsTable.id})::int`,
        totalStudents: sql<number>`(select count(*) from ${studentsTable})::int`,
      })
      .from(attendanceSessionsTable)
      .leftJoin(
        attendanceRecordsTable,
        eq(attendanceRecordsTable.sessionId, attendanceSessionsTable.id),
      )
      .where(eq(attendanceSessionsTable.date, t));

    const denom = (rateRow?.sessions ?? 0) * (rateRow?.totalStudents ?? 0);
    const rate =
      denom > 0 ? Math.min(1, (rateRow?.marked ?? 0) / denom) : 0;

    res.json(
      GetAdminStatsResponse.parse({
        totalTeachers: tCount?.c ?? 0,
        totalClasses: cCount?.c ?? 0,
        totalStudents: sCount?.c ?? 0,
        sessionsToday: todaySessions?.c ?? 0,
        attendanceRateToday: Number(rate.toFixed(3)),
      }),
    );
  },
);

router.get(
  "/teacher/stats",
  requireAuth(["teacher", "admin"]),
  async (req, res): Promise<void> => {
    const user = req.user!;
    const teacherId = user.id;

    const [classCount] = await db
      .select({ c: count(classesTable.id) })
      .from(classesTable)
      .where(eq(classesTable.teacherId, teacherId));

    const [studentCount] = await db
      .select({ c: count(studentsTable.id) })
      .from(studentsTable)
      .innerJoin(classesTable, eq(classesTable.id, studentsTable.classId))
      .where(eq(classesTable.teacherId, teacherId));

    const [activeSessions] = await db
      .select({ c: count(attendanceSessionsTable.id) })
      .from(attendanceSessionsTable)
      .innerJoin(classesTable, eq(classesTable.id, attendanceSessionsTable.classId))
      .where(
        and(
          eq(classesTable.teacherId, teacherId),
          eq(attendanceSessionsTable.status, "active"),
        ),
      );

    const t = today();
    const [todaySessions] = await db
      .select({ c: count(attendanceSessionsTable.id) })
      .from(attendanceSessionsTable)
      .innerJoin(classesTable, eq(classesTable.id, attendanceSessionsTable.classId))
      .where(
        and(
          eq(classesTable.teacherId, teacherId),
          eq(attendanceSessionsTable.date, t),
        ),
      );

    // Week attendance rate
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const [weekRow] = await db
      .select({
        marked: sql<number>`count(${attendanceRecordsTable.id})::int`,
        sessions: sql<number>`count(distinct ${attendanceSessionsTable.id})::int`,
        students: sql<number>`(select count(*) from ${studentsTable} s join ${classesTable} c on c.id = s.class_id where c.teacher_id = ${teacherId})::int`,
      })
      .from(attendanceSessionsTable)
      .innerJoin(classesTable, eq(classesTable.id, attendanceSessionsTable.classId))
      .leftJoin(
        attendanceRecordsTable,
        eq(attendanceRecordsTable.sessionId, attendanceSessionsTable.id),
      )
      .where(
        and(
          eq(classesTable.teacherId, teacherId),
          gte(attendanceSessionsTable.startedAt, weekAgo),
        ),
      );

    const wDenom = (weekRow?.sessions ?? 0) * (weekRow?.students ?? 0);
    const weekRate =
      wDenom > 0 ? Math.min(1, (weekRow?.marked ?? 0) / wDenom) : 0;

    res.json(
      GetTeacherStatsResponse.parse({
        totalClasses: classCount?.c ?? 0,
        totalStudents: studentCount?.c ?? 0,
        activeSessions: activeSessions?.c ?? 0,
        sessionsToday: todaySessions?.c ?? 0,
        attendanceRateWeek: Number(weekRate.toFixed(3)),
      }),
    );
  },
);

export default router;
