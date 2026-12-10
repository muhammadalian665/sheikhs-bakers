import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { formatPaisa, STATUS_LABEL } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { OrderStatus, Summary } from "@/lib/types";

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
  const summary = result.data;

  return (
    <>
      {/* SRS §1.3: owner sees per-branch sales within a minute of an order */}
      <AutoRefresh seconds={30} />
      <PageHeading eyebrow="OWNER DASHBOARD" title="Sales overview.">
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
        <div className="stat">
          <span className="stat-label">Sales</span>
          <span className="stat-value">{formatPaisa(summary.totals.salesPaisa)}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Orders</span>
          <span className="stat-value">{summary.totals.orders}</span>
        </div>
        <div className="stat">
          <span className="stat-label">Cancelled</span>
          <span className="stat-value">{summary.totals.cancelled}</span>
        </div>
      </div>

      <div className="account-grid">
        <div className="panel">
          <h2 className="section-title">Sales by branch</h2>
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Branch</th>
                <th scope="col">Orders</th>
                <th scope="col">Sales</th>
              </tr>
            </thead>
            <tbody>
              {summary.salesByBranch.map((row) => (
                <tr key={row.branchId}>
                  <td>{row.branchName}</td>
                  <td>{row.orders}</td>
                  <td>{formatPaisa(row.salesPaisa)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="panel">
          <h2 className="section-title">Orders by status</h2>
          {Object.keys(summary.ordersByStatus).length === 0 ? (
            <p className="muted">No orders on this day.</p>
          ) : (
            <table className="data-table">
              <tbody>
                {Object.entries(summary.ordersByStatus).map(([status, count]) => (
                  <tr key={status}>
                    <td>{STATUS_LABEL[status as OrderStatus]}</td>
                    <td>{count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <h2 className="section-title">Best sellers</h2>
          {summary.bestSellers.length === 0 ? (
            <p className="muted">No sales yet.</p>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col">Qty</th>
                  <th scope="col">Sales</th>
                </tr>
              </thead>
              <tbody>
                {summary.bestSellers.map((row) => (
                  <tr key={row.productId}>
                    <td>{row.name}</td>
                    <td>{row.qty}</td>
                    <td>{formatPaisa(row.salesPaisa)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="panel">
          <h2 className="section-title">Cancelled orders</h2>
          {summary.cancelledOrders.length === 0 ? (
            <p className="muted">None.</p>
          ) : (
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
                      <a href={`/orders/${row.id}`} className="text-link">
                        {row.orderNo}
                      </a>
                    </td>
                    <td>{row.branch.name}</td>
                    <td>{row.cancelledReason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}
