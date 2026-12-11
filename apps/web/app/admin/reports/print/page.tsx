import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { formatPaisa } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import { PrintButton } from "./PrintButton";

export const metadata: Metadata = { title: "Sales report" };

type SearchParams = Promise<{ from?: string; to?: string; branchId?: string }>;

interface RangeReport {
  from: string;
  to: string;
  branch: string | null;
  totals: { orders: number; cancelled: number; salesPaisa: number };
  days: { day: string; branch: string; orders: number; cancelled: number; salesPaisa: number }[];
  items: { product: string; size: string; qty: number; salesPaisa: number }[];
}

export default function PrintReportPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured print-report">
      <Suspense fallback={<LoadingBlock label="Preparing the report…" />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Report({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/admin/reports", ADMIN_ROLES);
  const { from, to, branchId } = await searchParams;
  const query = new URLSearchParams({ from: from ?? "", to: to ?? "" });
  if (branchId) query.set("branchId", branchId);

  const result = await attempt(() => authedApi<RangeReport>(session, `/admin/reports/range?${query}`, {}, "/admin/reports"));
  if (!result.ok) {
    return (
      <div className="stack">
        <ErrorBlock message={result.error} />
        <Link href="/admin/reports" className="text-link">
          Back to reports
        </Link>
      </div>
    );
  }
  const r = result.data;

  return (
    <article className="stack gap-lg">
      <div className="row no-print">
        <Link href="/admin/reports" className="text-link">
          ← Reports
        </Link>
        <PrintButton />
      </div>

      <header>
        <p className="kicker">Sheikh&apos;s Bakers · {r.branch ?? "All branches"}</p>
        <h1 className="product-title">Sales report</h1>
        <p className="muted">
          {r.from === r.to ? r.from : `${r.from} to ${r.to}`} · Pakistan time · cancelled orders are not counted in sales
        </p>
      </header>

      <div className="stat-row">
        <div className="stat">
          <span className="stat-label">Sales</span>
          <span className="stat-value">{formatPaisa(r.totals.salesPaisa)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Orders</span>
          <span className="stat-value">{r.totals.orders}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Cancelled</span>
          <span className="stat-value">{r.totals.cancelled}</span>
        </div>
      </div>

      <section>
        <h2 className="section-title">Sales by day</h2>
        {r.days.length === 0 ? (
          <p className="muted">No orders in this period.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Branch</th>
                  <th scope="col" className="num">Orders</th>
                  <th scope="col" className="num">Sales</th>
                  <th scope="col" className="num">Cancelled</th>
                </tr>
              </thead>
              <tbody>
                {r.days.map((d) => (
                  <tr key={`${d.day}-${d.branch}`}>
                    <td className="nowrap">{d.day}</td>
                    <td>{d.branch}</td>
                    <td className="num">{d.orders}</td>
                    <td className="num">{formatPaisa(d.salesPaisa)}</td>
                    <td className="num">{d.cancelled}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h2 className="section-title">Items sold</h2>
        {r.items.length === 0 ? (
          <p className="muted">Nothing sold in this period.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col">Size</th>
                  <th scope="col" className="num">Units</th>
                  <th scope="col" className="num">Sales</th>
                </tr>
              </thead>
              <tbody>
                {r.items.map((i) => (
                  <tr key={`${i.product}-${i.size}`}>
                    <td>{i.product}</td>
                    <td>{i.size}</td>
                    <td className="num">{i.qty}</td>
                    <td className="num">{formatPaisa(i.salesPaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <p className="muted small">Printed from the Sheikh&apos;s Bakers admin panel.</p>
    </article>
  );
}
