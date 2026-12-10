import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { StatusBadge } from "@/components/StatusBadge";
import { attempt } from "@/lib/api";
import { formatDateTime, formatPaisa } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { OrderSummary } from "@/lib/types";

export const metadata: Metadata = { title: "My orders" };

export default function OrdersPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="YOUR HISTORY" title="My orders." />
      <Suspense fallback={<LoadingBlock label="Loading your orders…" />}>
        <OrderList />
      </Suspense>
    </section>
  );
}

async function OrderList() {
  const session = await requireSession("/orders", ["CUSTOMER"]);
  const result = await attempt(() => authedApi<OrderSummary[]>(session, "/orders/me", {}, "/orders"));
  if (!result.ok) return <ErrorBlock message={result.error} />;

  if (result.data.length === 0) {
    return (
      <div className="stack">
        <p className="empty">You haven&apos;t ordered yet.</p>
        <Link href="/products" className="button">
          Browse the menu
        </Link>
      </div>
    );
  }

  return (
    <ul className="order-list">
      {result.data.map((order) => (
        <li key={order.id}>
          <Link href={`/orders/${order.id}`} className="order-row">
            <span>
              <strong>{order.orderNo}</strong>
              <span className="muted small">
                {formatDateTime(order.createdAt)} · {order.branch.name} ·{" "}
                {order.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}
              </span>
            </span>
            <StatusBadge status={order.status} />
            <strong>{formatPaisa(order.totalPaisa)}</strong>
          </Link>
        </li>
      ))}
    </ul>
  );
}
