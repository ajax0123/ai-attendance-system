import { Router, type IRouter } from "express";
import { eq, and, desc, sql, count } from "drizzle-orm";
import {
  db,
  classesTable,
  studentsTable,
  attendanceSessionsTable,
  attendanceRecordsTable,
} from "@workspace/db";
import {
  ListClassSessionsParams,
  ListClassSessionsResponse,
  StartSessionParams,
  GetSessionParams,
  GetSessionResponse,
  CloseSessionParams,
  CloseSessionResponse,
  MarkAttendanceParams,
  MarkAttendanceBody,
  MarkAttendanceResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

function todayDateString(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

async function assertClassAccess(
  classId: number,
  user: { id: number; role: string },
): Promise<{ ok: boolean; status?: number; message?: string; teacherId?: number }> {
  const [cls] = await db
    .select({ id: classesTable.id, teacherId: classesTable.teacherId })
    .from(classesTable)
    .where(eq(classesTable.id, classId))
    .limit(1);
  if (!cls) return { ok: false, status: 404, message: "Class not found" };
  if (user.role === "teacher" && cls.teacherId !== user.id) {
    return { ok: false, status: 403, message: "Not your class" };
  }
  return { ok: true, teacherId: cls.teacherId };
}

async function totalsForClass(
  classId: number,
): Promise<{ total: number }> {
  const [r] = await db
    .select({ c: count(studentsTable.id) })
    .from(studentsTable)
    .where(eq(studentsTable.classId, classId));
  return { total: r?.c ?? 0 };
}

async function markedCount(sessionId: number): Promise<number> {
  const [r] = await db
    .select({ c: count(attendanceRecordsTable.id) })
    .from(attendanceRecordsTable)
    .where(eq(attendanceRecordsTable.sessionId, sessionId));
  return r?.c ?? 0;
}

router.get(
  "/classes/:id/sessions",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = ListClassSessionsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const totals = await totalsForClass(params.data.id);
    const sessions = await db
      .select({
        id: attendanceSessionsTable.id,
        classId: attendanceSessionsTable.classId,
        className: classesTable.name,
        teacherId: attendanceSessionsTable.teacherId,
        date: attendanceSessionsTable.date,
        status: attendanceSessionsTable.status,
        startedAt: attendanceSessionsTable.startedAt,
        closedAt: attendanceSessionsTable.closedAt,
        marked: sql<number>`count(${attendanceRecordsTable.id})::int`,
      })
      .from(attendanceSessionsTable)
      .innerJoin(classesTable, eq(classesTable.id, attendanceSessionsTable.classId))
      .leftJoin(
        attendanceRecordsTable,
        eq(attendanceRecordsTable.sessionId, attendanceSessionsTable.id),
      )
      .where(eq(attendanceSessionsTable.classId, params.data.id))
      .groupBy(
        attendanceSessionsTable.id,
        classesTable.name,
      )
      .orderBy(desc(attendanceSessionsTable.startedAt));

    res.json(
      ListClassSessionsResponse.parse(
        sessions.map((s) => ({
          id: s.id,
          classId: s.classId,
          className: s.className,
          teacherId: s.teacherId,
          date: s.date,
          status: s.status,
          markedCount: s.marked,
          totalStudents: totals.total,
          startedAt: s.startedAt.toISOString(),
          closedAt: s.closedAt ? s.closedAt.toISOString() : null,
        })),
      ),
    );
  },
);

router.post(
  "/classes/:id/sessions",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = StartSessionParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const today = todayDateString();
    const [existing] = await db
      .select()
      .from(attendanceSessionsTable)
      .where(
        and(
          eq(attendanceSessionsTable.classId, params.data.id),
          eq(attendanceSessionsTable.date, today),
          eq(attendanceSessionsTable.status, "active"),
        ),
      )
      .limit(1);
    if (existing) {
      res.status(409).json({
        error: "SESSION_ACTIVE",
        message: "An active session already exists for today",
      });
      return;
    }

    const [created] = await db
      .insert(attendanceSessionsTable)
      .values({
        classId: params.data.id,
        teacherId: req.user!.id,
        date: today,
      })
      .returning();

    const [cls] = await db
      .select({ name: classesTable.name })
      .from(classesTable)
      .where(eq(classesTable.id, params.data.id));
    const totals = await totalsForClass(params.data.id);

    res.status(201).json({
      id: created!.id,
      classId: created!.classId,
      className: cls?.name ?? "",
      teacherId: created!.teacherId,
      date: created!.date,
      status: created!.status,
      markedCount: 0,
      totalStudents: totals.total,
      startedAt: created!.startedAt.toISOString(),
      closedAt: null,
    });
  },
);

router.get(
  "/sessions/:id",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = GetSessionParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    const [session] = await db
      .select({
        id: attendanceSessionsTable.id,
        classId: attendanceSessionsTable.classId,
        className: classesTable.name,
        teacherId: attendanceSessionsTable.teacherId,
        date: attendanceSessionsTable.date,
        status: attendanceSessionsTable.status,
        startedAt: attendanceSessionsTable.startedAt,
        closedAt: attendanceSessionsTable.closedAt,
      })
      .from(attendanceSessionsTable)
      .innerJoin(classesTable, eq(classesTable.id, attendanceSessionsTable.classId))
      .where(eq(attendanceSessionsTable.id, params.data.id))
      .limit(1);

    if (!session) {
      res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      return;
    }
    const access = await assertClassAccess(session.classId, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const records = await db
      .select({
        id: attendanceRecordsTable.id,
        sessionId: attendanceRecordsTable.sessionId,
        studentId: attendanceRecordsTable.studentId,
        studentName: studentsTable.name,
        rollNumber: studentsTable.rollNumber,
        confidence: attendanceRecordsTable.confidence,
        markedAt: attendanceRecordsTable.markedAt,
      })
      .from(attendanceRecordsTable)
      .innerJoin(studentsTable, eq(studentsTable.id, attendanceRecordsTable.studentId))
      .where(eq(attendanceRecordsTable.sessionId, session.id))
      .orderBy(desc(attendanceRecordsTable.markedAt));

    const totals = await totalsForClass(session.classId);

    res.json(
      GetSessionResponse.parse({
        session: {
          id: session.id,
          classId: session.classId,
          className: session.className,
          teacherId: session.teacherId,
          date: session.date,
          status: session.status,
          markedCount: records.length,
          totalStudents: totals.total,
          startedAt: session.startedAt.toISOString(),
          closedAt: session.closedAt ? session.closedAt.toISOString() : null,
        },
        records: records.map((r) => ({
          id: r.id,
          sessionId: r.sessionId,
          studentId: r.studentId,
          studentName: r.studentName,
          rollNumber: r.rollNumber,
          confidence: r.confidence,
          markedAt: r.markedAt.toISOString(),
        })),
      }),
    );
  },
);

router.patch(
  "/sessions/:id/close",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = CloseSessionParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    const [session] = await db
      .select()
      .from(attendanceSessionsTable)
      .where(eq(attendanceSessionsTable.id, params.data.id))
      .limit(1);
    if (!session) {
      res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      return;
    }
    const access = await assertClassAccess(session.classId, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const [updated] = await db
      .update(attendanceSessionsTable)
      .set({ status: "closed", closedAt: new Date() })
      .where(eq(attendanceSessionsTable.id, session.id))
      .returning();

    const [cls] = await db
      .select({ name: classesTable.name })
      .from(classesTable)
      .where(eq(classesTable.id, session.classId));
    const totals = await totalsForClass(session.classId);
    const marked = await markedCount(session.id);

    res.json(
      CloseSessionResponse.parse({
        id: updated!.id,
        classId: updated!.classId,
        className: cls?.name ?? "",
        teacherId: updated!.teacherId,
        date: updated!.date,
        status: updated!.status,
        markedCount: marked,
        totalStudents: totals.total,
        startedAt: updated!.startedAt.toISOString(),
        closedAt: updated!.closedAt ? updated!.closedAt.toISOString() : null,
      }),
    );
  },
);

router.post(
  "/sessions/:id/mark",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = MarkAttendanceParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const body = MarkAttendanceBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: body.error.message });
      return;
    }

    const [session] = await db
      .select()
      .from(attendanceSessionsTable)
      .where(eq(attendanceSessionsTable.id, params.data.id))
      .limit(1);
    if (!session) {
      res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      return;
    }
    if (session.status !== "active") {
      res.status(409).json({
        error: "SESSION_CLOSED",
        message: "Cannot mark attendance on a closed session",
      });
      return;
    }
    const access = await assertClassAccess(session.classId, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    // Ensure the student belongs to this session's class
    const [student] = await db
      .select()
      .from(studentsTable)
      .where(eq(studentsTable.id, body.data.studentId))
      .limit(1);
    if (!student || student.classId !== session.classId) {
      res
        .status(400)
        .json({ error: "BAD_STUDENT", message: "Student not in this class" });
      return;
    }

    // Idempotent: check existing
    const [existing] = await db
      .select({
        id: attendanceRecordsTable.id,
        sessionId: attendanceRecordsTable.sessionId,
        studentId: attendanceRecordsTable.studentId,
        studentName: studentsTable.name,
        rollNumber: studentsTable.rollNumber,
        confidence: attendanceRecordsTable.confidence,
        markedAt: attendanceRecordsTable.markedAt,
      })
      .from(attendanceRecordsTable)
      .innerJoin(studentsTable, eq(studentsTable.id, attendanceRecordsTable.studentId))
      .where(
        and(
          eq(attendanceRecordsTable.sessionId, session.id),
          eq(attendanceRecordsTable.studentId, body.data.studentId),
        ),
      )
      .limit(1);

    if (existing) {
      res.json(
        MarkAttendanceResponse.parse({
          alreadyMarked: true,
          record: {
            id: existing.id,
            sessionId: existing.sessionId,
            studentId: existing.studentId,
            studentName: existing.studentName,
            rollNumber: existing.rollNumber,
            confidence: existing.confidence,
            markedAt: existing.markedAt.toISOString(),
          },
        }),
      );
      return;
    }

    const [inserted] = await db
      .insert(attendanceRecordsTable)
      .values({
        sessionId: session.id,
        studentId: body.data.studentId,
        confidence: body.data.confidence,
      })
      .returning();

    res.json(
      MarkAttendanceResponse.parse({
        alreadyMarked: false,
        record: {
          id: inserted!.id,
          sessionId: inserted!.sessionId,
          studentId: inserted!.studentId,
          studentName: student.name,
          rollNumber: student.rollNumber,
          confidence: inserted!.confidence,
          markedAt: inserted!.markedAt.toISOString(),
        },
      }),
    );
  },
);

export default router;
