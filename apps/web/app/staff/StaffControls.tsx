"use client";

import { useActionState, useState } from "react";
import { setProductAlertAction } from "@/app/actions/inventory";
import { advanceOrderAction, staffCancelAction, updateBranchItemAction } from "@/app/actions/staff";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { STATUS_LABEL } from "@/lib/format";
import type { OrderStatus } from "@/lib/types";

/** ST-02: one big button for the single allowed next step. */
export function AdvanceButton({ orderId, next }: { orderId: number; next: OrderStatus }) {
  const [state, formAction] = useActionState(advanceOrderAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="status" value={next} />
      <SubmitButton className="button full big" pendingText="Updating…">
        Mark {STATUS_LABEL[next].toLowerCase()}
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

/** ST-07: cancel with a mandatory reason. */
export function StaffCancel({ orderId }: { orderId: number }) {
  const [open, setOpen] = useState(false);
  const [state, formAction] = useActionState(staffCancelAction, initialFormState);

  if (!open) {
    return (
      <button type="button" className="link-button" onClick={() => setOpen(true)}>
        Cancel order…
      </button>
    );
  }
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="orderId" value={orderId} />
      <label className="field">
        <span>Reason (required)</span>
        <input name="reason" required minLength={3} maxLength={300} placeholder="e.g. Customer called to cancel" />
      </label>
      <div className="row">
        <SubmitButton className="button small danger" pendingText="Cancelling…">
          Confirm cancel
        </SubmitButton>
        <button type="button" className="button small secondary" onClick={() => setOpen(false)}>
          Keep order
        </button>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** ST-03: switch an item on/off and set today's counted stock at this branch. */
export function BranchItemControls({
  variantId,
  branchId,
  isAvailable,
  stockQty,
  isMadeToOrder,
}: {
  variantId: number;
  branchId: number | null;
  isAvailable: boolean;
  stockQty: number;
  isMadeToOrder: boolean;
}) {
  const [toggleState, toggleAction] = useActionState(updateBranchItemAction, initialFormState);
  const [stockState, stockAction] = useActionState(updateBranchItemAction, initialFormState);

  return (
    <div className="item-controls">
      <form action={toggleAction}>
        <input type="hidden" name="variantId" value={variantId} />
        {branchId && <input type="hidden" name="branchId" value={branchId} />}
        <input type="hidden" name="isAvailable" value={String(!isAvailable)} />
        <SubmitButton className={`button small ${isAvailable ? "secondary" : "danger"}`} pendingText="…">
          {isAvailable ? "Available — mark out" : "Out — mark available"}
        </SubmitButton>
        {toggleState.error && <FormMessage state={toggleState} />}
      </form>

      {isMadeToOrder ? (
        <span className="muted small">Made to order</span>
      ) : (
        <form action={stockAction} className="row">
          <input type="hidden" name="variantId" value={variantId} />
          {branchId && <input type="hidden" name="branchId" value={branchId} />}
          <label className="visually-hidden" htmlFor={`stock-${variantId}`}>
            Stock count
          </label>
          <input
            id={`stock-${variantId}`}
            name="stockQty"
            type="number"
            min={0}
            max={10000}
            defaultValue={stockQty}
            className="qty-input"
          />
          <SubmitButton className="button small secondary" pendingText="…">
            Save
          </SubmitButton>
          <FormMessage state={stockState} />
        </form>
      )}
    </div>
  );
}

/** SY-02 (admins only): email the owner when this ready item's stock falls to this level. */
export function ProductAlertForm({
  variantId,
  branchId,
  current,
  itemName,
}: {
  variantId: number;
  branchId: number;
  current: number;
  itemName: string;
}) {
  const [state, formAction] = useActionState(setProductAlertAction, initialFormState);
  const id = `alert-${variantId}`;
  return (
    <form action={formAction} className="stack" key={current}>
      <input type="hidden" name="variantId" value={variantId} />
      <input type="hidden" name="branchId" value={branchId} />
      <div className="alert-form">
        <label htmlFor={id} className="small muted">
          Email me at
        </label>
        <input id={id} name="lowThreshold" type="number" min={0} max={10000} step={1} defaultValue={current} aria-label={`Low-stock email level for ${itemName}`} />
        <SubmitButton className="button small secondary" pendingText="…">
          Save
        </SubmitButton>
      </div>
      {state.error && <FormMessage state={state} />}
    </form>
  );
}
