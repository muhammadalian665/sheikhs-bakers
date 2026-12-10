import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { StatusBadge } from "@/components/StatusBadge";
import { attempt } from "@/lib/api";
import {
  FINAL_STATUSES,
  formatDateTime,
  formatPaisa,
  formatTime,
  STATUS_LABEL,
  STATUS_STEPS,
} from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { Order } from "@/lib/types";
import { CancelOrderButton, ReorderButton } from "./OrderActions";

type Params = Promise<{ id: string }>;
type SearchParams = Promise<{ placed?: string }>;

export default function OrderPage({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <Link href="/orders" className="eyebrow">
        ← MY ORDERS
      </Link>
      <Suspense fallback={<LoadingBlock label="Loading order…" />}>
        <OrderDetails params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function OrderDetails({ params, searchParams }: { params: Params; searchParams: SearchParams }) {
  const { id } = await params;
  const { placed } = await searchParams;
  if (!/^\d+$/.test(id)) notFound();

  const session = await requireSession(`/orders/${id}`);
  const result = await attempt(() => authedApi<Order>(session, `/orders/${id}`, {}, `/orders/${id}`));
  if (!result.ok) {
    if (result.status === 404) notFound();
    return <ErrorBlock message={result.error} />;
  }

  const order = result.data;
  const isCustomer = session.user.role === "CUSTOMER";
  const steps: readonly string[] = STATUS_STEPS[order.fulfilment];
  const reached = new Map((order.statusHistory ?? []).map((h) => [h.toStatus, h.changedAt]));
  const isCancelled = order.status === "CANCELLED";
  const isFinal = FINAL_STATUSES.includes(order.status);

  return (
    <div className="order-detail">
      {!isFinal && <AutoRefresh seconds={15} />}

      {placed && (
        <p className="notice success" role="status">
          Thank you! Your order has been placed. {order.branch.name} has received it.
        </p>
      )}

      <div className="order-header">
        <div>
          <h1 className="product-title">Order {order.orderNo}</h1>
          <p className="muted">
            Placed {formatDateTime(order.createdAt)} · {order.branch.name}
            {order.branch.phone && (
              <>
                {" "}·{" "}
                <a href={`tel:${order.branch.phone}`} className="text-link">
                  {order.branch.phone}
                </a>
              </>
            )}
          </p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      {isCancelled ? (
        <p className="notice error">
          This order was cancelled{order.cancelledReason ? `: ${order.cancelledReason}` : "."}
        </p>
      ) : (
        <ol className="timeline" aria-label="Order progress">
          {steps.map((step) => {
            const at = reached.get(step as Order["status"]);
            return (
              <li key={step} className={at ? "done" : ""}>
                <span className="timeline-dot" aria-hidden />
                <span>{STATUS_LABEL[step as Order["status"]]}</span>
                {at && <span className="muted small">{formatTime(at)}</span>}
              </li>
            );
          })}
        </ol>
      )}

      <div className="cart-layout">
        <div className="stack">
          <h2 className="section-title">Items</h2>
          <ul className="checkout-items">
            {order.items.map((item) => (
              <li key={item.id}>
                <span>
                  {item.qty} × {item.nameSnapshot} ({item.variantLabel})
                </span>
                <span>{formatPaisa(item.lineTotalPaisa)}</span>
              </li>
            ))}
          </ul>

          <h2 className="section-title">{order.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}</h2>
          {order.addressSnapshot ? (
            <p>
              {order.addressSnapshot.line1}, {order.addressSnapshot.area}, {order.addressSnapshot.city}
            </p>
          ) : (
            <p>Pick up from {order.branch.name}{order.branch.address ? `, ${order.branch.address}` : ""}.</p>
          )}
          <p className="muted">
            {order.scheduledFor ? `Scheduled for ${formatDateTime(order.scheduledFor)}` : "As soon as possible"}
          </p>
          {order.notes && <p className="muted">Notes: {order.notes}</p>}
        </div>

        <aside className="summary-card">
          <h2>Payment</h2>
          <dl>
            <div>
              <dt>Subtotal</dt>
              <dd>{formatPaisa(order.subtotalPaisa)}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>{formatPaisa(order.deliveryFeePaisa)}</dd>
            </div>
            <div className="total">
              <dt>Total</dt>
              <dd>{formatPaisa(order.totalPaisa)}</dd>
            </div>
          </dl>
          <p className="muted small">
            Cash on delivery · {order.paymentStatus === "PAID" ? "Paid" : "To be paid"}
          </p>

          {isCustomer && order.status === "PLACED" && <CancelOrderButton orderId={order.id} />}
          {isCustomer && !isCancelled && !isFinal && order.status !== "PLACED" && (
            <p className="muted small">
              Your order is already being prepared. To change it, please call the branch.
            </p>
          )}
          {isCustomer && isFinal && <ReorderButton orderId={order.id} />}
        </aside>
      </div>
    </div>
  );
}
