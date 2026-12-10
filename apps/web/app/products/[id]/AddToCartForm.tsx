"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { addToCartAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { QuantityPicker } from "@/components/QuantityPicker";
import { formatPaisa } from "@/lib/format";
import type { ProductVariant } from "@/lib/types";

export function AddToCartForm({
  variants,
  branchId,
  returnTo,
  signedIn,
  isCustomer,
}: {
  variants: ProductVariant[];
  branchId: number | null;
  returnTo: string;
  signedIn: boolean;
  isCustomer: boolean;
}) {
  const [state, formAction] = useActionState(addToCartAction, initialFormState);
  const firstAvailable = variants.find((v) => v.available) ?? variants[0];
  const [variantId, setVariantId] = useState(firstAvailable.id);
  // Next keeps visited pages mounted: fall back if the remembered size is gone.
  const selected = variants.find((v) => v.id === variantId) ?? firstAvailable;
  const anyAvailable = variants.some((v) => v.available);

  return (
    <form action={formAction} className="stack">
      {branchId && <input type="hidden" name="branchId" value={branchId} />}
      <input type="hidden" name="returnTo" value={returnTo} />

      <p className="price-large">{formatPaisa(selected.pricePaisa)}</p>

      {variants.length > 1 ? (
        <fieldset className="size-options">
          <legend>Choose a size</legend>
          {variants.map((variant) => (
            <label key={variant.id} className={`size-option${variant.available ? "" : " disabled"}`}>
              <input
                type="radio"
                name="variantId"
                value={variant.id}
                checked={variant.id === selected.id}
                disabled={!variant.available}
                onChange={() => setVariantId(variant.id)}
              />
              <span>{variant.label}</span>
              <span>{variant.available ? formatPaisa(variant.pricePaisa) : "Sold out"}</span>
            </label>
          ))}
        </fieldset>
      ) : (
        <input type="hidden" name="variantId" value={selected.id} />
      )}

      {!branchId ? (
        <p className="notice">Choose your branch in the bar at the top of the page to order.</p>
      ) : !signedIn ? (
        <div className="row">
          <Link href={`/login?next=${encodeURIComponent(returnTo)}`} className="button">
            Log in to order
          </Link>
          <span className="muted small">
            New here?{" "}
            <Link href={`/register?next=${encodeURIComponent(returnTo)}`} className="text-link">
              Create an account
            </Link>
          </span>
        </div>
      ) : !isCustomer ? (
        <p className="notice">Staff accounts can&apos;t place online orders.</p>
      ) : (
        <div className="row">
          <QuantityPicker max={20} />
          <SubmitButton disabled={!selected.available} pendingText="Adding…" className="button grow">
            {selected.available ? "Add to cart" : anyAvailable ? "Choose another size" : "Sold out today"}
          </SubmitButton>
        </div>
      )}

      <FormMessage state={state} />
      {state.success && (
        <Link href="/cart" className="text-link">
          Go to your cart
        </Link>
      )}
    </form>
  );
}
