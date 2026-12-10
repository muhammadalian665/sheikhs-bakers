import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { removeCartItemAction, updateCartItemAction } from "@/app/actions/shop";
import { SubmitButton } from "@/components/forms";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { canOptimizeImage, formatPaisa, productImage } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { Cart } from "@/lib/types";

export const metadata: Metadata = { title: "Your cart" };

type SearchParams = Promise<{ skipped?: string }>;

const MAX_QTY = 20;

export default function CartPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="Your order" title="Your cart" />
      <Suspense fallback={<LoadingBlock label="Loading your cart…" />}>
        <CartContents searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function CartContents({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/cart", ["CUSTOMER"]);
  const { skipped } = await searchParams;

  const result = await attempt(() => authedApi<Cart>(session, "/cart", {}, "/cart"));
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const cart = result.data;

  if (cart.items.length === 0) {
    return (
      <div className="empty stack">
        <p>Your cart is empty. Today&apos;s bakes are waiting on the menu.</p>
        <p>
          <Link href="/products" className="button">
            Browse the menu
          </Link>
        </p>
      </div>
    );
  }

  const canCheckout = !!cart.branch && cart.itemCount > 0 && !cart.hasUnavailableItems;

  return (
    <div className="cart-layout">
      <div className="stack">
        {skipped && <p className="notice">Not available any more, so not added: {skipped}</p>}
        {!cart.branch && (
          <p className="notice">Choose the branch you&apos;re ordering from in the bar at the top of the page.</p>
        )}

        <ul className="cart-list">
          {cart.items.map((item) => {
            const image = productImage(item.imageUrl, item.categoryName);
            return (
              <li key={item.variantId} className={`cart-item${item.available ? "" : " unavailable"}`}>
                <div className="cart-thumb">
                  <Image src={image} alt="" fill sizes="96px" unoptimized={!canOptimizeImage(image)} />
                </div>
                <div className="cart-item-info">
                  <Link href={`/products/${item.slug}`} className="cart-item-name">
                    {item.name}
                  </Link>
                  <span className="muted small">
                    {item.label} · {formatPaisa(item.unitPricePaisa)} each
                  </span>
                  {item.unavailableReason && (
                    <span className="badge sold-out inline">{item.unavailableReason}</span>
                  )}
                </div>
                <strong className="cart-line-total">{formatPaisa(item.lineTotalPaisa)}</strong>

                <div className="cart-item-controls">
                  {/* Each button saves straight away; − on 1 removes the item */}
                  <form action={updateCartItemAction} className="stepper" aria-label={`Quantity of ${item.name}`}>
                    <input type="hidden" name="variantId" value={item.variantId} />
                    <SubmitButton
                      className=""
                      name="quantity"
                      value={item.quantity - 1}
                      pendingText="…"
                      aria-label={item.quantity === 1 ? `Remove ${item.name}` : "One less"}
                    >
                      −
                    </SubmitButton>
                    <output aria-live="polite">{item.quantity}</output>
                    <SubmitButton
                      className=""
                      name="quantity"
                      value={item.quantity + 1}
                      pendingText="…"
                      disabled={item.quantity >= MAX_QTY}
                      aria-label="One more"
                    >
                      +
                    </SubmitButton>
                  </form>
                  <form action={removeCartItemAction}>
                    <input type="hidden" name="variantId" value={item.variantId} />
                    <SubmitButton className="link-button" pendingText="Removing…" aria-label={`Remove ${item.name}`}>
                      Remove
                    </SubmitButton>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>

        <Link href="/products" className="text-link">
          ← Keep shopping
        </Link>
      </div>

      <aside className="summary-card">
        <h2>Summary</h2>
        {cart.branch && <p className="muted small">Ordering from {cart.branch.name}</p>}
        <dl>
          <div>
            <dt>Items</dt>
            <dd>{cart.itemCount}</dd>
          </div>
          <div className="total">
            <dt>Subtotal</dt>
            <dd>{formatPaisa(cart.subtotalPaisa)}</dd>
          </div>
        </dl>
        <p className="muted small">Delivery fee is added at checkout, based on your area. Pickup is free.</p>
        {cart.hasUnavailableItems && (
          <p className="notice error">Remove or reduce the items marked above to continue.</p>
        )}
        {canCheckout ? (
          <Link href="/checkout" className="button full big">
            Checkout
          </Link>
        ) : (
          <button type="button" className="button full big" disabled>
            Checkout
          </button>
        )}
      </aside>
    </div>
  );
}
