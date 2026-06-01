import mongoose, { Schema, Document } from "mongoose";

interface IStudent extends Document {
  name: string;
  rollNumber: string;
  classId: mongoose.Types.ObjectId;
  faceEmbedding?: number[];
  createdAt: Date;
}

const studentSchema = new Schema<IStudent>(
  {
    name: { type: String, required: true },
    rollNumber: { type: String, required: true },
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    faceEmbedding: { type: [Number] },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "students" },
);

// Unique index on classId and rollNumber
studentSchema.index({ classId: 1, rollNumber: 1 }, { unique: true });

export const Student = mongoose.model<IStudent>("Student", studentSchema);

export type { IStudent as Student };
export type InsertStudent = Omit<IStudent, "_id" | "createdAt">;
