import { Router, type IRouter } from "express";
import mongoose from "mongoose";
import { Class, Student, AttendanceRecord, AttendanceSession } from "@workspace/db";
import {
  ListClassStudentsParams,
  ListClassStudentsResponse,
  CreateStudentParams,
  CreateStudentBody,
  DeleteStudentParams,
  RegisterStudentEmbeddingParams,
  RegisterStudentEmbeddingBody,
  RegisterStudentEmbeddingResponse,
  GetClassEmbeddingsParams,
  GetClassEmbeddingsResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

async function assertClassAccess(
  classId: string,
  user: { _id: any; role: string },
): Promise<{ ok: boolean; status?: number; message?: string }> {
  const cls = await Class.findById(classId);
  if (!cls) return { ok: false, status: 404, message: "Class not found" };
  if (user.role === "teacher") {
    const isAssigned = (cls.teacherIds as any[]).some(
      (id) => id.toString() === user._id.toString(),
    );
    if (!isAssigned) {
      return { ok: false, status: 403, message: "Not your class" };
    }
  }
  return { ok: true };
}

async function getStudentAttendanceCount(studentId: string, classId?: string): Promise<number> {
  if (!classId) return await AttendanceRecord.countDocuments({ studentId });

  const rows = await AttendanceRecord.aggregate([
    { $match: { studentId: new mongoose.Types.ObjectId(studentId) } },
    {
      $lookup: {
        from: "attendance_sessions",
        localField: "sessionId",
        foreignField: "_id",
        as: "session",
      },
    },
    { $unwind: "$session" },
    { $match: { "session.classId": new mongoose.Types.ObjectId(classId) } },
    { $count: "count" },
  ]);

  if (!rows || rows.length === 0) return 0;
  return rows[0].count as number;
}

async function getClassLectureCount(classId: string): Promise<number> {
  return AttendanceSession.countDocuments({ classId: new mongoose.Types.ObjectId(classId) });
}

router.get(
  "/classes/:id/students",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = ListClassStudentsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const [rows, totalLectures] = await Promise.all([
      Student.find({ classId: params.data.id }).sort({
        rollNumber: 1,
      }),
      getClassLectureCount(params.data.id),
    ]);
    const attendanceRows = await AttendanceRecord.aggregate([
      {
        $lookup: {
          from: "attendance_sessions",
          localField: "sessionId",
          foreignField: "_id",
          as: "session",
        },
      },
      { $unwind: "$session" },
      {
        $match: {
          "session.classId": new mongoose.Types.ObjectId(params.data.id),
        },
      },
      {
        $group: {
          _id: "$studentId",
          attendedLectures: { $sum: 1 },
        },
      },
    ]);
    const attendanceMap = new Map<string, number>(
      attendanceRows.map((row: any) => [row._id.toString(), row.attendedLectures as number]),
    );

    res.json(
      ListClassStudentsResponse.parse(
        rows.map((s) => ({
          id: s._id.toString(),
          name: s.name,
          rollNumber: s.rollNumber,
          classId: s.classId.toString(),
          hasEmbedding: !!s.faceEmbedding && s.faceEmbedding.length > 0,
          attendedLectures: attendanceMap.get(s._id.toString()) ?? 0,
          totalLectures,
          createdAt: s.createdAt.toISOString(),
        })),
      ),
    );
  },
);

router.post(
  "/classes/:id/students",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = CreateStudentParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const body = CreateStudentBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: body.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    try {
      const created = new Student({
        name: body.data.name,
        rollNumber: body.data.rollNumber,
        classId: params.data.id,
      });
      await created.save();
      res.status(201).json({
        id: created._id.toString(),
        name: created.name,
        rollNumber: created.rollNumber,
        classId: created.classId.toString(),
        hasEmbedding: false,
        attendedLectures: 0,
        totalLectures: await getClassLectureCount(params.data.id),
        createdAt: created.createdAt.toISOString(),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("duplicate") || msg.includes("E11000")) {
        res
          .status(409)
          .json({ error: "DUPLICATE_ROLL", message: "Roll number already exists in this class" });
        return;
      }
      throw e;
    }
  },
);

router.delete(
  "/students/:id",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = DeleteStudentParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    const student = await Student.findById(params.data.id);
    if (!student) {
      res.status(404).json({ error: "NOT_FOUND", message: "Student not found" });
      return;
    }
    const access = await assertClassAccess(student.classId.toString(), req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    await Student.deleteOne({ _id: params.data.id });
    res.sendStatus(204);
  },
);

router.put(
  "/students/:id/embedding",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = RegisterStudentEmbeddingParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const body = RegisterStudentEmbeddingBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: body.error.message });
      return;
    }

    const student = await Student.findById(params.data.id);
    if (!student) {
      res.status(404).json({ error: "NOT_FOUND", message: "Student not found" });
      return;
    }
    const access = await assertClassAccess(student.classId.toString(), req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    if (body.data.embedding.length < 64) {
      res
        .status(400)
        .json({ error: "BAD_EMBEDDING", message: "Embedding too short" });
      return;
    }

    student.faceEmbedding = body.data.embedding;
    await student.save();

    res.json(
        RegisterStudentEmbeddingResponse.parse({
        id: student._id.toString(),
        name: student.name,
        rollNumber: student.rollNumber,
        classId: student.classId.toString(),
        hasEmbedding: true,
        attendedLectures: await getStudentAttendanceCount(
          student._id.toString(),
          student.classId.toString(),
        ),
          totalLectures: await getClassLectureCount(student.classId.toString()),
        createdAt: student.createdAt.toISOString(),
      }),
    );
  },
);

router.get(
  "/classes/:id/embeddings",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = GetClassEmbeddingsParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const rows = await Student.find({
      classId: params.data.id,
      faceEmbedding: { $ne: null, $exists: true },
    });

    res.json(
      GetClassEmbeddingsResponse.parse(
        rows.map((s) => ({
          studentId: s._id.toString(),
          name: s.name,
          rollNumber: s.rollNumber,
          embedding: s.faceEmbedding ?? [],
        })),
      ),
    );
  },
);

export default router;
