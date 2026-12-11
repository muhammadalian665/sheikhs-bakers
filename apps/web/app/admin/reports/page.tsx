import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { ADMIN_ROLES, requireSession } from "@/lib/session";

export const metadata: Metadata = { title: "Reports" };

/** "YYYY-MM-DD" today in Asia/Karachi. */
function karachiDay(offsetDays = 0): string {
  return new Date(Date.now() + 5 * 3_600_000 + offsetDays * 86_400_000).toISOString().slice(0, 10);
}

export default function ReportsPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="Admin" title="Reports">
        <p className="muted small">
          Download a spreadsheet (CSV opens in Excel or Google Sheets) or open a printable report and choose
          &ldquo;Save as PDF&rdquo; in the print window. Dates are Pakistan time; up to a year at a time.
        </p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock />}>
        <ReportForm />
      </Suspense>
    </section>
  );
}

async function ReportForm() {
  await requireSession("/admin/reports", ADMIN_ROLES);
  const result = await attempt(getBranches);
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const branchSelect = (
    <label className="field grow">
      <span>Branch</span>
      <select name="branchId" defaultValue="">
        <option value="">All branches</option>
        {result.data.map((b) => (
          <option key={b.id} value={b.id}>
            {b.name}
          </option>
        ))}
      </select>
    </label>
  );
  const dates = (
    <>
      <label className="field">
        <span>From</span>
        <input type="date" name="from" required defaultValue={karachiDay(-6)} />
      </label>
      <label className="field">
        <span>To</span>
        <input type="date" name="to" required defaultValue={karachiDay()} />
      </label>
    </>
  );

  return (
    <div className="account-grid">
      <form className="panel stack" action="/admin/reports/export" method="get">
        <h2 className="section-title">Spreadsheet (CSV)</h2>
        <fieldset className="option-group">
          <legend className="visually-hidden">Report</legend>
          <div className="option-grid">
            <label className="option-card">
              <input type="radio" name="type" value="sales" defaultChecked />
              <span className="option-title">Daily sales</span>
              <span className="option-text">Orders, sales and cancellations per day and branch</span>
            </label>
            <label className="option-card">
              <input type="radio" name="type" value="orders" />
              <span className="option-title">Every order</span>
              <span className="option-text">One row per order, with customer and cancel reason</span>
            </label>
            <label className="option-card">
              <input type="radio" name="type" value="items" />
              <span className="option-title">Items sold</span>
              <span className="option-text">Units and sales per product size, best first</span>
            </label>
          </div>
        </fieldset>
        <div className="row">
          {dates}
          {branchSelect}
        </div>
        <button type="submit" className="button">
          Download CSV
        </button>
      </form>

      <form className="panel stack" action="/admin/reports/print" method="get">
        <h2 className="section-title">Printable report (PDF)</h2>
        <p className="muted small">
          Sales per day and items sold, laid out for paper. Use your browser&apos;s print window to save it as a PDF.
        </p>
        <div className="row">
          {dates}
          {branchSelect}
        </div>
        <button type="submit" className="button secondary">
          Open printable report
        </button>
      </form>
    </div>
  );
}
