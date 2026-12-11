"use client";

import { useActionState, useState } from "react";
import {
  createIngredientAction,
  saveRecipeAction,
  setIngredientAlertAction,
  toggleIngredientAction,
} from "@/app/actions/inventory";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { UNIT_LABEL } from "@/lib/format";
import type { IngredientUnit } from "@/lib/types";

const UNITS: { value: IngredientUnit; label: string }[] = [
  { value: "G", label: "Weight (grams / kg)" },
  { value: "ML", label: "Volume (ml / litres)" },
  { value: "PCS", label: "Count (pieces)" },
];

export function AddIngredientForm() {
  const [state, formAction] = useActionState(createIngredientAction, initialFormState);
  const v = state.values ?? {};
  return (
    <form action={formAction} className="stack">
      <div className="row align-end">
        <label className="field grow">
          <span>Ingredient</span>
          <input name="name" required minLength={2} maxLength={60} placeholder="e.g. Flour" defaultValue={v.name} />
        </label>
        <label className="field grow">
          <span>Measured by</span>
          <select name="unit" defaultValue={v.unit || "G"}>
            {UNITS.map((u) => (
              <option key={u.value} value={u.value}>
                {u.label}
              </option>
            ))}
          </select>
        </label>
        <SubmitButton pendingText="Adding…">Add ingredient</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}

/** SY-02: the level at which the owner is emailed, for one branch. */
export function IngredientAlertForm({
  ingredientId,
  ingredientName,
  branchId,
  branchName,
  unit,
  current,
}: {
  ingredientId: number;
  ingredientName: string;
  branchId: number;
  branchName: string;
  unit: IngredientUnit;
  current: number;
}) {
  const [state, formAction] = useActionState(setIngredientAlertAction, initialFormState);
  const big = unit !== "PCS" && current >= 1000 && current % 100 === 0;
  const id = `alert-${ingredientId}-${branchId}`;
  return (
    <form action={formAction} className="stack" key={current}>
      <input type="hidden" name="ingredientId" value={ingredientId} />
      <input type="hidden" name="branchId" value={branchId} />
      <div className="alert-form">
        <label htmlFor={id} className="visually-hidden">
          Alert level for {ingredientName} at {branchName}
        </label>
        <input id={id} name="lowThreshold" type="number" min={0} step="any" defaultValue={big ? current / 1000 : current} />
        {unit === "PCS" ? (
          <span className="amount-unit">{UNIT_LABEL.PCS}</span>
        ) : (
          <select name="lowThresholdFactor" defaultValue={big ? "1000" : "1"} aria-label="Unit">
            <option value="1">{UNIT_LABEL[unit]}</option>
            <option value="1000">{unit === "G" ? "kg" : "L"}</option>
          </select>
        )}
        <SubmitButton className="button small secondary" pendingText="…">
          Save
        </SubmitButton>
      </div>
      {state.error && <FormMessage state={state} />}
    </form>
  );
}

export function IngredientToggle({ id, name, isActive }: { id: number; name: string; isActive: boolean }) {
  const [state, formAction] = useActionState(toggleIngredientAction, initialFormState);
  return (
    <form
      action={formAction}
      onSubmit={(event) => {
        if (isActive && !window.confirm(`Stop tracking ${name}? Recipes stop using it and staff no longer see it.`)) {
          event.preventDefault();
        }
      }}
    >
      <input type="hidden" name="ingredientId" value={id} />
      <input type="hidden" name="activate" value={String(!isActive)} />
      <SubmitButton className="link-button small" pendingText="…">
        {isActive ? "Stop tracking" : "Track again"}
      </SubmitButton>
      {state.error && <FormMessage state={state} />}
    </form>
  );
}

type Line = { key: number; ingredientId: string; qtyPerUnit: string };

/** AD-05: what ONE unit of a size uses, e.g. a 1 kg cake = 250 g flour + 4 eggs. */
export function RecipeEditor({
  variantId,
  sizeName,
  ingredients,
  initial,
}: {
  variantId: number;
  sizeName: string;
  ingredients: { id: number; name: string; unit: IngredientUnit }[];
  initial: { ingredientId: number; qtyPerUnit: number }[];
}) {
  const [state, formAction] = useActionState(saveRecipeAction, initialFormState);
  const [lines, setLines] = useState<Line[]>(() =>
    initial.length
      ? initial.map((l, i) => ({ key: i, ingredientId: String(l.ingredientId), qtyPerUnit: String(l.qtyPerUnit) }))
      : [{ key: 0, ingredientId: "", qtyPerUnit: "" }],
  );
  const [nextKey, setNextKey] = useState(lines.length);
  // Rebuild the form after each reply so React's automatic form reset can't
  // show stale choices (the lines themselves live in state).
  const [seen, setSeen] = useState(state);
  const [round, setRound] = useState(0);
  if (seen !== state) {
    setSeen(state);
    setRound((r) => r + 1);
  }

  const update = (key: number, patch: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const filled = lines.filter((l) => l.ingredientId || l.qtyPerUnit);

  return (
    <form key={round} action={formAction} className="stack">
      <input type="hidden" name="variantId" value={variantId} />
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(filled.map((l) => ({ ingredientId: Number(l.ingredientId), qtyPerUnit: Number(l.qtyPerUnit) })))}
      />
      <ul className="recipe-lines">
        {lines.map((line, index) => {
          const unit = ingredients.find((i) => String(i.id) === line.ingredientId)?.unit;
          const taken = new Set(lines.filter((l) => l.key !== line.key).map((l) => l.ingredientId));
          return (
            <li key={line.key} className="recipe-line">
              <label className="visually-hidden" htmlFor={`ing-${line.key}`}>
                Ingredient {index + 1}
              </label>
              <select id={`ing-${line.key}`} value={line.ingredientId} onChange={(e) => update(line.key, { ingredientId: e.target.value })}>
                <option value="">Choose an ingredient</option>
                {ingredients.map((i) => (
                  <option key={i.id} value={i.id} disabled={taken.has(String(i.id))}>
                    {i.name}
                  </option>
                ))}
              </select>
              <div className="amount-input">
                <label className="visually-hidden" htmlFor={`qty-${line.key}`}>
                  Amount of ingredient {index + 1} per {sizeName}
                </label>
                <input
                  id={`qty-${line.key}`}
                  type="number"
                  min={1}
                  step={1}
                  inputMode="numeric"
                  value={line.qtyPerUnit}
                  onChange={(e) => update(line.key, { qtyPerUnit: e.target.value })}
                />
                <span className="amount-unit">{unit ? UNIT_LABEL[unit] : ""}</span>
              </div>
              <button
                type="button"
                className="link-button"
                onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
              >
                Remove
              </button>
            </li>
          );
        })}
      </ul>
      <div className="row">
        <button
          type="button"
          className="button small secondary"
          onClick={() => {
            setLines((all) => [...all, { key: nextKey, ingredientId: "", qtyPerUnit: "" }]);
            setNextKey((k) => k + 1);
          }}
        >
          Add an ingredient
        </button>
        <SubmitButton pendingText="Saving…">Save recipe</SubmitButton>
      </div>
      <FormMessage state={state} />
    </form>
  );
}
