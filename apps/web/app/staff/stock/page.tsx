import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { StockHistory } from "@/components/StockHistory";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatQty, isAdmin } from "@/lib/format";
import { authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { IngredientStock, StockMove } from "@/lib/types";
import { RecordStockForm } from "./RecordStockForm";

export const metadata: Metadata = { title: "Stock" };

type SearchParams = Promise<{ branchId?: string }>;

export default function StaffStockPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading stock…" />}>
        <Stock searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Stock({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/staff/stock", STAFF_ROLES);
  const admin = isAdmin(session.user.role);
  const requested = Number((await searchParams).branchId) || null;

  const result = await attempt(async () => {
    const branches = await getBranches();
    // Staff always get their own branch from the API; admins choose.
    const branchId = admin ? (requested ?? branches[0]?.id ?? null) : session.user.branchId;
    const query = admin && branchId ? `?branchId=${branchId}` : "";
    const [stock, moves] = await Promise.all([
      authedApi<IngredientStock[]>(session, `/staff/inventory${query}`, {}, "/staff/stock"),
      authedApi<StockMove[]>(session, `/staff/inventory/movements${query}${query ? "&" : "?"}limit=60`, {}, "/staff/stock"),
    ]);
    return { branches, branchId, stock, moves };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { branches, branchId, stock, moves } = result.data;
  const branchName = branches.find((b) => b.id === branchId)?.name ?? "your branch";
  const low = stock.filter((s) => s.low);

  return (
    <>
      <PageHeading eyebrow="Kitchen stock" title={`Ingredients at ${branchName}`}>
        <p className="muted small">
          Record deliveries, waste and stock counts here. Ingredients used by orders come off
          automatically when an order starts preparing.
        </p>
        {admin && (
          <nav className="category-list" aria-label="Branch">
            {branches.map((b) => (
              <Link key={b.id} href={`/staff/stock?branchId=${b.id}`} className={`category-tag${b.id === branchId ? " active" : ""}`}>
                {b.name}
              </Link>
            ))}
          </nav>
        )}
      </PageHeading>

      {stock.length === 0 ? (
        <p className="empty">
          No ingredients are tracked yet.{" "}
          {admin ? (
            <Link href="/admin/inventory" className="text-link">
              Add ingredients
            </Link>
          ) : (
            "The owner adds them."
          )}
        </p>
      ) : (
        <div className="stock-layout">
          <div className="stack gap-lg">
            {low.length > 0 && (
              <p className="notice error" role="status">
                <strong>Running low:</strong> {low.map((s) => `${s.name} (${formatQty(s.qty, s.unit)})`).join(", ")}
              </p>
            )}
            <div className="panel stack">
              <h2 className="section-title">Record stock</h2>
              <RecordStockForm ingredients={stock} branchId={admin ? branchId : null} />
            </div>
          </div>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  <th scope="col" className="num">
                    In stock
                  </th>
                  <th scope="col" className="num">
                    Alert at
                  </th>
                </tr>
              </thead>
              <tbody>
                {stock.map((s) => (
                  <tr key={s.ingredientId} className={s.low ? "row-low" : ""}>
                    <th scope="row">
                      {s.name}
                      {s.low && <span className="badge inline low">Low</span>}
                    </th>
                    <td className="num nowrap">{formatQty(s.qty, s.unit)}</td>
                    <td className="num nowrap muted">{s.lowThreshold > 0 ? formatQty(s.lowThreshold, s.unit) : "Off"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <h2 className="section-title spaced">Stock history</h2>
      <p className="muted small">The latest 60 changes at this branch: ingredients and ready items.</p>
      <StockHistory moves={moves} />
    </>
  );
}
