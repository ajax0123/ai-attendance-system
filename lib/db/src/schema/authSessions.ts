import mongoose, { Schema, Document } from "mongoose";
import { User } from "./users";

interface IAuthSession extends Document {
  token: string;
  userId: mongoose.Types.ObjectId;
  createdAt: Date;
  expiresAt: Date;
}

const authSessionSchema = new Schema<IAuthSession>(
  {
    token: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    createdAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
  },
  { collection: "auth_sessions" },
);

// Index for automatic deletion of expired sessions
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const AuthSession = mongoose.model<IAuthSession>(
  "AuthSession",
  authSessionSchema,
);

export type { IAuthSession as AuthSession };
