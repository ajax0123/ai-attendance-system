import mongoose, { Schema, Document } from "mongoose";

interface IUser extends Document {
  name: string;
  email: string;
  passwordHash: string;
  role: "admin" | "teacher";
  createdAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["admin", "teacher"], required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "users" },
);

export const User = mongoose.model<IUser>("User", userSchema);

export type { IUser as User };
export type InsertUser = Omit<IUser, "_id" | "createdAt">;
