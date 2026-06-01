import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { User, Class } from "@workspace/db";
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
    const teachers = await User.find({ role: "teacher" })
      .lean()
      .exec();

    const rows = await Promise.all(
      teachers.map(async (teacher) => {
        const classCount = await Class.countDocuments({ teacherIds: teacher._id });
        return {
          id: teacher._id.toString(),
          name: teacher.name,
          email: teacher.email,
          classCount,
          createdAt: (teacher.createdAt ? new Date(teacher.createdAt) : new Date()).toISOString(),
        };
      }),
    );

    rows.sort((a, b) => a.name.localeCompare(b.name));

    res.json(ListTeachersResponse.parse(rows));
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
    const existing = await User.findOne({ email }).lean();
    if (existing) {
      res
        .status(409)
        .json({ error: "EMAIL_EXISTS", message: "Email already in use" });
      return;
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const created = await User.create({
      name: parsed.data.name,
      email,
      passwordHash,
      role: "teacher",
    });

    res.status(201).json({
      id: created._id.toString(),
      name: created.name,
      email: created.email,
      classCount: 0,
      createdAt: created.createdAt.toISOString(),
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
    const classCount = await Class.countDocuments({ teacherId: params.data.id });
    if (classCount > 0) {
      res.status(409).json({
        error: "TEACHER_HAS_CLASSES",
        message: "Reassign or delete this teacher's classes first",
      });
      return;
    }

    await User.deleteOne({ _id: params.data.id });
    res.sendStatus(204);
  },
);

export default router;
