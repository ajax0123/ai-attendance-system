import { Router, type IRouter } from "express";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { db, usersTable, authSessionsTable } from "@workspace/db";
import {
  LoginBody,
  LoginResponse,
  GetCurrentUserResponse,
  LogoutResponse,
} from "@workspace/api-zod";
import {
  newSessionToken,
  sessionExpiry,
  setSessionCookie,
  clearSessionCookie,
  loadUserFromCookie,
  SESSION_COOKIE_NAME,
} from "../lib/auth";

const router: IRouter = Router();

router.post("/auth/login", async (req, res): Promise<void> => {
  const parsed = LoginBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "VALIDATION_ERROR", message: parsed.error.message });
    return;
  }

  const { email, password } = parsed.data;
  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, email.toLowerCase().trim()))
    .limit(1);

  if (!user) {
    res
      .status(401)
      .json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    return;
  }

  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) {
    res
      .status(401)
      .json({ error: "INVALID_CREDENTIALS", message: "Invalid email or password" });
    return;
  }

  const token = newSessionToken();
  const expiresAt = sessionExpiry();
  await db
    .insert(authSessionsTable)
    .values({ token, userId: user.id, expiresAt });
  setSessionCookie(res, token);

  res.json(
    LoginResponse.parse({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    }),
  );
});

router.post("/auth/logout", async (req, res): Promise<void> => {
  const token = req.cookies?.[SESSION_COOKIE_NAME];
  if (token && typeof token === "string") {
    await db.delete(authSessionsTable).where(eq(authSessionsTable.token, token));
  }
  clearSessionCookie(res);
  res.json(LogoutResponse.parse({ ok: true }));
});

router.get("/auth/me", async (req, res): Promise<void> => {
  const user = await loadUserFromCookie(req);
  if (!user) {
    res.status(401).json({ error: "UNAUTHENTICATED", message: "Not authenticated" });
    return;
  }
  res.json(
    GetCurrentUserResponse.parse({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
    }),
  );
});

export default router;
