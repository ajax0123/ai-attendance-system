import { Router, type IRouter } from "express";
import {
  User,
  Class,
  Student,
  AttendanceSession,
  AttendanceRecord,
} from "@workspace/db";
import {
  GetAdminStatsResponse,
  GetTeacherStatsResponse,
  GetConfigResponse,
} from "@workspace/api-zod";
import { requireAuth } from "../lib/auth";

const router: IRouter = Router();

function getTodayDateRange(): { start: Date; end: Date } {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  return { start, end };
}

function getWeekAgoDateRange(): { start: Date; end: Date } {
  const end = new Date();
  const start = new Date();
  start.setDate(start.getDate() - 7);
  return { start, end };
}

router.get("/config", async (_req, res): Promise<void> => {
  res.json(
    GetConfigResponse.parse({
      aiAttendanceEnabled:
        (process.env.AI_ATTENDANCE_ENABLED ?? "true").toLowerCase() !== "false",
      confidenceThreshold: Number(process.env.CONFIDENCE_THRESHOLD ?? "0.6"),
      frameIntervalMs: Number(process.env.FRAME_INTERVAL_MS ?? "400"),
    }),
  );
});

router.get(
  "/admin/stats",
  requireAuth(["admin"]),
  async (_req, res): Promise<void> => {
    const [tCount, cCount, sCount] = await Promise.all([
      User.countDocuments({ role: "teacher" }),
      Class.countDocuments(),
      Student.countDocuments(),
    ]);

    const { start, end } = getTodayDateRange();
    const todaySessions = await AttendanceSession.countDocuments({
      date: { $gte: start, $lt: end },
    });

    // Attendance rate today: total marked records / (total students * sessions today)
    const result = await AttendanceSession.aggregate([
      {
        $match: {
          date: { $gte: start, $lt: end },
        },
      },
      {
        $lookup: {
          from: "attendance_records",
          localField: "_id",
          foreignField: "sessionId",
          as: "records",
        },
      },
      {
        $group: {
          _id: null,
          marked: { $sum: { $size: "$records" } },
          sessions: { $sum: 1 },
        },
      },
    ]);

    const marked = result[0]?.marked ?? 0;
    const sessions = result[0]?.sessions ?? 0;
    const denom = sessions * sCount;
    const rate = denom > 0 ? Math.min(1, marked / denom) : 0;

    res.json(
      GetAdminStatsResponse.parse({
        totalTeachers: tCount,
        totalClasses: cCount,
        totalStudents: sCount,
        sessionsToday: todaySessions,
        attendanceRateToday: Number(rate.toFixed(3)),
      }),
    );
  },
);


router.get(
  "/teacher/stats",
  requireAuth(["teacher", "admin"]),
  async (req, res): Promise<void> => {
    const user = req.user!;
    const teacherId = user._id;

    const [classCount, studentCount, activeSessions, todaySessions] =
      await Promise.all([
        Class.countDocuments({ teacherIds: teacherId }),
        Student.countDocuments({
          classId: { $in: await Class.find({ teacherIds: teacherId }).distinct("_id") },
        }),
        AttendanceSession.countDocuments({
          classId: { $in: await Class.find({ teacherIds: teacherId }).distinct("_id") },
          status: "active",
        }),
        AttendanceSession.countDocuments({
          classId: { $in: await Class.find({ teacherIds: teacherId }).distinct("_id") },
          date: {
            $gte: getTodayDateRange().start,
            $lt: getTodayDateRange().end,
          },
        }),
      ]);

    // Week attendance rate
    const { start: weekStart, end: weekEnd } = getWeekAgoDateRange();

    const weekResult = await AttendanceSession.aggregate([
      {
        $match: {
          classId: { $in: await Class.find({ teacherIds: teacherId }).distinct("_id") },
          startedAt: { $gte: weekStart, $lt: weekEnd },
        },
      },
      {
        $lookup: {
          from: "attendance_records",
          localField: "_id",
          foreignField: "sessionId",
          as: "records",
        },
      },
      {
        $group: {
          _id: null,
          marked: { $sum: { $size: "$records" } },
          sessions: { $sum: 1 },
        },
      },
    ]);

    const marked = weekResult[0]?.marked ?? 0;
    const sessions = weekResult[0]?.sessions ?? 0;
    const wDenom = sessions * studentCount;
    const weekRate = wDenom > 0 ? Math.min(1, marked / wDenom) : 0;

    res.json(
      GetTeacherStatsResponse.parse({
        totalClasses: classCount,
        totalStudents: studentCount,
        activeSessions,
        sessionsToday: todaySessions,
        attendanceRateWeek: Number(weekRate.toFixed(3)),
      }),
    );
  },
);

export default router;
