"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { errorMessage } from "@/lib/api";
import { authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { FormState } from "./state";

/** ST-02: move an order one step along the allowed path. */
export async function advanceOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff", STAFF_ROLES);
  const id = Number(formData.get("orderId"));
  const status = String(formData.get("status"));

  try {
    await authedApi(session, `/staff/orders/${id}/status`, { method: "PATCH", body: { status } }, "/staff");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return {};
}

/** ST-07: staff cancel with a mandatory reason. */
export async function staffCancelAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff", STAFF_ROLES);
  const id = Number(formData.get("orderId"));
  const reason = String(formData.get("reason") ?? "").trim();

  if (reason.length < 3) return { error: "Please give a reason for cancelling." };

  try {
    await authedApi(session, `/orders/${id}/cancel`, { method: "POST", body: { reason } }, "/staff");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Order cancelled." };
}

/** ST-03: switch an item on/off at this branch and set the counted stock. */
export async function updateBranchItemAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff/menu", STAFF_ROLES);
  const variantId = Number(formData.get("variantId"));
  const branchId = formData.get("branchId");
  const body: Record<string, unknown> = {};

  if (formData.has("isAvailable")) body.isAvailable = formData.get("isAvailable") === "true";
  if (formData.has("stockQty")) {
    const stock = Number(formData.get("stockQty"));
    if (!Number.isInteger(stock) || stock < 0) return { error: "Stock must be 0 or more." };
    body.stockQty = stock;
  }

  const query = branchId ? `?branchId=${branchId}` : "";
  try {
    await authedApi(session, `/staff/products/${variantId}${query}`, { method: "PATCH", body }, "/staff/menu");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** ST-05: an order taken by phone, WhatsApp or at the counter. */
export async function staffOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff/orders/new", STAFF_ROLES);
  const get = (key: string) => String(formData.get(key) ?? "").trim();
  const values = {
    source: get("source"),
    customerName: get("customerName"),
    customerPhone: get("customerPhone"),
    customerEmail: get("customerEmail"),
    fulfilment: get("fulfilment"),
    line1: get("line1"),
    area: get("area"),
    timing: get("timing"),
    scheduledFor: get("scheduledFor"),
    notes: get("notes"),
  };

  let items: { variantId: number; quantity: number }[];
  try {
    items = (JSON.parse(get("items") || "[]") as { variantId: unknown; quantity: unknown }[])
      .map((i) => ({ variantId: Number(i.variantId), quantity: Number(i.quantity) }))
      .filter((i) => i.quantity > 0);
  } catch {
    items = [];
  }
  if (items.length === 0) return { error: "Add at least one item.", values };
  if (values.source !== "WALK_IN" && !values.customerPhone) {
    return { error: "A phone number is needed so we can call the customer back.", values };
  }

  const body: Record<string, unknown> = {
    source: values.source,
    customerName: values.customerName,
    fulfilment: values.fulfilment,
    items,
  };
  if (values.customerPhone) body.customerPhone = values.customerPhone;
  if (values.customerEmail) body.customerEmail = values.customerEmail;
  if (values.fulfilment === "DELIVERY") {
    if (!values.line1 || !values.area) return { error: "Enter the delivery address and area.", values };
    body.address = { line1: values.line1, area: values.area };
  }
  if (values.timing === "SCHEDULED") {
    if (!values.scheduledFor) return { error: "Choose a date and time.", values };
    // datetime-local has no zone; the bakery runs on Karachi time (UTC+5)
    body.scheduledFor = new Date(`${values.scheduledFor}:00+05:00`).toISOString();
  }
  if (values.notes) body.notes = values.notes;

  const branchId = get("branchId");
  let order: { id: number };
  try {
    order = await authedApi<{ id: number }>(
      session,
      `/staff/orders${branchId ? `?branchId=${branchId}` : ""}`,
      { method: "POST", body, headers: { "Idempotency-Key": get("idempotencyKey") } },
      "/staff/orders/new",
    );
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  redirect(`/orders/${order.id}?entered=1`);
}
