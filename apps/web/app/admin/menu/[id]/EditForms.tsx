"use client";

import { useActionState, useState } from "react";
import { addSizeAction, setBranchPriceAction, updateProductAction, updateSizeAction } from "@/app/actions/admin";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import type { AdminProductDetail, Category } from "@/lib/types";

export function ProductDetailsForm({ product, categories }: { product: AdminProductDetail; categories: Category[] }) {
  const [state, formAction] = useActionState(updateProductAction, initialFormState);
  const [madeToOrder, setMadeToOrder] = useState(product.isMadeToOrder);

  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="productId" value={product.id} />
      <div className="row align-end">
        <label className="field grow">
          <span>Name</span>
          <input name="name" required minLength={2} maxLength={100} defaultValue={product.name} />
        </label>
        <label className="field grow">
          <span>Category</span>
          <select name="categoryId" required defaultValue={product.category.id}>
            {categories
              .filter((c) => c.isActive || c.id === product.category.id)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
        </label>
      </div>
      <label className="field">
        <span>Description</span>
        <textarea name="description" rows={3} maxLength={1000} defaultValue={product.description ?? ""} />
      </label>
      <label className="field">
        <span>Photo URL (https)</span>
        <input name="imageUrl" type="url" pattern="https://.*" maxLength={500} defaultValue={product.imageUrl ?? ""} />
        <small className="muted">Leave as it is to keep the current photo.</small>
      </label>
      <label className="choice">
        <input type="checkbox" name="isMadeToOrder" checked={madeToOrder} onChange={(e) => setMadeToOrder(e.target.checked)} />
        Made to order (not stock-counted; customers must schedule ahead)
      </label>
      {madeToOrder && (
        <label className="field narrow-field">
          <span>Notice needed (hours)</span>
          <input
            name="leadTimeHours"
            type="number"
            min={1}
            max={168}
            defaultValue={product.isMadeToOrder ? Math.round(product.leadTimeMinutes / 60) : 24}
          />
        </label>
      )}
      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Saving…">Save details</SubmitButton>
      </div>
    </form>
  );
}

type Size = AdminProductDetail["variants"][number];

/** Name and base price of one size, plus hide/show. */
export function SizeRow({ productId, size }: { productId: number; size: Size }) {
  const [state, formAction] = useActionState(updateSizeAction, initialFormState);
  const [toggleState, toggleAction] = useActionState(updateSizeAction, initialFormState);
  return (
    <tr className={size.isActive ? "" : "row-off"}>
      <td>
        <form action={formAction} className="row compact" id={`size-${size.id}`}>
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="variantId" value={size.id} />
          <label className="visually-hidden" htmlFor={`label-${size.id}`}>
            Size name
          </label>
          <input id={`label-${size.id}`} name="label" required maxLength={40} defaultValue={size.label} className="size-name-input" />
          <label className="visually-hidden" htmlFor={`base-${size.id}`}>
            Base price of {size.label} in rupees
          </label>
          <span className="small muted">Rs.</span>
          <input
            id={`base-${size.id}`}
            name="price"
            type="number"
            min={1}
            step="0.01"
            required
            defaultValue={size.pricePaisa / 100}
            className="qty-input"
          />
          <SubmitButton className="button small secondary" pendingText="…">
            Save
          </SubmitButton>
          <FormMessage state={state} />
        </form>
      </td>
      <td>
        <form action={toggleAction}>
          <input type="hidden" name="productId" value={productId} />
          <input type="hidden" name="variantId" value={size.id} />
          <input type="hidden" name="isActive" value={String(!size.isActive)} />
          <SubmitButton className="link-button small" pendingText="…">
            {size.isActive ? "Hide this size" : "Show again"}
          </SubmitButton>
          {toggleState.error && <FormMessage state={toggleState} />}
        </form>
      </td>
    </tr>
  );
}

export function AddSizeForm({ productId, nextSort }: { productId: number; nextSort: number }) {
  const [state, formAction] = useActionState(addSizeAction, initialFormState);
  const v = state.values ?? {};
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="sortOrder" value={nextSort} />
      <div className="row align-end">
        <label className="field grow">
          <span>New size</span>
          <input name="label" required maxLength={40} placeholder="e.g. 2 lb" defaultValue={v.label} />
        </label>
        <label className="field narrow-field">
          <span>Price (Rs.)</span>
          <input name="price" type="number" min={1} step="0.01" required defaultValue={v.price} />
        </label>
        <SubmitButton className="button secondary" pendingText="Adding…">
          Add size
        </SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** BR-07: the price at one branch. Empty = the base price. */
export function BranchPriceForm({
  productId,
  variantId,
  branchId,
  branchName,
  sizeLabel,
  basePaisa,
  overridePaisa,
}: {
  productId: number;
  variantId: number;
  branchId: number;
  branchName: string;
  sizeLabel: string;
  basePaisa: number;
  overridePaisa: number | null;
}) {
  const [state, formAction] = useActionState(setBranchPriceAction, initialFormState);
  const id = `bp-${variantId}-${branchId}`;
  return (
    <form action={formAction} className="stack" key={overridePaisa ?? "base"}>
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variantId} />
      <input type="hidden" name="branchId" value={branchId} />
      <div className="alert-form">
        <label htmlFor={id} className="visually-hidden">
          Price of {sizeLabel} at {branchName} in rupees
        </label>
        <input
          id={id}
          name="price"
          type="number"
          min={1}
          step="0.01"
          placeholder={String(basePaisa / 100)}
          defaultValue={overridePaisa !== null ? overridePaisa / 100 : ""}
        />
        <SubmitButton className="button small secondary" pendingText="…">
          Save
        </SubmitButton>
      </div>
      {state.error ? <FormMessage state={state} /> : (
        <span className="muted small">{overridePaisa !== null ? "Own price" : "Base price"}</span>
      )}
    </form>
  );
}
