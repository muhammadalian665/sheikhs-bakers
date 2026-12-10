import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { StatusBadge } from "@/components/StatusBadge";
import { attempt } from "@/lib/api";
import { formatPaisa } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { OrderStatus, Summary } from "@/lib/types";

export const metadata: Metadata = { title: "Dashboard" };

type SearchParams = Promise<{ date?: string }>;

const STATUS_ORDER: OrderStatus[] = [
  "PLACED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "READY_FOR_PICKUP",
  "DELIVERED",
  "COLLECTED",
  "CANCELLED",
];

export default function AdminDashboard({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading today's numbers…" />}>
        <Dashboard searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

/** Horizontal bars sized against the largest value (AD-04). */
function Bars({ rows }: { rows: { key: string | number; label: string; value: number; display: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className="bar-list">
      {rows.map((row) => (
        <li key={row.key}>
          <span>{row.label}</span>
          <span className="bar-track" aria-hidden>
            <span className="bar-fill" style={{ width: `${(row.value / max) * 100}%` }} />
          </span>
          <strong className="nowrap">{row.display}</strong>
        </li>
      ))}
    </ul>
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
  const summary = result.data;
  const averagePaisa = summary.totals.orders ? Math.round(summary.totals.salesPaisa / summary.totals.orders) : 0;
  const topBranch = [...summary.salesByBranch].sort((a, b) => b.salesPaisa - a.salesPaisa)[0];

  return (
    <>
      {/* SRS §1.3: owner sees per-branch sales within a minute of an order */}
      <AutoRefresh seconds={30} />
      <PageHeading eyebrow="Owner dashboard" title="Sales overview">
        <form className="row" action="/admin">
          <label htmlFor="date" className="muted small">
            Day (Pakistan time)
          </label>
          <input id="date" name="date" type="date" defaultValue={summary.date} />
          <button type="submit" className="button small secondary">
            Show
          </button>
        </form>
      </PageHeading>

      <div className="stat-row">
        <div className="stat lead">
          <span className="stat-label">Sales</span>
          <span className="stat-value">{formatPaisa(summary.totals.salesPaisa)}</span>
          {topBranch && topBranch.salesPaisa > 0 && (
            <span className="small">Most from {topBranch.branchName}</span>
          )}
        </div>
        <div className="stat">
          <span className="stat-label">Orders</span>
          <span className="stat-value">{summary.totals.orders}</span>
          {averagePaisa > 0 && <span className="small muted">Average {formatPaisa(averagePaisa)}</span>}
        </div>
        <div className="stat">
          <span className="stat-label">Cancelled</span>
          <span className="stat-value">{summary.totals.cancelled}</span>
          <span className="small muted">Not counted in sales</span>
        </div>
      </div>

      <div className="account-grid">
        <div className="panel">
          <h2 className="section-title">Sales by branch</h2>
          <Bars
            rows={summary.salesByBranch.map((row) => ({
              key: row.branchId,
              label: row.branchName,
              value: row.salesPaisa,
              display: `${formatPaisa(row.salesPaisa)} · ${row.orders} order${row.orders === 1 ? "" : "s"}`,
            }))}
          />
        </div>

        <div className="panel">
          <h2 className="section-title">Orders by status</h2>
          {Object.keys(summary.ordersByStatus).length === 0 ? (
            <p className="muted">No orders on this day.</p>
          ) : (
            <ul className="status-counts">
              {STATUS_ORDER.filter((s) => summary.ordersByStatus[s]).map((status) => (
                <li key={status}>
                  <StatusBadge status={status} />
                  <strong>{summary.ordersByStatus[status]}</strong>
                </li>
              ))}
            </ul>
          )}
          <Link href="/staff" className="text-link small">
            Open the order board
          </Link>
        </div>

        <div className="panel">
          <h2 className="section-title">Best sellers</h2>
          {summary.bestSellers.length === 0 ? (
            <p className="muted">No sales yet.</p>
          ) : (
            <Bars
              rows={summary.bestSellers.map((row) => ({
                key: row.productId,
                label: row.name,
                value: row.qty,
                display: `${row.qty} sold`,
              }))}
            />
          )}
        </div>

        <div className="panel">
          <h2 className="section-title">Cancelled orders</h2>
          {summary.cancelledOrders.length === 0 ? (
            <p className="muted">None on this day.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Order</th>
                    <th scope="col">Branch</th>
                    <th scope="col">Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {summary.cancelledOrders.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <Link href={`/orders/${row.id}`} className="text-link">
                          {row.orderNo}
                        </Link>
                      </td>
                      <td>{row.branch.name}</td>
                      <td>{row.cancelledReason ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
