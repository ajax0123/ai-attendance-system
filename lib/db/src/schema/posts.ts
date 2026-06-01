import mongoose, { Schema, Document } from "mongoose";

interface IPost extends Document {
  classId: mongoose.Types.ObjectId;
  authorId: mongoose.Types.ObjectId;
  content: string;
  createdAt: Date;
}

const postSchema = new Schema<IPost>(
  {
    classId: { type: Schema.Types.ObjectId, ref: "Class", required: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, required: true },
    createdAt: { type: Date, default: Date.now },
  },
  { collection: "posts" },
);

export const Post = mongoose.model<IPost>("Post", postSchema);

export type { IPost as Post };
export type InsertPost = Omit<IPost, "_id" | "createdAt">;
