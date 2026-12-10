import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { ReportDayForm, SalesReport } from "@/components/SalesReport";
import { attempt } from "@/lib/api";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { Summary } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

type SearchParams = Promise<{ date?: string }>;

export default function AdminDashboard({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading today's numbers…" />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Dashboard({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/admin", ADMIN_ROLES);
  const { date } = await searchParams;
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : undefined;

  const result = await attempt(() =>
    authedApi<Summary>(session, `/admin/reports/summary${day ? `?date=${day}` : ""}`, {}, "/admin"),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;

  return (
    <>
      {/* SRS §1.3: owner sees per-branch sales within a minute of an order */}
      <AutoRefresh seconds={30} />
      <PageHeading eyebrow="Owner dashboard" title="Sales overview">
        <ReportDayForm action="/admin" date={result.data.date} />
      </PageHeading>
      <SalesReport summary={result.data} allBranches />
    </>
  );
}
