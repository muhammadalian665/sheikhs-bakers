"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { checkoutAction } from "@/app/actions/shop";
import { initialFormState } from "@/app/actions/state";
import { FormMessage, SubmitButton } from "@/components/forms";
import { formatPaisa } from "@/lib/format";
import type { Address, DeliveryZone } from "@/lib/types";

interface Props {
  idempotencyKey: string;
  subtotalPaisa: number;
  branchName: string;
  addresses: Address[];
  zones: DeliveryZone[];
  needsSchedule: boolean;
  leadHours: number;
  minScheduleLocal: string;
  maxScheduleLocal: string;
}

/** CU-07: delivery or pickup, address, ASAP or scheduled, notes. Pay by COD. */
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

  return (
    <form action={formAction} className="checkout-layout">
      <input type="hidden" name="idempotencyKey" value={props.idempotencyKey} />
      <input type="hidden" name="timing" value={timing} />

      <div className="stack">
        <fieldset className="choice-group">
          <legend>How would you like it?</legend>
          {(["DELIVERY", "PICKUP"] as const).map((option) => (
            <label key={option} className="choice">
              <input
                type="radio"
                name="fulfilment"
                value={option}
                checked={fulfilment === option}
                onChange={() => setFulfilment(option)}
              />
              {option === "DELIVERY" ? "Delivery" : `Pickup from ${props.branchName}`}
            </label>
          ))}
        </fieldset>

        {isDelivery && (
          <fieldset className="choice-group">
            <legend>Deliver to</legend>
            {props.addresses.length === 0 ? (
              <p className="notice">
                You have no saved addresses.{" "}
                <Link href="/account?returnTo=/checkout#addresses" className="text-link">
                  Add an address
                </Link>
              </p>
            ) : (
              <>
                {props.addresses.map((a) => (
                  <label key={a.id} className="choice">
                    <input
                      type="radio"
                      name="addressId"
                      value={a.id}
                      checked={address?.id === a.id}
                      onChange={() => setAddressId(String(a.id))}
                    />
                    <span>
                      <strong>{a.label}</strong> — {a.line1}, {a.area}
                    </span>
                  </label>
                ))}
                <Link href="/account?returnTo=/checkout#addresses" className="text-link small">
                  + Add another address
                </Link>
              </>
            )}
            {outOfArea && (
              <p className="notice error">
                {props.branchName} doesn&apos;t deliver to {address!.area}. Delivery areas:{" "}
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

        <fieldset className="choice-group">
          <legend>When?</legend>
          {props.needsSchedule ? (
            <p className="muted small">
              Your cart has made-to-order items, so please choose a time at least {props.leadHours}{" "}
              hours from now.
            </p>
          ) : (
            <label className="choice">
              <input
                type="radio"
                checked={timing === "ASAP"}
                onChange={() => setTiming("ASAP")}
              />
              As soon as possible
            </label>
          )}
          {!props.needsSchedule && (
            <label className="choice">
              <input
                type="radio"
                checked={timing === "SCHEDULED"}
                onChange={() => setTiming("SCHEDULED")}
              />
              Schedule for later (up to 7 days)
            </label>
          )}
          {timing === "SCHEDULED" && (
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
        <h2>Order total</h2>
        <dl>
          <div>
            <dt>Subtotal</dt>
            <dd>{formatPaisa(props.subtotalPaisa)}</dd>
          </div>
          <div>
            <dt>Delivery</dt>
            <dd>{isDelivery ? (zone ? formatPaisa(fee) : "—") : "Free (pickup)"}</dd>
          </div>
          <div className="total">
            <dt>Total</dt>
            <dd>{formatPaisa(props.subtotalPaisa + fee)}</dd>
          </div>
        </dl>
        <p className="muted small">Payment: cash on delivery / at pickup.</p>
        <FormMessage state={state} />
        <SubmitButton
          className="button full"
          pendingText="Placing order…"
          disabled={isDelivery && (!address || outOfArea || belowMinimum)}
        >
          Place order
        </SubmitButton>
      </aside>
    </form>
  );
}
