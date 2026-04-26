import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { eq, count, sql } from "drizzle-orm";
import { db, usersTable, classesTable } from "@workspace/db";
import {
  ListTeachersResponse,
  CreateTeacherBody,
  DeleteTeacherParams,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

router.get(
  "/teachers",
  requireAuth(["admin"]),
  async (_req, res): Promise<void> => {
    const rows = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        createdAt: usersTable.createdAt,
        classCount: count(classesTable.id),
      })
      .from(usersTable)
      .leftJoin(classesTable, eq(classesTable.teacherId, usersTable.id))
      .where(eq(usersTable.role, "teacher"))
      .groupBy(usersTable.id)
      .orderBy(usersTable.name);

    res.json(
      ListTeachersResponse.parse(
        rows.map((r) => ({
          id: r.id,
          name: r.name,
          email: r.email,
          classCount: r.classCount,
          createdAt: r.createdAt.toISOString(),
        })),
      ),
    );
  },
);

router.post(
  "/teachers",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    const parsed = CreateTeacherBody.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: "VALIDATION_ERROR",
        message: parsed.error.message,
      });
      return;
    }

    const email = parsed.data.email.toLowerCase().trim();
    const existing = await db
      .select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.email, email))
      .limit(1);
    if (existing[0]) {
      res
        .status(409)
        .json({ error: "EMAIL_EXISTS", message: "Email already in use" });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const [created] = await db
      .insert(usersTable)
      .values({
        name: parsed.data.name,
        email,
        passwordHash,
        role: "teacher",
      })
      .returning();

    res.status(201).json({
      id: created!.id,
      name: created!.name,
      email: created!.email,
      classCount: 0,
      createdAt: created!.createdAt.toISOString(),
    });
  },
);

router.delete(
  "/teachers/:id",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    const params = DeleteTeacherParams.safeParse(req.params);
    if (!params.success) {
      res
        .status(400)
        .json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }

    // Block delete if teacher still owns classes
    const [stillOwns] = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(classesTable)
      .where(eq(classesTable.teacherId, params.data.id));
    if ((stillOwns?.c ?? 0) > 0) {
      res.status(409).json({
        error: "TEACHER_HAS_CLASSES",
        message: "Reassign or delete this teacher's classes first",
      });
      return;
    }

    await db.delete(usersTable).where(eq(usersTable.id, params.data.id));
    res.sendStatus(204);
  },
);

export default router;
