import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { ReportDayForm, SalesReport } from "@/components/SalesReport";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { isAdmin } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { Summary } from "@/lib/types";

export const metadata: Metadata = { title: "Branch report" };

type SearchParams = Promise<{ date?: string; branchId?: string }>;

export default function BranchReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading the branch report…" />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

/** SRS §3: branch managers see their own branch's report. */
async function Report({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/staff/reports", ["BRANCH_MANAGER", "ADMIN", "SUPER_DEV"]);
  const admin = isAdmin(session.user.role);
  const params = await searchParams;
  const day = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : undefined;
  const requested = Number(params.branchId) || null;

  const result = await attempt(async () => {
    const branches = await getBranches();
    // Managers always get their own branch from the API; admins choose.
    const branchId = admin ? (requested ?? branches[0]?.id ?? null) : session.user.branchId;
    const query = new URLSearchParams();
    if (day) query.set("date", day);
    if (admin && branchId) query.set("branchId", String(branchId));
    const summary = await authedApi<Summary>(session, `/staff/reports/summary?${query}`, {}, "/staff/reports");
    return { branches, branchId, summary };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { branches, branchId, summary } = result.data;
  const branchName = branches.find((b) => b.id === branchId)?.name ?? "Your branch";

  return (
    <>
      <AutoRefresh seconds={30} />
      <PageHeading eyebrow="Branch report" title={branchName}>
        <ReportDayForm action="/staff/reports" date={summary.date} branchId={admin ? branchId : null} />
        {admin && (
          <nav className="category-list" aria-label="Branch">
            {branches.map((b) => (
              <Link
                key={b.id}
                href={`/staff/reports?branchId=${b.id}${day ? `&date=${day}` : ""}`}
                className={`category-tag${b.id === branchId ? " active" : ""}`}
              >
                {b.name}
              </Link>
            ))}
          </nav>
        )}
      </PageHeading>
      <SalesReport summary={summary} allBranches={false} />
    </>
  );
}
