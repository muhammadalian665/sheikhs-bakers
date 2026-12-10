import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { removeCartItemAction, updateCartItemAction } from "@/app/actions/shop";
import { BranchPicker } from "@/components/BranchPicker";
import { SubmitButton } from "@/components/forms";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { canOptimizeImage, formatPaisa, productImage } from "@/lib/format";
import { authedApi, requireSession } from "@/lib/session";
import type { Cart } from "@/lib/types";

export const metadata: Metadata = { title: "Your cart" };

type SearchParams = Promise<{ skipped?: string }>;

export default function CartPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="YOUR ORDER" title="Your cart." />
      <Suspense fallback={<LoadingBlock label="Loading your cart…" />}>
        <CartContents searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function CartContents({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/cart", ["CUSTOMER"]);
  const { skipped } = await searchParams;

  const result = await attempt(() =>
    Promise.all([authedApi<Cart>(session, "/cart", {}, "/cart"), getBranches()]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [cart, branches] = result.data;

  if (cart.items.length === 0) {
    return (
      <div className="stack">
        <p className="empty">Your cart is empty.</p>
        <Link href="/products" className="button">
          Browse the menu
        </Link>
      </div>
    );
  }

  const canCheckout = !!cart.branch && cart.itemCount > 0 && !cart.hasUnavailableItems;

  return (
    <div className="cart-layout">
      <div className="stack">
        {skipped && (
          <p className="notice">Not available any more, so not added: {skipped}</p>
        )}
        <BranchPicker branches={branches} selectedId={cart.branch?.id ?? null} />

        <ul className="cart-list">
          {cart.items.map((item) => {
            const image = productImage(item.imageUrl);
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
                <form key={item.quantity} action={updateCartItemAction} className="qty-form">
                  <input type="hidden" name="variantId" value={item.variantId} />
                  <label htmlFor={`qty-${item.variantId}`} className="visually-hidden">
                    Quantity of {item.name}
                  </label>
                  <input
                    id={`qty-${item.variantId}`}
                    name="quantity"
                    type="number"
                    min={1}
                    max={20}
                    defaultValue={item.quantity}
                    className="qty-input"
                  />
                  <SubmitButton className="button small secondary" pendingText="…">
                    Update
                  </SubmitButton>
                </form>
                <strong className="cart-line-total">{formatPaisa(item.lineTotalPaisa)}</strong>
                <form action={removeCartItemAction}>
                  <input type="hidden" name="variantId" value={item.variantId} />
                  <SubmitButton className="link-button" pendingText="Removing…" aria-label={`Remove ${item.name}`}>
                    Remove
                  </SubmitButton>
                </form>
              </li>
            );
          })}
        </ul>
      </div>

      <aside className="summary-card">
        <h2>Summary</h2>
        <dl>
          <div>
            <dt>Items</dt>
            <dd>{cart.itemCount}</dd>
          </div>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatPaisa(cart.subtotalPaisa)}</dd>
          </div>
        </dl>
        <p className="muted small">Delivery fee is added at checkout, based on your area.</p>
        {!cart.branch && <p className="notice">Choose a branch to continue.</p>}
        {cart.hasUnavailableItems && (
          <p className="notice error">Remove or reduce the items marked above to continue.</p>
        )}
        {canCheckout ? (
          <Link href="/checkout" className="button full">
            Checkout
          </Link>
        ) : (
          <button type="button" className="button full" disabled>
            Checkout
          </button>
        )}
      </aside>
    </div>
  );
}
