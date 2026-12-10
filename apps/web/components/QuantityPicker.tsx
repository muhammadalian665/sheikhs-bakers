"use client";

import { useState } from "react";

/** − n + control that submits as a normal form field. */
export function QuantityPicker({
  name = "quantity",
  min = 1,
  max = 20,
  initial = 1,
  label = "Quantity",
}: {
  name?: string;
  min?: number;
  max?: number;
  initial?: number;
  label?: string;
}) {
  const [value, setValue] = useState(initial);

  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => setValue((v) => Math.max(min, v - 1))} disabled={value <= min} aria-label="One less">
        −
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => setValue((v) => Math.min(max, v + 1))} disabled={value >= max} aria-label="One more">
        +
      </button>
      <input type="hidden" name={name} value={value} />
    </div>
  );
}
