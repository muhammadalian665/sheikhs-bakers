"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { checkoutAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { formatPaisa } from "@/lib/format";
import type { Address, CartItem, DeliveryZone } from "@/lib/types";

interface Props {
  idempotencyKey: string;
  items: CartItem[];
  subtotalPaisa: number;
  branchName: string;
  addresses: Address[];
  zones: DeliveryZone[];
  needsSchedule: boolean;
  leadHours: number;
  minScheduleLocal: string;
  maxScheduleLocal: string;
}

/** CU-07: one-screen checkout. Delivery or pickup, address, when, notes; pay by COD. */
export function CheckoutForm(props: Props) {
  const [state, formAction] = useActionState(checkoutAction, initialFormState);
  const [fulfilment, setFulfilment] = useState(state.values?.fulfilment ?? "DELIVERY");
  const [timing, setTiming] = useState(props.needsSchedule ? "SCHEDULED" : "ASAP");

  const defaultAddress = props.addresses.find((a) => a.isDefault) ?? props.addresses[0];
  const [addressId, setAddressId] = useState(
    state.values?.addressId || (defaultAddress ? String(defaultAddress.id) : ""),
  );

  // Next keeps visited pages mounted, so the remembered choice can be stale
  // (e.g. the customer just added their first address): fall back to the default.
  const address = props.addresses.find((a) => String(a.id) === addressId) ?? defaultAddress;
  const zone = address
    ? props.zones.find((z) => z.name.toLowerCase() === address.area.trim().toLowerCase())
    : undefined;

  const isDelivery = fulfilment === "DELIVERY";
  const fee = isDelivery && zone ? zone.feePaisa : 0;
  const belowMinimum = isDelivery && zone ? props.subtotalPaisa < zone.minOrderPaisa : false;
  const outOfArea = isDelivery && !!address && !zone;
  const cheapestFee = props.zones.length ? Math.min(...props.zones.map((z) => z.feePaisa)) : null;
  const scheduled = props.needsSchedule || timing === "SCHEDULED";

  return (
    <form action={formAction} className="checkout-layout">
      <input type="hidden" name="idempotencyKey" value={props.idempotencyKey} />
      <input type="hidden" name="timing" value={scheduled ? "SCHEDULED" : "ASAP"} />

      <div className="stack gap-lg">
        <fieldset className="option-group">
          <legend>How would you like it?</legend>
          <div className="option-grid">
            <label className="option-card">
              <input
                type="radio"
                name="fulfilment"
                value="DELIVERY"
                checked={isDelivery}
                onChange={() => setFulfilment("DELIVERY")}
                disabled={props.zones.length === 0}
              />
              <span className="option-title">Delivery</span>
              <span className="option-text">
                {props.zones.length === 0
                  ? `${props.branchName} doesn't deliver yet`
                  : `To your door, from ${formatPaisa(cheapestFee!)} depending on your area`}
              </span>
            </label>
            <label className="option-card">
              <input
                type="radio"
                name="fulfilment"
                value="PICKUP"
                checked={!isDelivery}
                onChange={() => setFulfilment("PICKUP")}
              />
              <span className="option-title">Pickup</span>
              <span className="option-text">Collect from {props.branchName}, free</span>
            </label>
          </div>
        </fieldset>

        {isDelivery && (
          <fieldset className="option-group">
            <legend>Deliver to</legend>
            {props.addresses.length === 0 ? (
              <p className="notice">
                You have no saved addresses yet.{" "}
                <Link href="/account?returnTo=/checkout#addresses" className="text-link">
                  Add an address
                </Link>
              </p>
            ) : (
              <div className="option-grid">
                {props.addresses.map((a) => (
                  <label key={a.id} className="option-card">
                    <input
                      type="radio"
                      name="addressId"
                      value={a.id}
                      checked={address?.id === a.id}
                      onChange={() => setAddressId(String(a.id))}
                    />
                    <span className="option-title">{a.label}</span>
                    <span className="option-text">
                      {a.line1}, {a.area}
                    </span>
                  </label>
                ))}
              </div>
            )}
            {props.addresses.length > 0 && (
              <Link href="/account?returnTo=/checkout#addresses" className="text-link small">
                Add another address
              </Link>
            )}
            {outOfArea && (
              <p className="notice error">
                {props.branchName} doesn&apos;t deliver to {address!.area}. It delivers to{" "}
                {props.zones.map((z) => z.name).join(", ")}. You can choose pickup instead.
              </p>
            )}
            {belowMinimum && zone && (
              <p className="notice error">
                The minimum order for delivery to {zone.name} is {formatPaisa(zone.minOrderPaisa)}.
              </p>
            )}
          </fieldset>
        )}

        <fieldset className="option-group">
          <legend>When?</legend>
          {props.needsSchedule ? (
            <p className="notice">
              Your cart has made-to-order items, so please choose a time at least {props.leadHours} hours from now.
            </p>
          ) : (
            <div className="option-grid">
              <label className="option-card">
                <input type="radio" name="when" checked={timing === "ASAP"} onChange={() => setTiming("ASAP")} />
                <span className="option-title">As soon as possible</span>
                <span className="option-text">{isDelivery ? "We'll send it when it's ready" : "We'll have it ready for you"}</span>
              </label>
              <label className="option-card">
                <input type="radio" name="when" checked={timing === "SCHEDULED"} onChange={() => setTiming("SCHEDULED")} />
                <span className="option-title">Schedule for later</span>
                <span className="option-text">Any time up to 7 days ahead</span>
              </label>
            </div>
          )}
          {scheduled && (
            <label className="field">
              <span>Date and time (Pakistan time)</span>
              <input
                type="datetime-local"
                name="scheduledFor"
                required
                min={props.minScheduleLocal}
                max={props.maxScheduleLocal}
                defaultValue={state.values?.scheduledFor}
              />
            </label>
          )}
        </fieldset>

        <label className="field">
          <span>Notes for the bakery (optional)</span>
          <textarea
            name="notes"
            maxLength={300}
            rows={3}
            placeholder="Message on the cake, gate number, landmarks…"
            defaultValue={state.values?.notes}
          />
        </label>
      </div>

      <aside className="summary-card">
        <h2>Your order</h2>
        <p className="muted small">
          From {props.branchName} ·{" "}
          <Link href="/cart" className="text-link">
            Edit cart
          </Link>
        </p>
        <ul className="summary-items">
          {props.items.map((item) => (
            <li key={item.variantId}>
              <span>
                {item.quantity} × {item.name} <span className="muted">({item.label})</span>
              </span>
              <span className="nowrap">{formatPaisa(item.lineTotalPaisa)}</span>
            </li>
          ))}
        </ul>
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatPaisa(props.subtotalPaisa)}</dd>
          </div>
          <div>
            <dt>{isDelivery ? `Delivery${zone ? ` to ${zone.name}` : ""}` : "Pickup"}</dt>
            <dd>{isDelivery ? (zone ? formatPaisa(fee) : "—") : "Free"}</dd>
          </div>
          <div className="total">
            <dt>Total</dt>
            <dd>{formatPaisa(props.subtotalPaisa + fee)}</dd>
          </div>
        </dl>
        <p className="muted small">Pay in cash {isDelivery ? "when your order arrives" : "when you collect"}.</p>
        <FormMessage state={state} />
        <SubmitButton
          className="button full big"
          pendingText="Placing your order…"
          disabled={isDelivery && (!address || outOfArea || belowMinimum)}
        >
          Place order · {formatPaisa(props.subtotalPaisa + fee)}
        </SubmitButton>
      </aside>
    </form>
  );
}
