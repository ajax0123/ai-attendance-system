import { Router, type IRouter } from "express";
import { Class, User, Student, AttendanceSession } from "@workspace/db";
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

    const query = user.role === "admin" ? {} : { teacherIds: user._id };

    const classes = await Class.find(query)
      .populate("teacherIds", "name")
      .lean()
      .exec();

    // Count students for each class
    const rows = await Promise.all(
      classes.map(async (cls) => {
        const studentCount = await Student.countDocuments({ classId: cls._id });
        const validTeachers = (cls.teacherIds as any[]).filter((t) => t && t._id);
        return {
          id: cls._id.toString(),
          name: cls.name,
          subject: cls.subject,
          teacherIds: validTeachers.map((t) => t._id.toString()),
          teachers: validTeachers.map((t) => ({
            id: t._id.toString(),
            name: t.name,
          })),
          studentCount,
          createdAt: cls.createdAt.toISOString(),
        };
      }),
    );

    rows.sort((a, b) => a.name.localeCompare(b.name));

    res.json(rows);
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

    // Validate teachers exist
    const teacherIds = Array.isArray(parsed.data.teacherId) 
      ? parsed.data.teacherId 
      : parsed.data.teacherId 
        ? [parsed.data.teacherId] 
        : [];
    
    const teachers = await User.find({
      _id: { $in: teacherIds },
      role: "teacher",
    });

    if (teachers.length !== teacherIds.length) {
      res
        .status(400)
        .json({ error: "INVALID_TEACHER", message: "One or more teachers not found" });
      return;
    }

    const created = await Class.create({
      name: parsed.data.name,
      subject: parsed.data.subject,
      teacherIds: teacherIds,
    });

    await created.populate("teacherIds", "name");

    res.status(201).json({
      id: created._id.toString(),
      name: created.name,
      subject: created.subject,
      teacherIds: (created.teacherIds as any[]).map((t) => t._id.toString()),
      teachers: (created.teacherIds as any[]).map((t) => ({
        id: t._id.toString(),
        name: t.name,
      })),
      studentCount: 0,
      createdAt: created.createdAt.toISOString(),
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
    const cls = await Class.findById(params.data.id)
      .populate("teacherIds", "name")
      .lean()
      .exec();

    if (!cls) {
      res.status(404).json({ error: "NOT_FOUND", message: "Class not found" });
      return;
    }

    // Check if user is admin or one of the assigned teachers
    if (user.role === "teacher") {
      const validTeachers = (cls.teacherIds as any[]).filter((t) => t && t._id);
      const isAssigned = validTeachers.some(
        (t) => t._id.toString() === user._id?.toString()
      );
      if (!isAssigned) {
        res
          .status(403)
          .json({ error: "FORBIDDEN", message: "Not your class" });
        return;
      }
    }

    const [total, registered] = await Promise.all([
      Student.countDocuments({ classId: cls._id }),
      Student.countDocuments({ classId: cls._id, faceEmbedding: { $exists: true, $ne: [] } }),
    ]);

    const active = await AttendanceSession.findOne({
      classId: cls._id,
      status: "active",
    }).lean();

    const validTeachers = (cls.teacherIds as any[]).filter((t) => t && t._id);

    res.json(
      GetClassResponse.parse({
        id: cls._id.toString(),
        name: cls.name,
        subject: cls.subject,
        teacherIds: validTeachers.map((t) => t._id.toString()),
        teachers: validTeachers.map((t) => ({
          id: t._id.toString(),
          name: t.name,
        })),
        studentCount: total,
        registeredCount: registered,
        activeSessionId: active?._id.toString() ?? null,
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

    await Class.deleteOne({ _id: params.data.id });
    res.sendStatus(204);
  },
);

// Assign teacher to class
router.post(
  "/classes/:classId/assign-teacher/:teacherId",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    try {
      const { classId, teacherId } = req.params;

      // Validate class exists
      const cls = await Class.findById(classId);
      if (!cls) {
        res.status(404).json({ error: "NOT_FOUND", message: "Class not found" });
        return;
      }

      // Validate teacher exists and is a teacher
      const teacher = await User.findOne({
        _id: teacherId,
        role: "teacher",
      });
      if (!teacher) {
        res
          .status(400)
          .json({ error: "INVALID_TEACHER", message: "Teacher not found" });
        return;
      }

      // Add teacher if not already assigned
      const teacherObjId = teacher._id;
      if (!cls.teacherIds.includes(teacherObjId)) {
        cls.teacherIds.push(teacherObjId);
        await cls.save();
      }

      await cls.populate("teacherIds", "name");

      res.json({
        id: cls._id.toString(),
        name: cls.name,
        subject: cls.subject,
        teacherIds: (cls.teacherIds as any[]).map((t) => t._id.toString()),
        teachers: (cls.teacherIds as any[]).map((t) => ({
          id: t._id.toString(),
          name: t.name,
        })),
      });
    } catch (error) {
      res.status(500).json({ error: "SERVER_ERROR", message: String(error) });
    }
  },
);

// Unassign teacher from class
router.delete(
  "/classes/:classId/assign-teacher/:teacherId",
  requireAuth(["admin"]),
  async (req, res): Promise<void> => {
    try {
      const { classId, teacherId } = req.params;

      // Validate class exists
      const cls = await Class.findById(classId);
      if (!cls) {
        res.status(404).json({ error: "NOT_FOUND", message: "Class not found" });
        return;
      }

      // Remove teacher
      cls.teacherIds = cls.teacherIds.filter(
        (id) => id.toString() !== teacherId
      );
      await cls.save();

      await cls.populate("teacherIds", "name");

      res.json({
        id: cls._id.toString(),
        name: cls.name,
        subject: cls.subject,
        teacherIds: (cls.teacherIds as any[]).map((t) => t._id.toString()),
        teachers: (cls.teacherIds as any[]).map((t) => ({
          id: t._id.toString(),
          name: t.name,
        })),
      });
    } catch (error) {
      res.status(500).json({ error: "SERVER_ERROR", message: String(error) });
    }
  },
);

export default router;
