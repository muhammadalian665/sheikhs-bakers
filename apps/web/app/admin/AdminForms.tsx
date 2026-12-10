"use client";

import { useActionState, useState } from "react";
import {
  createCategoryAction,
  createProductAction,
  createZoneAction,
  updateBranchAction,
  updateVariantPriceAction,
} from "@/app/actions/admin";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import type { AdminBranch, Category } from "@/lib/types";

export function CategoryForm() {
  const [state, formAction] = useActionState(createCategoryAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <div className="row">
        <label className="field grow">
          <span>Name</span>
          <input name="name" required minLength={2} maxLength={50} defaultValue={state.values?.name} />
        </label>
        <label className="field narrow-field">
          <span>Menu order</span>
          <input name="sortOrder" type="number" min={0} max={1000} defaultValue={0} />
        </label>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="button secondary" pendingText="Adding…">
        Add category
      </SubmitButton>
    </form>
  );
}

export function ProductForm({ categories }: { categories: Category[] }) {
  const [state, formAction] = useActionState(createProductAction, initialFormState);
  const [madeToOrder, setMadeToOrder] = useState(false);
  const v = state.values ?? {};

  return (
    <form action={formAction} className="stack">
      <label className="field">
        <span>Name</span>
        <input name="name" required minLength={2} maxLength={100} defaultValue={v.name} />
      </label>
      <label className="field">
        <span>Category</span>
        <select name="categoryId" required defaultValue={v.categoryId ?? ""}>
          <option value="" disabled>
            Choose a category
          </option>
          {categories.filter((c) => c.isActive).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <label className="field">
        <span>Description</span>
        <textarea name="description" rows={2} maxLength={1000} defaultValue={v.description} />
      </label>
      <label className="field">
        <span>Photo URL (https, optional)</span>
        <input name="imageUrl" type="url" pattern="https://.*" maxLength={500} defaultValue={v.imageUrl} />
      </label>

      <fieldset className="choice-group">
        <legend>Sizes and prices (Rs.)</legend>
        {[1, 2, 3].map((n) => (
          <div className="row" key={n}>
            <input
              name={`size${n}`}
              placeholder={n === 1 ? "e.g. 1 lb" : "Optional size"}
              aria-label={`Size ${n} name`}
              maxLength={40}
              required={n === 1}
            />
            <input
              name={`price${n}`}
              type="number"
              min={1}
              step="0.01"
              placeholder="Price"
              aria-label={`Size ${n} price in rupees`}
              required={n === 1}
            />
          </div>
        ))}
      </fieldset>

      <label className="choice">
        <input type="checkbox" name="isMadeToOrder" checked={madeToOrder} onChange={(e) => setMadeToOrder(e.target.checked)} />
        Made to order (not stock-counted; customers must schedule ahead)
      </label>
      {madeToOrder && (
        <label className="field narrow-field">
          <span>Notice needed (hours)</span>
          <input name="leadTimeHours" type="number" min={1} max={168} defaultValue={v.leadTimeHours ?? 24} />
        </label>
      )}

      <FormMessage state={state} />
      <SubmitButton pendingText="Adding product…">Add product</SubmitButton>
    </form>
  );
}

export function VariantPriceForm({
  productId,
  variantId,
  pricePaisa,
  label,
}: {
  productId: number;
  variantId: number;
  pricePaisa: number;
  label: string;
}) {
  const [state, formAction] = useActionState(updateVariantPriceAction, initialFormState);
  return (
    <form action={formAction} className="row compact">
      <input type="hidden" name="productId" value={productId} />
      <input type="hidden" name="variantId" value={variantId} />
      <span className="small">{label}</span>
      <label className="visually-hidden" htmlFor={`price-${variantId}`}>
        Price of {label} in rupees
      </label>
      <input
        id={`price-${variantId}`}
        name="price"
        type="number"
        min={1}
        step="0.01"
        defaultValue={pricePaisa / 100}
        className="qty-input"
      />
      <SubmitButton className="button small secondary" pendingText="…">
        Save
      </SubmitButton>
      <FormMessage state={state} />
    </form>
  );
}

export function BranchForm({ branch }: { branch: AdminBranch }) {
  const [state, formAction] = useActionState(updateBranchAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="branchId" value={branch.id} />
      <div className="row">
        <label className="field grow">
          <span>Name</span>
          <input name="name" required defaultValue={branch.name} />
        </label>
        <label className="field grow">
          <span>Phone</span>
          <input name="phone" type="tel" defaultValue={branch.phone ?? ""} />
        </label>
      </div>
      <label className="field">
        <span>Address</span>
        <input name="address" required minLength={5} defaultValue={branch.address} />
      </label>
      <div className="row">
        <label className="field">
          <span>Opens</span>
          <input name="opensAt" type="time" defaultValue={branch.opensAt ?? ""} />
        </label>
        <label className="field">
          <span>Closes</span>
          <input name="closesAt" type="time" defaultValue={branch.closesAt ?? ""} />
        </label>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="button secondary" pendingText="Saving…">
        Save branch
      </SubmitButton>
    </form>
  );
}

export function ZoneForm({ branchId }: { branchId: number }) {
  const [state, formAction] = useActionState(createZoneAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="branchId" value={branchId} />
      <div className="row">
        <label className="field grow">
          <span>Area name</span>
          <input name="name" required minLength={2} maxLength={80} />
        </label>
        <label className="field narrow-field">
          <span>Fee (Rs.)</span>
          <input name="fee" type="number" min={0} step="1" required defaultValue={150} />
        </label>
        <label className="field narrow-field">
          <span>Min order (Rs.)</span>
          <input name="minOrder" type="number" min={0} step="1" defaultValue={1000} />
        </label>
        <label className="field narrow-field">
          <span>Minutes</span>
          <input name="estMinutes" type="number" min={5} max={600} defaultValue={45} />
        </label>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="button small secondary" pendingText="Adding…">
        Add delivery area
      </SubmitButton>
    </form>
  );
}
