import { UNIT_LABEL } from "@/lib/format";
import type { IngredientUnit } from "@/lib/types";

/**
 * A number plus its unit. Weights and volumes can be typed in kg or litres
 * (sent as `<name>Factor=1000`); the server turns them into g or ml.
 */
export function AmountInput({
  name,
  unit,
  label,
  defaultValue,
  defaultFactor,
  allowZero = false,
  id,
}: {
  name: string;
  unit: IngredientUnit;
  label: string;
  defaultValue?: string;
  defaultFactor?: string;
  allowZero?: boolean;
  id?: string;
}) {
  const inputId = id ?? `${name}-amount`;
  return (
    <div className="field">
      <label htmlFor={inputId}>{label}</label>
      <div className="amount-input">
        <input
          id={inputId}
          name={name}
          type="number"
          inputMode="decimal"
          min={allowZero ? 0 : 0.001}
          step="any"
          required
          defaultValue={defaultValue}
        />
        {unit === "PCS" ? (
          <span className="amount-unit">{UNIT_LABEL.PCS}</span>
        ) : (
          <select name={`${name}Factor`} defaultValue={defaultFactor ?? "1"} aria-label={`${label} unit`}>
            <option value="1">{UNIT_LABEL[unit]}</option>
            <option value="1000">{unit === "G" ? "kg" : "L"}</option>
          </select>
        )}
      </div>
    </div>
  );
}
