"use client";

import { useActionState, useState } from "react";
import { staffOrderAction } from "@/app/actions/staff";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { formatPaisa } from "@/lib/format";
import type { BranchStockRow, DeliveryZone } from "@/lib/types";

const SOURCES = [
  { value: "PHONE", title: "Phone call", hint: "Customer rang the shop" },
  { value: "WHATSAPP", title: "WhatsApp", hint: "Message or voice note" },
  { value: "WALK_IN", title: "Walk-in", hint: "At the counter" },
] as const;

/** ST-05: staff type in an order taken by phone, WhatsApp or at the counter. */
export function NewOrderForm({
  items,
  zones,
  branchId,
  idempotencyKey,
}: {
  items: BranchStockRow[];
  zones: DeliveryZone[];
  branchId: number | null;
  idempotencyKey: string;
}) {
  const [state, formAction] = useActionState(staffOrderAction, initialFormState);
  const v = state.values ?? {};
  const [source, setSource] = useState(v.source || "PHONE");
  const [fulfilment, setFulfilment] = useState(v.fulfilment || "PICKUP");
  const [timing, setTiming] = useState(v.timing || "ASAP");
  const [area, setArea] = useState(v.area ?? "");
  const [qty, setQty] = useState<Record<number, number>>({});
  const [search, setSearch] = useState("");

  // After an error React resets the form; rebuild it from the values sent back
  const [seen, setSeen] = useState(state);
  const [round, setRound] = useState(0);
  if (seen !== state) {
    setSeen(state);
    setRound((r) => r + 1);
    setSource(v.source || "PHONE");
    setFulfilment(v.fulfilment || "PICKUP");
    setTiming(v.timing || "ASAP");
    setArea(v.area ?? "");
  }

  const sellable = items.filter((i) => i.isAvailable && (i.isMadeToOrder || i.stockQty > 0));
  const q = search.trim().toLowerCase();
  const shown = q ? sellable.filter((i) => `${i.productName} ${i.label} ${i.categoryName}`.toLowerCase().includes(q)) : sellable;

  const priceOf = (i: BranchStockRow) => i.priceOverridePaisa ?? i.basePricePaisa;
  const chosen = sellable.filter((i) => (qty[i.variantId] ?? 0) > 0);
  const subtotal = chosen.reduce((sum, i) => sum + priceOf(i) * qty[i.variantId], 0);
  const zone = fulfilment === "DELIVERY" ? zones.find((z) => z.name === area) : undefined;
  const belowMinimum = zone ? subtotal < zone.minOrderPaisa : false;
  const needsTime = chosen.some((i) => i.isMadeToOrder);

  const change = (row: BranchStockRow, next: number) => {
    const max = row.isMadeToOrder ? 50 : Math.min(50, row.stockQty);
    setQty((all) => ({ ...all, [row.variantId]: Math.max(0, Math.min(max, next)) }));
  };

  return (
    <form key={round} action={formAction} className="new-order-layout">
      <input type="hidden" name="idempotencyKey" value={idempotencyKey} />
      {branchId && <input type="hidden" name="branchId" value={branchId} />}
      <input
        type="hidden"
        name="items"
        value={JSON.stringify(chosen.map((i) => ({ variantId: i.variantId, quantity: qty[i.variantId] })))}
      />

      <div className="stack gap-lg">
        <fieldset className="size-options">
          <legend>How did the order come in?</legend>
          {SOURCES.map((s) => (
            <label key={s.value} className="size-option">
              <input type="radio" name="source" value={s.value} defaultChecked={source === s.value} onChange={() => setSource(s.value)} />
              <span>{s.title}</span>
              <span>{s.hint}</span>
            </label>
          ))}
        </fieldset>

        <div className="panel stack">
          <h2 className="section-title">Customer</h2>
          <div className="row align-end">
            <label className="field grow">
              <span>Name</span>
              <input name="customerName" required minLength={2} maxLength={80} defaultValue={v.customerName} autoComplete="off" />
            </label>
            <label className="field grow">
              <span>Mobile {source === "WALK_IN" ? "(optional)" : ""}</span>
              <input
                name="customerPhone"
                type="tel"
                inputMode="tel"
                placeholder="03XX XXXXXXX"
                required={source !== "WALK_IN"}
                defaultValue={v.customerPhone}
                autoComplete="off"
              />
            </label>
          </div>
          <label className="field">
            <span>Email for the confirmation (optional)</span>
            <input name="customerEmail" type="email" maxLength={120} defaultValue={v.customerEmail} autoComplete="off" />
          </label>
        </div>

        <div className="panel stack">
          <div className="row between">
            <h2 className="section-title">Items</h2>
            <label className="field search-items">
              <span className="visually-hidden">Find an item</span>
              <input type="search" placeholder="Find an item…" value={search} onChange={(e) => setSearch(e.target.value)} />
            </label>
          </div>
          {sellable.length === 0 ? (
            <p className="empty">Nothing is available at this branch right now.</p>
          ) : (
            <ul className="pick-list">
              {shown.map((row) => {
                const n = qty[row.variantId] ?? 0;
                const max = row.isMadeToOrder ? 50 : Math.min(50, row.stockQty);
                return (
                  <li key={row.variantId} className={n > 0 ? "picked" : ""}>
                    <div>
                      <strong>{row.productName}</strong> <span className="muted">({row.label})</span>
                      <span className="muted small block">
                        {formatPaisa(priceOf(row))} ·{" "}
                        {row.isMadeToOrder ? "made to order" : `${row.stockQty} in stock`}
                      </span>
                    </div>
                    <div className="stepper" role="group" aria-label={`Quantity of ${row.productName} (${row.label})`}>
                      <button type="button" onClick={() => change(row, n - 1)} disabled={n === 0} aria-label="One less">
                        −
                      </button>
                      <output aria-live="polite">{n}</output>
                      <button type="button" onClick={() => change(row, n + 1)} disabled={n >= max} aria-label="One more">
                        +
                      </button>
                    </div>
                  </li>
                );
              })}
              {shown.length === 0 && <li className="muted">No items match “{search}”.</li>}
            </ul>
          )}
        </div>
      </div>

      <aside className="summary-card stack">
        <h2 className="section-title">Order</h2>
        <fieldset className="choice-group plain">
          <legend className="visually-hidden">Pickup or delivery</legend>
          <label className="choice">
            <input type="radio" name="fulfilment" value="PICKUP" defaultChecked={fulfilment === "PICKUP"} onChange={() => setFulfilment("PICKUP")} />
            Pickup from the shop
          </label>
          <label className="choice">
            <input
              type="radio"
              name="fulfilment"
              value="DELIVERY"
              defaultChecked={fulfilment === "DELIVERY"}
              onChange={() => setFulfilment("DELIVERY")}
              disabled={zones.length === 0}
            />
            Delivery{zones.length === 0 ? " (this branch has no delivery areas)" : ""}
          </label>
        </fieldset>

        {fulfilment === "DELIVERY" && (
          <>
            <label className="field">
              <span>Area</span>
              <select name="area" required defaultValue={area} onChange={(e) => setArea(e.target.value)}>
                <option value="" disabled>
                  Choose the area
                </option>
                {zones.map((z) => (
                  <option key={z.id} value={z.name}>
                    {z.name} · fee {formatPaisa(z.feePaisa)}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>House and street</span>
              <input name="line1" required minLength={5} maxLength={200} defaultValue={v.line1} autoComplete="off" />
            </label>
          </>
        )}

        <fieldset className="choice-group plain">
          <legend className="visually-hidden">When</legend>
          <label className="choice">
            <input type="radio" name="timing" value="ASAP" defaultChecked={timing === "ASAP"} onChange={() => setTiming("ASAP")} />
            As soon as possible
          </label>
          <label className="choice">
            <input type="radio" name="timing" value="SCHEDULED" defaultChecked={timing === "SCHEDULED"} onChange={() => setTiming("SCHEDULED")} />
            For a later time
          </label>
        </fieldset>
        {timing === "SCHEDULED" && (
          <label className="field">
            <span>Date and time</span>
            <input type="datetime-local" name="scheduledFor" required defaultValue={v.scheduledFor} />
          </label>
        )}
        {needsTime && timing === "ASAP" && (
          <p className="notice small">Made-to-order items need notice: choose a later time.</p>
        )}

        <label className="field">
          <span>Note for the kitchen (optional)</span>
          <textarea name="notes" rows={2} maxLength={300} defaultValue={v.notes} />
        </label>

        <dl className="receipt-totals">
          {chosen.map((i) => (
            <div key={i.variantId}>
              <dt>
                {qty[i.variantId]} × {i.productName} ({i.label})
              </dt>
              <dd>{formatPaisa(priceOf(i) * qty[i.variantId])}</dd>
            </div>
          ))}
          {zone && (
            <div>
              <dt>Delivery to {zone.name}</dt>
              <dd>{formatPaisa(zone.feePaisa)}</dd>
            </div>
          )}
          <div className="total">
            <dt>Total (cash)</dt>
            <dd>{formatPaisa(subtotal + (zone?.feePaisa ?? 0))}</dd>
          </div>
        </dl>
        {belowMinimum && zone && (
          <p className="notice error small">Minimum for delivery to {zone.name} is {formatPaisa(zone.minOrderPaisa)}.</p>
        )}

        <FormMessage state={state} />
        <SubmitButton className="button full big" pendingText="Placing order…" disabled={chosen.length === 0}>
          Place order
        </SubmitButton>
      </aside>
    </form>
  );
}
