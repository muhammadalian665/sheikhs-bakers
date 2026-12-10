"use client";

import { useActionState } from "react";
import { cancelOrderAction, reorderAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

export function CancelOrderButton({ orderId }: { orderId: number }) {
  const [state, formAction] = useActionState(cancelOrderAction, initialFormState);
  return (
    <form
      action={formAction}
      className="stack start"
      onSubmit={(event) => {
        if (!window.confirm("Cancel this order?")) event.preventDefault();
      }}
    >
      <input type="hidden" name="orderId" value={orderId} />
      <SubmitButton className="button secondary" pendingText="Cancelling…">
        Cancel order
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function ReorderButton({ orderId }: { orderId: number }) {
  const [state, formAction] = useActionState(reorderAction, initialFormState);
  return (
    <form action={formAction} className="stack start">
      <input type="hidden" name="orderId" value={orderId} />
      <SubmitButton pendingText="Adding to cart…">Order again</SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}
