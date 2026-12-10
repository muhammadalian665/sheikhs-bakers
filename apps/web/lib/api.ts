/**
 * Server-side client for the NestJS API. Only imported by Server
 * Components and Server Actions, so the API URL and tokens never reach
 * the browser.
 */

import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";

export const API_URL =process.env.API_URL ?? "http://localhost:4000/api/v1";

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  token?: string;
  headers?: Record<string, string>;
}

/**
 * The visitor's IP, so the API rate-limits each visitor rather than this
 * web server (every request reaches the API from here). Takes the right-most
 * X-Forwarded-For entry: the one added by the proxy closest to us (Caddy or
 * Cloudflare in production, or Next.js itself when nothing is in front).
 */
async function visitorIp(): Promise<string | undefined> {
  try {
    const incoming = await headers();
    const forwarded = incoming.get("x-forwarded-for");
    const last = forwarded?.split(",").map((s) => s.trim()).filter(Boolean).pop();
    return last ?? incoming.get("x-real-ip") ?? undefined;
  } catch {
    return undefined; // not inside a request (e.g. at build time)
  }
}

export async function api<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = "GET", body, token, headers: extraHeaders = {} } = options;
  const ip = await visitorIp();

  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method,
      cache: "no-store",
      headers: {
        Accept: "application/json",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(ip ? { "X-Forwarded-For": ip } : {}),
        ...extraHeaders,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(503, {
      code: "API_UNREACHABLE",
      message: "We couldn't reach the bakery right now. Please try again in a moment.",
    });
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ApiError(
      response.status,
      data?.error ?? {
        code: `HTTP_${response.status}`,
        message: "Something went wrong. Please try again.",
      },
    );
  }

  return data as T;
}

export type Attempt<T> = { ok: true; data: T } | { ok: false; error: string; status: number };

/**
 * Runs data fetching and returns the result or a readable error, so pages
 * render outside try/catch. Next.js redirect/notFound signals pass through.
 */
export async function attempt<T>(load: () => Promise<T>): Promise<Attempt<T>> {
  try {
    return { ok: true, data: await load() };
  } catch (error) {
    unstable_rethrow(error);
    return {
      ok: false,
      error: errorMessage(error),
      status: error instanceof ApiError ? error.status : 500,
    };
  }
}

/** Turns validation details into a readable sentence for forms. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const details = error.body.details;
    if (error.body.code === "VALIDATION_FAILED" && Array.isArray(details)) {
      return details.map((d) => String(d)).join(". ");
    }
    return error.body.message;
  }
  return "Something went wrong. Please try again.";
}
