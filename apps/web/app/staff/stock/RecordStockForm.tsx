"use client";

import { useActionState, useState } from "react";
import { recordMovementAction } from "@/app/actions/inventory";
import { initialFormState } from "@/app/actions/state";
import { AmountInput } from "@/components/AmountInput";
import { FormMessage, SubmitButton } from "@/components/forms";
import { formatQty } from "@/lib/format";
import type { IngredientStock } from "@/lib/types";

const KINDS = [
  { value: "RECEIVED", title: "Received", hint: "A delivery came in" },
  { value: "USED", title: "Used", hint: "Taken for baking" },
  { value: "WASTED", title: "Wasted", hint: "Spoiled or spilled" },
  { value: "COUNTED", title: "Counted", hint: "Set the real amount" },
] as const;

const AMOUNT_LABEL: Record<string, string> = {
  RECEIVED: "Amount received",
  USED: "Amount used",
  WASTED: "Amount wasted",
  COUNTED: "Amount on the shelf now",
};

/** ST-06: one form for deliveries, use, waste and stock counts. */
export function RecordStockForm({ ingredients, branchId }: { ingredients: IngredientStock[]; branchId: number | null }) {
  const [state, formAction] = useActionState(recordMovementAction, initialFormState);
  const v = state.values ?? {};
  const [kind, setKind] = useState(v.kind || "RECEIVED");
  const [ingredientId, setIngredientId] = useState(v.ingredientId ?? "");
  // After each reply the form is rebuilt (new key) from the last choice, so
  // the same action and ingredient stay selected and the amount starts empty.
  const [seen, setSeen] = useState(state);
  const [round, setRound] = useState(0);
  if (seen !== state) {
    setSeen(state);
    setRound((r) => r + 1);
    setKind(v.kind || "RECEIVED");
    setIngredientId(v.ingredientId ?? "");
  }
  const chosen = ingredients.find((i) => String(i.ingredientId) === ingredientId);

  return (
    <form key={round} action={formAction} className="stack">
      {branchId && <input type="hidden" name="branchId" value={branchId} />}
      <fieldset className="size-options">
        <legend>What happened?</legend>
        {KINDS.map((k) => (
          <label key={k.value} className="size-option">
            <input
              type="radio"
              name="kind"
              value={k.value}
              defaultChecked={(v.kind || "RECEIVED") === k.value}
              onChange={() => setKind(k.value)}
            />
            <span>{k.title}</span>
            <span>{k.hint}</span>
          </label>
        ))}
      </fieldset>

      <div className="row align-end">
        <label className="field grow">
          <span>Ingredient</span>
          <select name="ingredientId" required defaultValue={v.ingredientId ?? ""} onChange={(e) => setIngredientId(e.target.value)}>
            <option value="" disabled>
              Choose an ingredient
            </option>
            {ingredients.map((i) => (
              <option key={i.ingredientId} value={i.ingredientId}>
                {i.name} ({formatQty(i.qty, i.unit)} now)
              </option>
            ))}
          </select>
        </label>
        {/* Re-mount when the unit changes so the unit picker matches */}
        <AmountInput
          key={chosen?.unit ?? "none"}
          name="qty"
          unit={chosen?.unit ?? "PCS"}
          label={AMOUNT_LABEL[kind]}
          allowZero={kind === "COUNTED"}
          defaultValue={v.qty}
          defaultFactor={v.qtyFactor}
        />
      </div>

      <label className="field">
        <span>{kind === "WASTED" ? "Why was it wasted? (required)" : "Note (optional)"}</span>
        <input
          name="note"
          maxLength={200}
          required={kind === "WASTED"}
          defaultValue={v.note}
          placeholder={kind === "WASTED" ? "e.g. Milk went sour" : kind === "RECEIVED" ? "e.g. Supplier invoice 1042" : ""}
        />
      </label>

      <FormMessage state={state} />
      <div>
        <SubmitButton pendingText="Saving…">Save</SubmitButton>
      </div>
    </form>
  );
}
