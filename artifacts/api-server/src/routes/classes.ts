import { Router, type IRouter } from "express";
import { eq, and, count, sql, inArray, isNotNull } from "drizzle-orm";
import {
  db,
  classesTable,
  usersTable,
  studentsTable,
  attendanceSessionsTable,
} from "@workspace/db";
import {
  ListClassesResponse,
  CreateClassBody,
  GetClassParams,
  GetClassResponse,
  DeleteClassParams,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get(
  "/classes",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const user = req.user!;
    const baseQuery = db
      .select({
        id: classesTable.id,
        name: classesTable.name,
        subject: classesTable.subject,
        teacherId: classesTable.teacherId,
        teacherName: usersTable.name,
        createdAt: classesTable.createdAt,
        studentCount: count(studentsTable.id),
      })
      .from(classesTable)
      .innerJoin(usersTable, eq(usersTable.id, classesTable.teacherId))
      .leftJoin(studentsTable, eq(studentsTable.classId, classesTable.id))
      .groupBy(classesTable.id, usersTable.id)
      .orderBy(classesTable.name);

    const rows =
      user.role === "admin"
        ? await baseQuery
        : await db
            .select({
              id: classesTable.id,
              name: classesTable.name,
              subject: classesTable.subject,
              teacherId: classesTable.teacherId,
              teacherName: usersTable.name,
              createdAt: classesTable.createdAt,
              studentCount: count(studentsTable.id),
            })
            .from(classesTable)
            .innerJoin(usersTable, eq(usersTable.id, classesTable.teacherId))
            .leftJoin(studentsTable, eq(studentsTable.classId, classesTable.id))
            .where(eq(classesTable.teacherId, user.id))
            .groupBy(classesTable.id, usersTable.id)
            .orderBy(classesTable.name);

    res.json(
      ListClassesResponse.parse(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          subject: r.subject,
          teacherId: r.teacherId,
          teacherName: r.teacherName,
          studentCount: r.studentCount,
          createdAt: r.createdAt.toISOString(),
        })),
      ),
    );
  },
);

router.post(
  "/classes",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    const parsed = CreateClassBody.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: "VALIDATION_ERROR", message: parsed.error.message });
      return;
    }

    const [teacher] = await db
      .select()
      .from(usersTable)
      .where(
        and(
          eq(usersTable.id, parsed.data.teacherId),
          eq(usersTable.role, "teacher"),
        ),
      )
      .limit(1);
    if (!teacher) {
      res
        .status(400)
        .json({ error: "INVALID_TEACHER", message: "Teacher not found" });
      return;
    }

    const [created] = await db
      .insert(classesTable)
      .values({
        name: parsed.data.name,
        subject: parsed.data.subject,
        teacherId: parsed.data.teacherId,
      })
      .returning();

    res.status(201).json({
      id: created!.id,
      name: created!.name,
      subject: created!.subject,
      teacherId: created!.teacherId,
      teacherName: teacher.name,
      studentCount: 0,
      createdAt: created!.createdAt.toISOString(),
    });
  },
);

router.get(
  "/classes/:id",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = GetClassParams.safeParse(req.params);
    if (!params.success) {
      res
        .status(400)
        .json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    const user = req.user!;
    const [cls] = await db
      .select({
        id: classesTable.id,
        name: classesTable.name,
        subject: classesTable.subject,
        teacherId: classesTable.teacherId,
        teacherName: usersTable.name,
        createdAt: classesTable.createdAt,
      })
      .from(classesTable)
      .innerJoin(usersTable, eq(usersTable.id, classesTable.teacherId))
      .where(eq(classesTable.id, params.data.id))
      .limit(1);

    if (!cls) {
      res.status(404).json({ error: "NOT_FOUND", message: "Class not found" });
      return;
    }
    if (user.role === "teacher" && cls.teacherId !== user.id) {
      res
        .status(403)
        .json({ error: "FORBIDDEN", message: "Not your class" });
      return;
    }

    const [counts] = await db
      .select({
        total: sql<number>`count(*)::int`,
        registered: sql<number>`count(${studentsTable.faceEmbedding})::int`,
      })
      .from(studentsTable)
      .where(eq(studentsTable.classId, cls.id));

    const [active] = await db
      .select({ id: attendanceSessionsTable.id })
      .from(attendanceSessionsTable)
      .where(
        and(
          eq(attendanceSessionsTable.classId, cls.id),
          eq(attendanceSessionsTable.status, "active"),
        ),
      )
      .limit(1);

    res.json(
      GetClassResponse.parse({
        id: cls.id,
        name: cls.name,
        subject: cls.subject,
        teacherId: cls.teacherId,
        teacherName: cls.teacherName,
        studentCount: counts?.total ?? 0,
        registeredCount: counts?.registered ?? 0,
        activeSessionId: active?.id ?? null,
        createdAt: cls.createdAt.toISOString(),
      }),
    );
  },
);

router.delete(
  "/classes/:id",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    const params = DeleteClassParams.safeParse(req.params);
    if (!params.success) {
      res
        .status(400)
        .json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    await db.delete(classesTable).where(eq(classesTable.id, params.data.id));
    res.sendStatus(204);
  },
);

// Used by users.ts not exported — keep import warnings quiet:
void inArray;
void isNotNull;

export default router;
