import { Router, type IRouter } from "express";
import { eq, and, isNotNull } from "drizzle-orm";
import { db, classesTable, studentsTable } from "@workspace/db";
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
  classId: number,
  user: { id: number; role: string },
): Promise<{ ok: boolean; status?: number; message?: string }> {
  const [cls] = await db
    .select({ id: classesTable.id, teacherId: classesTable.teacherId })
    .from(classesTable)
    .where(eq(classesTable.id, classId))
    .limit(1);
  if (!cls) return { ok: false, status: 404, message: "Class not found" };
  if (user.role === "teacher" && cls.teacherId !== user.id) {
    return { ok: false, status: 403, message: "Not your class" };
  }
  return { ok: true };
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

    const rows = await db
      .select()
      .from(studentsTable)
      .where(eq(studentsTable.classId, params.data.id))
      .orderBy(studentsTable.rollNumber);

    res.json(
      ListClassStudentsResponse.parse(
        rows.map((s) => ({
          id: s.id,
          name: s.name,
          rollNumber: s.rollNumber,
          classId: s.classId,
          hasEmbedding: !!s.faceEmbedding && s.faceEmbedding.length > 0,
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
      const [created] = await db
        .insert(studentsTable)
        .values({
          name: body.data.name,
          rollNumber: body.data.rollNumber,
          classId: params.data.id,
        })
        .returning();
      res.status(201).json({
        id: created!.id,
        name: created!.name,
        rollNumber: created!.rollNumber,
        classId: created!.classId,
        hasEmbedding: false,
        createdAt: created!.createdAt.toISOString(),
      });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg.includes("students_class_roll_unique")) {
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

    const [student] = await db
      .select({ classId: studentsTable.classId })
      .from(studentsTable)
      .where(eq(studentsTable.id, params.data.id))
      .limit(1);
    if (!student) {
      res.status(404).json({ error: "NOT_FOUND", message: "Student not found" });
      return;
    }
    const access = await assertClassAccess(student.classId, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    await db.delete(studentsTable).where(eq(studentsTable.id, params.data.id));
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

    const [student] = await db
      .select()
      .from(studentsTable)
      .where(eq(studentsTable.id, params.data.id))
      .limit(1);
    if (!student) {
      res.status(404).json({ error: "NOT_FOUND", message: "Student not found" });
      return;
    }
    const access = await assertClassAccess(student.classId, req.user!);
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

    const [updated] = await db
      .update(studentsTable)
      .set({ faceEmbedding: body.data.embedding })
      .where(eq(studentsTable.id, params.data.id))
      .returning();

    res.json(
      RegisterStudentEmbeddingResponse.parse({
        id: updated!.id,
        name: updated!.name,
        rollNumber: updated!.rollNumber,
        classId: updated!.classId,
        hasEmbedding: true,
        createdAt: updated!.createdAt.toISOString(),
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

    const rows = await db
      .select()
      .from(studentsTable)
      .where(
        and(
          eq(studentsTable.classId, params.data.id),
          isNotNull(studentsTable.faceEmbedding),
        ),
      );

    res.json(
      GetClassEmbeddingsResponse.parse(
        rows.map((s) => ({
          studentId: s.id,
          name: s.name,
          rollNumber: s.rollNumber,
          embedding: s.faceEmbedding ?? [],
        })),
      ),
    );
  },
);

export default router;
