import { randomUUID } from "node:crypto";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { isAdmin } from "@/lib/format";
import { authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { BranchStockRow } from "@/lib/types";
import { NewOrderForm } from "./NewOrderForm";

export const metadata: Metadata = { title: "New order" };

type SearchParams = Promise<{ branchId?: string }>;

export default function NewStaffOrderPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured wide">
      <Suspense fallback={<LoadingBlock label="Loading menu…" />}>
        <NewOrder searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function NewOrder({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/staff/orders/new", STAFF_ROLES);
  const admin = isAdmin(session.user.role);
  const requested = Number((await searchParams).branchId) || null;

  const result = await attempt(async () => {
    const branches = await getBranches();
    const branchId = admin ? (requested ?? branches[0]?.id ?? null) : session.user.branchId;
    const query = admin && branchId ? `?branchId=${branchId}` : "";
    const items = await authedApi<BranchStockRow[]>(session, `/staff/products${query}`, {}, "/staff/orders/new");
    return { branches, branchId, items };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const { branches, branchId, items } = result.data;
  const branch = branches.find((b) => b.id === branchId);

  return (
    <>
      <PageHeading eyebrow="Phone, WhatsApp or counter" title={`New order at ${branch?.name ?? "your branch"}`}>
        <p className="muted small">
          Same prices, stock and delivery areas as the website. The order goes straight onto the{" "}
          <Link href={`/staff${admin && branchId ? `?branchId=${branchId}` : ""}`} className="text-link">
            order board
          </Link>
          . Payment is cash on delivery or at the counter.
        </p>
        {admin && (
          <nav className="category-list" aria-label="Branch">
            {branches.map((b) => (
              <Link key={b.id} href={`/staff/orders/new?branchId=${b.id}`} className={`category-tag${b.id === branchId ? " active" : ""}`}>
                {b.name}
              </Link>
            ))}
          </nav>
        )}
      </PageHeading>
      <NewOrderForm
        key={branchId ?? "none"}
        items={items}
        zones={branch?.deliveryZones ?? []}
        branchId={admin ? branchId : null}
        idempotencyKey={randomUUID()}
      />
    </>
  );
}
