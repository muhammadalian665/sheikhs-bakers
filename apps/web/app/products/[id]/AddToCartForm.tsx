"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { addToCartAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { formatPaisa } from "@/lib/format";
import type { ProductVariant } from "@/lib/types";

export function AddToCartForm({
  variants,
  branchId,
  returnTo,
  signedIn,
}: {
  variants: ProductVariant[];
  branchId: number | null;
  returnTo: string;
  signedIn: boolean;
}) {
  const [state, formAction] = useActionState(addToCartAction, initialFormState);
  const firstAvailable = variants.find((v) => v.available) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable.id);
  const selected = variants.find((v) => v.id === variantId) ?? firstAvailable;

  if (!branchId) {
    return <p className="notice">Choose a branch above to see availability and order.</p>;
  }

  if (!signedIn) {
    return (
      <div className="stack">
        <p className="price-large">{formatPaisa(selected.pricePaisa)}</p>
        <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className="button">
          Log in to order
        </Link>
        <p className="muted small">
          New here? <Link href={`/register?next=${encodeURIComponent(returnTo)}`} className="text-link">Create an account</Link>
        </p>
      </div>
    );
  }

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="returnTo" value={returnTo} />

      {variants.length > 1 && (
        <fieldset className="size-options">
          <legend>Size</legend>
          {variants.map((variant) => (
            <label key={variant.id} className={`size-option${variant.available ? "" : " disabled"}`}>
              <input
                type="radio"
                name="variantId"
                value={variant.id}
                checked={variant.id === variantId}
                disabled={!variant.available}
                onChange={() => setVariantId(variant.id)}
              />
              <span>{variant.label}</span>
              <span>{variant.available ? formatPaisa(variant.pricePaisa) : "Sold out"}</span>
            </label>
          ))}
        </fieldset>
      )}
      {variants.length === 1 && <input type="hidden" name="variantId" value={variantId} />}

      <p className="price-large">{formatPaisa(selected.pricePaisa)}</p>

      <div className="row">
        <label htmlFor="quantity" className="visually-hidden">
          Quantity
        </label>
        <select id="quantity" name="quantity" defaultValue="1" className="qty-select">
          {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <SubmitButton disabled={!selected.available} pendingText="Adding…">
          {selected.available ? "Add to cart" : "Sold out"}
        </SubmitButton>
      </div>

      <FormMessage state={state} />
      {state.success && (
        <Link href="/cart" className="text-link">
          Go to cart →
        </Link>
      )}
    </form>
  );
}
