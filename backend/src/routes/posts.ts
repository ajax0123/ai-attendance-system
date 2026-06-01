import { Router, type IRouter } from "express";
import { Post, Class, User } from "@workspace/db";
import {
  ListPostsParams,
  ListPostsResponse,
  CreatePostParams,
  CreatePostBody,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

async function assertClassAccess(
  classId: string,
  user: { _id?: string; id?: number; role: string },
): Promise<{ ok: boolean; status?: number; message?: string }> {
  const cls = await Class.findById(classId).lean();
  if (!cls) return { ok: false, status: 404, message: "Class not found" };
  if (user.role === "teacher") {
    const isTeacher = cls.teacherIds?.some(id => id.toString() === user._id?.toString());
    if (!isTeacher) {
      return { ok: false, status: 403, message: "Not your class" };
    }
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

    const rows = await Post.find({ classId: params.data.id })
      .populate("authorId", "name")
      .lean()
      .sort({ createdAt: -1 })
      .exec();

    res.json(
      ListPostsResponse.parse(
        rows.map((p) => ({
          id: p._id.toString(),
          classId: p.classId.toString(),
          authorId: p.authorId._id.toString(),
          authorName: (p.authorId as any).name,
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

    const created = await Post.create({
      classId: params.data.id,
      authorId: req.user!._id,
      content: body.data.content,
    });

    res.status(201).json({
      id: created._id.toString(),
      classId: created.classId.toString(),
      authorId: created.authorId.toString(),
      authorName: req.user!.name,
      content: created.content,
      createdAt: created.createdAt.toISOString(),
    });
  },
);

export default router;
