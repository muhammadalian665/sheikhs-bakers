import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AutoRefresh } from "@/components/AutoRefresh";
import { NewOrderAlert } from "@/components/NewOrderAlert";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { StatusBadge } from "@/components/StatusBadge";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatDateTime, formatPaisa, formatTime, isAdmin, nextStatus, SOURCE_LABEL } from "@/lib/format";
import { authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { Order, OrderStatus } from "@/lib/types";
import { AdvanceButton, StaffCancel } from "./StaffControls";

export const metadata: Metadata = { title: "Order board" };

type SearchParams = Promise<{ branchId?: string }>;

const COLUMNS: { title: string; statuses: OrderStatus[] }[] = [
  { title: "New", statuses: ["PLACED"] },
  { title: "Preparing", statuses: ["PREPARING"] },
  { title: "Out / Ready", statuses: ["OUT_FOR_DELIVERY", "READY_FOR_PICKUP"] },
  { title: "Done today", statuses: ["DELIVERED", "COLLECTED", "CANCELLED"] },
];

export default function StaffBoardPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured wide">
      <Suspense fallback={<LoadingBlock label="Loading orders…" />}>
        <Board searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

type BoardOrder = Order & {
  items: { nameSnapshot: string; variantLabel: string; qty: number; isMadeToOrder: boolean }[];
  /** ST-06: ingredients that ran short when the order started preparing. */
  stockShortages: string[];
};

async function Board({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/staff", STAFF_ROLES);
  const admin = isAdmin(session.user.role);
  const requested = Number((await searchParams).branchId) || null;

  const result = await attempt(async () => {
    const branches = await getBranches();
    // Staff always get their own branch from the API (ADR-3); admins choose.
    const branchId = admin ? (requested ?? branches[0]?.id ?? null) : session.user.branchId;
    const query = admin && branchId ? `?branchId=${branchId}` : "";
    const orders = await authedApi<BoardOrder[]>(session, `/staff/orders${query}`, {}, "/staff");
    return { branches, branchId, orders };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { branches, branchId, orders } = result.data;
  const branchName = branches.find((b) => b.id === branchId)?.name ?? "your branch";
  const updatedAt = new Date().toISOString();

  return (
    <>
      <AutoRefresh seconds={10} background />
      <PageHeading eyebrow="Live orders" title={`${branchName} order board`}>
        <p className="muted small">
          Updates automatically every 10 seconds · last checked {formatTime(updatedAt)}
        </p>
        <p>
          <Link href={`/staff/orders/new${admin && branchId ? `?branchId=${branchId}` : ""}`} className="button">
            New phone or walk-in order
          </Link>
        </p>
        <NewOrderAlert
          branchKey={String(branchId)}
          placed={orders.filter((o) => o.status === "PLACED").map((o) => ({ id: o.id, orderNo: o.orderNo }))}
        />
        {admin && (
          <nav className="category-list" aria-label="Branch">
            {branches.map((b) => (
              <Link key={b.id} href={`/staff?branchId=${b.id}`} className={`category-tag${b.id === branchId ? " active" : ""}`}>
                {b.name}
              </Link>
            ))}
          </nav>
        )}
      </PageHeading>

      <div className="board">
        {COLUMNS.map((column) => {
          const list = orders.filter((o) => column.statuses.includes(o.status));
          return (
            <section key={column.title} className="board-column" aria-label={column.title}>
              <h2>
                {column.title} <span className="count">{list.length}</span>
              </h2>
              {list.length === 0 && <p className="muted small">Nothing here.</p>}
              {list.map((order) => {
                const next = nextStatus(order.fulfilment, order.status);
                const done = column.title === "Done today";
                return (
                  <article key={order.id} className={`order-card${order.status === "PLACED" ? " new" : ""}`}>
                    <header>
                      <Link href={`/orders/${order.id}`} className="order-no">
                        {order.orderNo}
                      </Link>
                      <StatusBadge status={order.status} />
                    </header>
                    {order.source !== "WEB" && <span className="source-tag">{SOURCE_LABEL[order.source]}</span>}
                    <p className="small">
                      <strong>{order.fulfilment === "DELIVERY" ? "Delivery" : "Pickup"}</strong> ·{" "}
                      {order.scheduledFor ? `for ${formatDateTime(order.scheduledFor)}` : "ASAP"} · placed{" "}
                      {formatTime(order.createdAt)}
                    </p>
                    <ul className="order-card-items">
                      {order.items.map((item, i) => (
                        <li key={i}>
                          {item.qty} × {item.nameSnapshot} ({item.variantLabel})
                        </li>
                      ))}
                    </ul>
                    <p className="small">
                      {order.customerName}
                      {order.customerPhone && (
                        <>
                          {" "}·{" "}
                          <a href={`tel:${order.customerPhone}`} className="text-link">
                            {order.customerPhone}
                          </a>
                        </>
                      )}
                    </p>
                    {order.addressSnapshot && (
                      <p className="small muted">
                        {order.addressSnapshot.line1}, {order.addressSnapshot.area}
                      </p>
                    )}
                    {order.notes && <p className="small note">Note: {order.notes}</p>}
                    {!done && order.stockShortages.length > 0 && (
                      <p className="stock-warning" role="status">
                        <strong>Not enough in stock:</strong> {order.stockShortages.join("; ")}. Check the shelf and{" "}
                        <Link href={`/staff/stock${admin && branchId ? `?branchId=${branchId}` : ""}`} className="text-link">
                          record a count
                        </Link>
                        .
                      </p>
                    )}
                    <p className="small">
                      <strong>{formatPaisa(order.totalPaisa)}</strong> cash
                    </p>
                    {!done && next && <AdvanceButton orderId={order.id} next={next} />}
                    {!done && <StaffCancel orderId={order.id} />}
                    {order.status === "CANCELLED" && order.cancelledReason && (
                      <p className="small muted">Reason: {order.cancelledReason}</p>
                    )}
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}
