import { randomUUID } from "node:crypto";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatPaisa } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { Address, Cart } from "@/lib/types";
import { CheckoutForm } from "./CheckoutForm";

export const metadata: Metadata = { title: "Checkout" };

/** "YYYY-MM-DDTHH:mm" in Asia/Karachi, for <input type="datetime-local">. */
function karachiLocal(date: Date): string {
  return new Date(date.getTime() + 5 * 60 * 60_000).toISOString().slice(0, 16);
}

export default function CheckoutPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="ALMOST THERE" title="Checkout." />
      <Suspense fallback={<LoadingBlock label="Preparing checkout…" />}>
        <Checkout />
      </Suspense>
    </section>
  );
}

async function Checkout() {
  const session = await requireSession("/checkout", ["CUSTOMER"]);

  const result = await attempt(() =>
    Promise.all([
      authedApi<Cart>(session, "/cart", {}, "/checkout"),
      authedApi<Address[]>(session, "/me/addresses", {}, "/checkout"),
      getBranches(),
    ]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [cart, addresses, branches] = result.data;

  if (!cart.branch || cart.itemCount === 0 || cart.hasUnavailableItems) redirect("/cart");
  const branch = branches.find((b) => b.id === cart.branch!.id);
  if (!branch) redirect("/cart");

  const sellable = cart.items.filter((i) => i.available);
  const leadMinutes = Math.max(
    0,
    ...sellable.filter((i) => i.isMadeToOrder).map((i) => i.leadTimeMinutes),
  );
  const now = new Date();
  // Earliest slot: lead time (or 30 minutes), rounded up to the next 15 minutes
  const earliest = new Date(now.getTime() + Math.max(leadMinutes, 30) * 60_000 + 60_000);
  earliest.setUTCMinutes(Math.ceil(earliest.getUTCMinutes() / 15) * 15, 0, 0);
  const latest = new Date(now.getTime() + 7 * 24 * 60 * 60_000);

  return (
    <>
      <ul className="checkout-items">
        {sellable.map((item) => (
          <li key={item.variantId}>
            <span>
              {item.quantity} × {item.name} ({item.label})
            </span>
            <span>{formatPaisa(item.lineTotalPaisa)}</span>
          </li>
        ))}
        <li className="muted small">
          From {branch.name} ·{" "}
          <Link href="/cart" className="text-link">
            Edit cart
          </Link>
        </li>
      </ul>

      <CheckoutForm
        idempotencyKey={randomUUID()}
        subtotalPaisa={cart.subtotalPaisa}
        branchName={branch.name}
        addresses={addresses}
        zones={branch.deliveryZones}
        needsSchedule={leadMinutes > 0}
        leadHours={Math.ceil(leadMinutes / 60)}
        minScheduleLocal={karachiLocal(earliest)}
        maxScheduleLocal={karachiLocal(latest)}
      />
    </>
  );
}
