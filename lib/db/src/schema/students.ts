import {
  pgTable,
  serial,
  text,
  integer,
  timestamp,
  real,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { classesTable } from "./classes";

export const studentsTable = pgTable(
  "students",
  {
    id: serial("id").primaryKey(),
    name: text("name").notNull(),
    rollNumber: text("roll_number").notNull(),
    classId: integer("class_id")
      .notNull()
      .references(() => classesTable.id, { onDelete: "cascade" }),
    // 128-d float embedding for face recognition (browser-side face-api.js)
    // Stored as a real[] (PostgreSQL float4 array). Null until registered.
    faceEmbedding: real("face_embedding").array(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => ({
    rollUnique: uniqueIndex("students_class_roll_unique").on(
      t.classId,
      t.rollNumber,
    ),
  }),
);

export type Student = typeof studentsTable.$inferSelect;
export type InsertStudent = typeof studentsTable.$inferInsert;
