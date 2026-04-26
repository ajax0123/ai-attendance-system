import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import {
  db,
  pool,
  usersTable,
  classesTable,
  studentsTable,
  postsTable,
} from "@workspace/db";

async function ensureUser(opts: {
  name: string;
  email: string;
  password: string;
  role: "admin" | "teacher";
}): Promise<number> {
  const email = opts.email.toLowerCase();
  const [existing] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email))
    .limit(1);
  if (existing) {
    console.log(`  - user exists: ${email}`);
    return existing.id;
  }
  const passwordHash = await bcrypt.hash(opts.password, 12);
  const [created] = await db
    .insert(usersTable)
    .values({ name: opts.name, email, passwordHash, role: opts.role })
    .returning();
  console.log(`  + created user: ${email}`);
  return created!.id;
}

async function ensureClass(opts: {
  name: string;
  subject: string;
  teacherId: number;
}): Promise<number> {
  const [existing] = await db
    .select()
    .from(classesTable)
    .where(eq(classesTable.name, opts.name))
    .limit(1);
  if (existing) {
    console.log(`  - class exists: ${opts.name}`);
    return existing.id;
  }
  const [created] = await db.insert(classesTable).values(opts).returning();
  console.log(`  + created class: ${opts.name}`);
  return created!.id;
}

async function ensureStudent(opts: {
  name: string;
  rollNumber: string;
  classId: number;
}): Promise<void> {
  const [existing] = await db
    .select()
    .from(studentsTable)
    .where(eq(studentsTable.rollNumber, opts.rollNumber))
    .limit(1);
  if (existing && existing.classId === opts.classId) return;
  await db.insert(studentsTable).values(opts).onConflictDoNothing();
}

async function ensurePost(opts: {
  classId: number;
  authorId: number;
  content: string;
}): Promise<void> {
  const [existing] = await db
    .select()
    .from(postsTable)
    .where(eq(postsTable.content, opts.content))
    .limit(1);
  if (existing) return;
  await db.insert(postsTable).values(opts);
}

async function main(): Promise<void> {
  console.log("Seeding database…");

  const adminId = await ensureUser({
    name: "Demo Admin",
    email: "admin@demo.com",
    password: "demo1234",
    role: "admin",
  });

  const teacher1 = await ensureUser({
    name: "Asha Iyer",
    email: "teacher@demo.com",
    password: "demo1234",
    role: "teacher",
  });
  const teacher2 = await ensureUser({
    name: "Rahul Mehta",
    email: "rahul@demo.com",
    password: "demo1234",
    role: "teacher",
  });

  const cs101 = await ensureClass({
    name: "CS 101 — Intro to Computer Science",
    subject: "Computer Science",
    teacherId: teacher1,
  });
  const math201 = await ensureClass({
    name: "MATH 201 — Linear Algebra",
    subject: "Mathematics",
    teacherId: teacher1,
  });
  const phy150 = await ensureClass({
    name: "PHY 150 — Classical Mechanics",
    subject: "Physics",
    teacherId: teacher2,
  });

  const cs101Roster = [
    ["Aarav Sharma", "CS101-01"],
    ["Diya Patel", "CS101-02"],
    ["Kabir Singh", "CS101-03"],
    ["Meera Krishnan", "CS101-04"],
    ["Vihaan Gupta", "CS101-05"],
    ["Ishita Rao", "CS101-06"],
  ];
  for (const [name, roll] of cs101Roster) {
    await ensureStudent({ name: name!, rollNumber: roll!, classId: cs101 });
  }

  const math201Roster = [
    ["Anaya Joshi", "MATH201-01"],
    ["Rohan Verma", "MATH201-02"],
    ["Sara Khan", "MATH201-03"],
    ["Yash Reddy", "MATH201-04"],
  ];
  for (const [name, roll] of math201Roster) {
    await ensureStudent({ name: name!, rollNumber: roll!, classId: math201 });
  }

  const phy150Roster = [
    ["Tara Nair", "PHY150-01"],
    ["Arjun Pillai", "PHY150-02"],
    ["Nisha Kapoor", "PHY150-03"],
    ["Dev Bhatt", "PHY150-04"],
    ["Riya Das", "PHY150-05"],
  ];
  for (const [name, roll] of phy150Roster) {
    await ensureStudent({ name: name!, rollNumber: roll!, classId: phy150 });
  }

  await ensurePost({
    classId: cs101,
    authorId: teacher1,
    content:
      "Welcome to CS 101. This week we'll be covering control flow and functions. Bring your laptops on Wednesday — we'll do a hands-on lab.",
  });
  await ensurePost({
    classId: cs101,
    authorId: teacher1,
    content:
      "Reminder: the first programming assignment is due Friday at 11:59pm. Office hours run from 2–4pm on Thursday.",
  });
  await ensurePost({
    classId: math201,
    authorId: teacher1,
    content:
      "We'll be reviewing eigenvalues and eigenvectors tomorrow. Please come prepared with the practice problems from chapter 5.",
  });
  await ensurePost({
    classId: phy150,
    authorId: teacher2,
    content:
      "Lab session moved to Room 204 this week. Bring your kinematics worksheets.",
  });

  console.log("Done.");
  console.log("  Admin:   admin@demo.com / demo1234");
  console.log("  Teacher: teacher@demo.com / demo1234");
  console.log("  Teacher: rahul@demo.com / demo1234");
  await pool.end();
  // adminId is referenced for completeness
  void adminId;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
