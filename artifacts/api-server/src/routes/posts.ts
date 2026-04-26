import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, postsTable, usersTable, classesTable } from "@workspace/db";
import {
  ListPostsParams,
  ListPostsResponse,
  CreatePostParams,
  CreatePostBody,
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
  "/classes/:id/posts",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = ListPostsParams.safeParse(req.params);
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
      .select({
        id: postsTable.id,
        classId: postsTable.classId,
        authorId: postsTable.authorId,
        authorName: usersTable.name,
        content: postsTable.content,
        createdAt: postsTable.createdAt,
      })
      .from(postsTable)
      .innerJoin(usersTable, eq(usersTable.id, postsTable.authorId))
      .where(eq(postsTable.classId, params.data.id))
      .orderBy(desc(postsTable.createdAt));

    res.json(
      ListPostsResponse.parse(
        rows.map((p) => ({
          id: p.id,
          classId: p.classId,
          authorId: p.authorId,
          authorName: p.authorName,
          content: p.content,
          createdAt: p.createdAt.toISOString(),
        })),
      ),
    );
  },
);

router.post(
  "/classes/:id/posts",
  requireAuth(["admin", "teacher"]),
  async (req, res): Promise<void> => {
    const params = CreatePostParams.safeParse(req.params);
    if (!params.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: params.error.message });
      return;
    }
    const body = CreatePostBody.safeParse(req.body);
    if (!body.success) {
      res.status(400).json({ error: "VALIDATION_ERROR", message: body.error.message });
      return;
    }
    const access = await assertClassAccess(params.data.id, req.user!);
    if (!access.ok) {
      res.status(access.status!).json({ error: "FORBIDDEN", message: access.message! });
      return;
    }

    const [created] = await db
      .insert(postsTable)
      .values({
        classId: params.data.id,
        authorId: req.user!.id,
        content: body.data.content,
      })
      .returning();

    res.status(201).json({
      id: created!.id,
      classId: created!.classId,
      authorId: created!.authorId,
      authorName: req.user!.name,
      content: created!.content,
      createdAt: created!.createdAt.toISOString(),
    });
  },
);

export default router;
