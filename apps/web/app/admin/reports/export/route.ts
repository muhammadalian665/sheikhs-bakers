import type { NextRequest } from "next/server";
import { API_URL } from "@/lib/api";
import { ADMIN_ROLES, getSession } from "@/lib/session";

/**
 * AD-06: downloads a CSV report. Runs on the web server so the API token
 * stays in its httpOnly cookie and never reaches the browser.
 */
export async function GET(request: NextRequest) {
  const session = await getSession();
  if (!session || !ADMIN_ROLES.includes(session.user.role)) {
    return new Response("Please log in as an admin.", { status: 401 });
  }

  const query = new URLSearchParams();
  for (const key of ["type", "from", "to", "branchId"]) {
    const value = request.nextUrl.searchParams.get(key);
    if (value) query.set(key, value);
  }

  const upstream = await fetch(`${API_URL}/admin/reports/export?${query}`, {
    headers: { Authorization: `Bearer ${session.token}` },
    cache: "no-store",
  });

  if (!upstream.ok) {
    const body = await upstream.json().catch(() => null);
    const message = body?.error?.message ?? "The report could not be created.";
    return new Response(message, { status: upstream.status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "text/csv; charset=utf-8",
      "Content-Disposition": upstream.headers.get("content-disposition") ?? 'attachment; filename="report.csv"',
      "Cache-Control": "no-store",
    },
  });
}
