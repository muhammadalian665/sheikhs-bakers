import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatPaisa, isAdmin } from "@/lib/format";
import { authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { BranchStockRow } from "@/lib/types";
import { BranchItemControls, ProductAlertForm } from "../StaffControls";

export const metadata: Metadata = { title: "Availability" };

type SearchParams = Promise<{ branchId?: string }>;

export default function StaffMenuPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading items…" />}>
        <StockList searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function StockList({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/staff/menu", STAFF_ROLES);
  const admin = isAdmin(session.user.role);
  const requested = Number((await searchParams).branchId) || null;

  const result = await attempt(async () => {
    const branches = await getBranches();
    const branchId = admin ? (requested ?? branches[0]?.id ?? null) : session.user.branchId;
    const query = admin && branchId ? `?branchId=${branchId}` : "";
    const rows = await authedApi<BranchStockRow[]>(session, `/staff/products${query}`, {}, "/staff/menu");
    return { branches, branchId, rows };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { branches, branchId, rows } = result.data;
  const branchName = branches.find((b) => b.id === branchId)?.name ?? "your branch";

  return (
    <>
      <PageHeading eyebrow="Today's menu" title={`Availability at ${branchName}`}>
        <p className="muted small">
          Switching an item off hides it at this branch only. Stock counts go down automatically as
          orders are placed. Prices are set by the owner.
        </p>
        {admin && (
          <nav className="category-list" aria-label="Branch">
            {branches.map((b) => (
              <Link key={b.id} href={`/staff/menu?branchId=${b.id}`} className={`category-tag${b.id === branchId ? " active" : ""}`}>
                {b.name}
              </Link>
            ))}
          </nav>
        )}
      </PageHeading>

      {rows.length === 0 ? (
        <p className="empty">No items on the menu yet.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col">Price</th>
                <th scope="col">In stock</th>
                <th scope="col">Availability and stock</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.variantId} className={row.isAvailable ? "" : "row-off"}>
                  <td>
                    <strong>{row.productName}</strong>
                    <span className="muted small block">
                      {row.label} · {row.categoryName}
                    </span>
                  </td>
                  <td>{formatPaisa(row.priceOverridePaisa ?? row.basePricePaisa)}</td>
                  <td>
                    {row.isMadeToOrder ? (
                      "—"
                    ) : (
                      <>
                        <span className={row.lowThreshold > 0 && row.stockQty <= row.lowThreshold ? "short-note" : ""}>
                          {row.stockQty}
                        </span>
                        {row.lowThreshold > 0 && row.stockQty <= row.lowThreshold && <span className="badge inline low">Low</span>}
                        {admin && branchId ? (
                          <ProductAlertForm
                            variantId={row.variantId}
                            branchId={branchId}
                            current={row.lowThreshold}
                            itemName={`${row.productName} (${row.label})`}
                          />
                        ) : null}
                      </>
                    )}
                  </td>
                  <td>
                    <BranchItemControls
                      variantId={row.variantId}
                      branchId={admin ? branchId : null}
                      isAvailable={row.isAvailable}
                      stockQty={row.stockQty}
                      isMadeToOrder={row.isMadeToOrder}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
