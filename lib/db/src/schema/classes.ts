import mongoose, { Schema, Document } from "mongoose";

interface IClass extends Document {
  name: string;
  subject: string;
  teacherIds: mongoose.Types.ObjectId[];
  createdAt: Date;
}

const classSchema = new Schema<IClass>(
  {
    name: { type: String, required: true },
    subject: { type: String, required: true },
    teacherIds: [{ type: Schema.Types.ObjectId, ref: "User" }],
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "classes" },
);

export const Class = mongoose.model<IClass>("Class", classSchema);

export type { IClass as Class };
export type InsertClass = Omit<IClass, "_id" | "createdAt">;
