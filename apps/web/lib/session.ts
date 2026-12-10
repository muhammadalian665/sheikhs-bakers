/**
 * Login session. The API's access token is kept in an httpOnly cookie
 * that only the Next.js server can read (SRS §8, §16).
 */
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { api, ApiError } from "./api";
import type { Role, SessionUser } from "./types";

const SESSION_COOKIE = "sb_session";
const BRANCH_COOKIE = "sb_branch";
/** Matches the API token lifetime (8 hours). */
const SESSION_MAX_AGE = 8 * 60 * 60;

interface Session {
  token: string;
  user: SessionUser;
}

export async function getSession(): Promise<Session | null> {
  const raw = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!raw) return null;
  try {
    const session = JSON.parse(raw) as Session;
    return session.token && session.user ? session : null;
  } catch {
    return null;
  }
}

/** Call only from Server Actions. */
export async function saveSession(session: Session) {
  (await cookies()).set(SESSION_COOKIE, JSON.stringify(session), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

/** Call only from Server Actions. */
export async function clearSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

/**
 * For pages that need a signed-in user. Sends guests to the login page and
 * users without the right role to the home page.
 */
export async function requireSession(next: string, roles?: Role[]): Promise<Session> {
  const session = await getSession();
  if (!session) redirect(`/login?next=${encodeURIComponent(next)}`);
  if (roles && !roles.includes(session.user.role)) redirect("/");
  return session;
}

/** Calls the API as the signed-in user; an expired session goes to login. */
export async function authedApi<T>(
  session: Session,
  path: string,
  options: Parameters<typeof api>[1] = {},
  next = "/",
): Promise<T> {
  try {
    return await api<T>(path, { ...options, token: session.token });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      redirect(`/login?next=${encodeURIComponent(next)}&expired=1`);
    }
    throw error;
  }
}

/** The branch a guest or customer is browsing (CU-03). */
export async function getBranchPreference(): Promise<number | null> {
  const value = Number((await cookies()).get(BRANCH_COOKIE)?.value);
  return Number.isInteger(value) && value > 0 ? value : null;
}

/** Call only from Server Actions. */
export async function saveBranchPreference(branchId: number) {
  (await cookies()).set(BRANCH_COOKIE, String(branchId), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 24 * 180,
  });
}

export const STAFF_ROLES: Role[] = ["BRANCH_STAFF", "BRANCH_MANAGER", "ADMIN", "SUPER_DEV"];
export const ADMIN_ROLES: Role[] = ["ADMIN", "SUPER_DEV"];
