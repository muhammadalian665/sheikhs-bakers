"use server";

import { refresh } from "next/cache";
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
