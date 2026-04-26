import { randomBytes } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { eq, and, gt } from "drizzle-orm";
import {
  db,
  authSessionsTable,
  usersTable,
  type User,
} from "@workspace/db";

const SESSION_COOKIE = "classroom_session";
const SESSION_TTL_DAYS = 7;

export function newSessionToken(): string {
  return randomBytes(32).toString("hex");
}

export function sessionExpiry(): Date {
  const d = new Date();
  d.setDate(d.getDate() + SESSION_TTL_DAYS);
  return d;
}

export function setSessionCookie(res: Response, token: string): void {
  const isProd = process.env.NODE_ENV === "production";
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: isProd,
    maxAge: SESSION_TTL_DAYS * 24 * 60 * 60 * 1000,
    path: "/",
  });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export async function loadUserFromCookie(req: Request): Promise<User | null> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (!token || typeof token !== "string") return null;

  const rows = await db
    .select({ user: usersTable })
    .from(authSessionsTable)
    .innerJoin(usersTable, eq(authSessionsTable.userId, usersTable.id))
    .where(
      and(
        eq(authSessionsTable.token, token),
        gt(authSessionsTable.expiresAt, new Date()),
      ),
    )
    .limit(1);

  const first = rows[0];
  if (!first) return null;
  req.sessionToken = token;
  return first.user;
}

export function requireAuth(roles?: ("admin" | "teacher")[]) {
  return async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const user = await loadUserFromCookie(req);
    if (!user) {
      res
        .status(401)
        .json({ error: "UNAUTHENTICATED", message: "Not authenticated" });
      return;
    }
    if (roles && !roles.includes(user.role as "admin" | "teacher")) {
      res
        .status(403)
        .json({ error: "FORBIDDEN", message: "Insufficient permissions" });
      return;
    }
    req.user = user;
    next();
  };
}

export const SESSION_COOKIE_NAME = SESSION_COOKIE;
