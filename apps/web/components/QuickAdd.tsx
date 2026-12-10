"use client";

import { useActionState } from "react";
import { addToCartAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { SubmitButton } from "./forms";

/** One-tap "Add" for single-size products (CU-06). */
export function QuickAdd({
  variantId,
  branchId,
  name,
}: {
  variantId: number;
  branchId: number;
  name: string;
}) {
  const [state, formAction] = useActionState(addToCartAction, initialFormState);

  return (
    <form action={formAction} className="quick-add">
      <input type="hidden" name="variantId" value={variantId} />
      <input type="hidden" name="branchId" value={branchId} />
      <input type="hidden" name="quantity" value="1" />
      <input type="hidden" name="returnTo" value="/products" />
      <SubmitButton className="button small" pendingText="Adding…" aria-label={`Add ${name} to cart`}>
        {state.success ? "Added ✓" : "Add"}
      </SubmitButton>
      {state.error && (
        <span className="quick-add-error" role="alert">
          {state.error}
        </span>
      )}
    </form>
  );
}
