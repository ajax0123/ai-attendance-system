import mongoose, { Schema, Document } from "mongoose";

interface IAttendanceSession extends Document {
  classId: mongoose.Types.ObjectId;
  teacherId: mongoose.Types.ObjectId;
  date: Date;
  status: "active" | "closed";
  startedAt: Date;
  closedAt?: Date;
}

interface IAttendanceRecord extends Document {
  sessionId: mongoose.Types.ObjectId;
  studentId: mongoose.Types.ObjectId;
  confidence: number;
  markedAt: Date;
}

const attendanceSessionSchema = new Schema<IAttendanceSession>(
  {
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    teacherId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    date: { type: Date, required: true },
    status: {
      type: String,
      enum: ["active", "closed"],
      default: "active",
    },
    startedAt: { type: Date, default: Date.now },
    closedAt: Date,
  },
  { collection: "attendance_sessions" },
);

const attendanceRecordSchema = new Schema<IAttendanceRecord>(
  {
    sessionId: {
      type: Schema.Types.ObjectId,
      ref: "AttendanceSession",
      required: true,
    },
    studentId: { type: Schema.Types.ObjectId, ref: "Student", required: true },
    confidence: { type: Number, required: true },
    markedAt: { type: Date, default: Date.now },
  },
  { collection: "attendance_records" },
);

// Unique index on sessionId and studentId
attendanceRecordSchema.index(
  { sessionId: 1, studentId: 1 },
  { unique: true },
);

export const AttendanceSession = mongoose.model<IAttendanceSession>(
  "AttendanceSession",
  attendanceSessionSchema,
);

export const AttendanceRecord = mongoose.model<IAttendanceRecord>(
  "AttendanceRecord",
  attendanceRecordSchema,
);

export type { IAttendanceSession as AttendanceSession };
export type { IAttendanceRecord as AttendanceRecord };
