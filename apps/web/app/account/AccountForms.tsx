"use client";

import { useActionState } from "react";
import { createAddressAction, updateProfileAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";

export function ProfileForm({ name, phone }: { name: string; phone: string }) {
  const [state, formAction] = useActionState(updateProfileAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <label className="field">
        <span>Full name</span>
        <input name="name" required minLength={2} maxLength={80} defaultValue={state.values?.name ?? name} />
      </label>
      <label className="field">
        <span>Mobile number</span>
        <input name="phone" type="tel" required defaultValue={state.values?.phone ?? phone} />
      </label>
      <FormMessage state={state} />
      <SubmitButton className="button secondary" pendingText="Saving…">
        Save profile
      </SubmitButton>
    </form>
  );
}

/** Areas come from the branches' delivery zones, so addresses always match one (ADR-13). */
export function AddressForm({ areas, returnTo }: { areas: string[]; returnTo: string }) {
  const [state, formAction] = useActionState(createAddressAction, initialFormState);
  return (
    <form action={formAction} className="stack">
      <input type="hidden" name="returnTo" value={returnTo} />
      <label className="field">
        <span>Label</span>
        <input name="label" required maxLength={40} placeholder="Home, Office…" defaultValue={state.values?.label} />
      </label>
      <label className="field">
        <span>House / street</span>
        <input name="line1" required maxLength={200} placeholder="House 12, Street 4" defaultValue={state.values?.line1} />
      </label>
      <label className="field">
        <span>Area</span>
        <select name="area" required defaultValue={state.values?.area ?? ""}>
          <option value="" disabled>
            Choose your area
          </option>
          {areas.map((area) => (
            <option key={area} value={area}>
              {area}
            </option>
          ))}
        </select>
        <small className="muted">We deliver to these areas in Lahore. Not listed? Choose pickup at checkout.</small>
      </label>
      <label className="choice">
        <input type="checkbox" name="isDefault" /> Make this my default address
      </label>
      <FormMessage state={state} />
      <SubmitButton pendingText="Saving…">Save address</SubmitButton>
    </form>
  );
}
