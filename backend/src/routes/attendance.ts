import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import {
  Class,
  Student,
  AttendanceSession,
  AttendanceRecord,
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

function getTodayDateRange(): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

async function assertClassAccess(
  classId: string,
  user: { _id?: string; id?: number; role: string },
): Promise<{ ok: boolean; status?: number; message?: string; userId?: any }> {
  const cls = await Class.findById(classId).lean();
  if (!cls) return { ok: false, status: 404, message: "Class not found" };
  
  if (user.role === "teacher") {
    const isAssigned = (cls.teacherIds as any[]).some(
      (id) => id.toString() === user._id?.toString()
    );
    if (!isAssigned) {
      return { ok: false, status: 403, message: "Not your class" };
    }
  }
  
  return { ok: true, userId: user._id };
}

async function totalsForClass(classId: any): Promise<{ total: number }> {
  const total = await Student.countDocuments({ classId });
  return { total };
}

async function markedCount(sessionId: any): Promise<number> {
  return await AttendanceRecord.countDocuments({ sessionId });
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
    const classObjectId = new mongoose.Types.ObjectId(params.data.id);
    const sessions = await AttendanceSession.aggregate([
      { $match: { classId: classObjectId } },
      {
        $lookup: {
          from: "classes",
          localField: "classId",
          foreignField: "_id",
          as: "class",
        },
      },
      { $unwind: "$class" },
      {
        $lookup: {
          from: "attendance_records",
          localField: "_id",
          foreignField: "sessionId",
          as: "records",
        },
      },
      {
        $project: {
          _id: 1,
          classId: 1,
          className: "$class.name",
          teacherId: 1,
          date: 1,
          status: 1,
          startedAt: 1,
          closedAt: 1,
          marked: { $size: "$records" },
        },
      },
      { $sort: { startedAt: -1 } },
    ]);

    res.json(
      ListClassSessionsResponse.parse(
        sessions.map((s: any) => ({
          id: s._id.toString(),
          classId: s.classId.toString(),
          className: s.className,
          teacherId: s.teacherId.toString(),
          date: s.date instanceof Date ? s.date.toISOString().split("T")[0] : s.date,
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
    const { start, end } = getTodayDateRange();

    const existing = await AttendanceSession.findOne({
      classId: params.data.id,
      date: { $gte: start, $lt: end },
      status: "active",
    }).lean();

    if (existing) {
      res.status(409).json({
        error: "SESSION_ACTIVE",
        message: "An active session already exists for today",
      });
      return;
    }

    const created = await AttendanceSession.create({
      classId: params.data.id,
      teacherId: req.user!._id,
      date: new Date(),
    });

    const cls = await Class.findById(params.data.id).lean();
    const totals = await totalsForClass(params.data.id);

    res.status(201).json({
      id: created._id.toString(),
      classId: created.classId.toString(),
      className: cls?.name ?? "",
      teacherId: created.teacherId.toString(),
      date: today,
      status: created.status,
      markedCount: 0,
      totalStudents: totals.total,
      startedAt: created.startedAt.toISOString(),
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

    const session = await AttendanceSession.findById(params.data.id)
      .populate("classId", "name")
      .lean()
      .exec();

    if (!session) {
      res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      return;
    }
    const access = await assertClassAccess(session.classId._id.toString(), req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const records = await AttendanceRecord.find({ sessionId: session._id })
      .populate("studentId", "name rollNumber")
      .lean()
      .sort({ markedAt: -1 })
      .exec();

    const totals = await totalsForClass(session.classId._id);

    res.json(
      GetSessionResponse.parse({
        session: {
          id: session._id.toString(),
          classId: session.classId._id.toString(),
          className: (session.classId as any).name,
          teacherId: session.teacherId.toString(),
          date: session.date instanceof Date ? session.date.toISOString().split("T")[0] : session.date,
          status: session.status,
          markedCount: records.length,
          totalStudents: totals.total,
          startedAt: session.startedAt.toISOString(),
          closedAt: session.closedAt ? session.closedAt.toISOString() : null,
        },
        records: records.map((r: any) => ({
          id: r._id.toString(),
          sessionId: r.sessionId.toString(),
          studentId: r.studentId._id.toString(),
          studentName: (r.studentId as any).name,
          rollNumber: (r.studentId as any).rollNumber,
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

    const session = await AttendanceSession.findById(params.data.id);
    if (!session) {
      res.status(404).json({ error: "NOT_FOUND", message: "Session not found" });
      return;
    }
    const access = await assertClassAccess(session.classId.toString(), req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    session.status = "closed";
    session.closedAt = new Date();
    const updated = await session.save();

    const cls = await Class.findById(session.classId).lean();
    const totals = await totalsForClass(session.classId);
    const marked = await markedCount(session._id);

    res.json(
      CloseSessionResponse.parse({
        id: updated._id.toString(),
        classId: updated.classId.toString(),
        className: cls?.name ?? "",
        teacherId: updated.teacherId.toString(),
        date: updated.date instanceof Date ? updated.date.toISOString().split("T")[0] : updated.date,
        status: updated.status,
        markedCount: marked,
        totalStudents: totals.total,
        startedAt: updated.startedAt.toISOString(),
        closedAt: updated.closedAt ? updated.closedAt.toISOString() : null,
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

    const session = await AttendanceSession.findById(params.data.id);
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
    const access = await assertClassAccess(session.classId.toString(), req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    // Ensure the student belongs to this session's class
    const student = await Student.findById(body.data.studentId).lean();
    if (!student || student.classId.toString() !== session.classId.toString()) {
      res
        .status(400)
        .json({ error: "BAD_STUDENT", message: "Student not in this class" });
      return;
    }

    // Idempotent: check existing
    const existing = await AttendanceRecord.findOne({
      sessionId: session._id,
      studentId: body.data.studentId,
    })
      .populate("studentId", "name rollNumber")
      .lean()
      .exec();

    if (existing) {
      res.json(
        MarkAttendanceResponse.parse({
          alreadyMarked: true,
          record: {
            id: existing._id.toString(),
            sessionId: existing.sessionId.toString(),
            studentId: existing.studentId._id.toString(),
            studentName: (existing.studentId as any).name,
            rollNumber: (existing.studentId as any).rollNumber,
            confidence: existing.confidence,
            markedAt: existing.markedAt.toISOString(),
          },
        }),
      );
      return;
    }

    const inserted = await AttendanceRecord.create({
      sessionId: session._id,
      studentId: body.data.studentId,
      confidence: body.data.confidence,
    });

    res.json(
      MarkAttendanceResponse.parse({
        alreadyMarked: false,
        record: {
          id: inserted._id.toString(),
          sessionId: inserted.sessionId.toString(),
          studentId: inserted.studentId.toString(),
          studentName: student.name,
          rollNumber: student.rollNumber,
          confidence: inserted.confidence,
          markedAt: inserted.markedAt.toISOString(),
        },
      }),
    );
  },
);

export default router;
