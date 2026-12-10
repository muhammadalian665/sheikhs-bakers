"use server";

import { refresh, revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorMessage } from "@/lib/api";
import {
  authedApi,
  getSession,
  requireSession,
  saveBranchPreference,
} from "@/lib/session";
import type { Order } from "@/lib/types";
import type { FormState } from "./state";

function int(value: FormDataEntryValue | null): number {
  const n = Number(value);
  return Number.isInteger(n) ? n : 0;
}

/** CU-03: choose the branch whose availability and prices apply. */
export async function chooseBranchAction(formData: FormData) {
  const branchId = int(formData.get("branchId"));
  if (branchId <= 0) return;

  await saveBranchPreference(branchId);

  const session = await getSession();
  if (session?.user.role === "CUSTOMER") {
    try {
      await authedApi(session, "/cart/branch", { method: "PUT", body: { branchId } });
    } catch {
      // The preference cookie is still saved; the cart page shows any problem.
    }
  }
  revalidatePath("/", "layout");
  refresh();
}

/** CU-06: add a size of a product to the cart. */
export async function addToCartAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const path = String(formData.get("returnTo") ?? "/products");
  const session = await requireSession(path);
  if (session.user.role !== "CUSTOMER") {
    return { error: "Staff accounts can't place online orders. Please use a customer account." };
  }

  const branchId = int(formData.get("branchId"));
  const variantId = int(formData.get("variantId"));
  const quantity = int(formData.get("quantity")) || 1;

  try {
    if (branchId > 0) {
      await saveBranchPreference(branchId);
      await authedApi(session, "/cart/branch", { method: "PUT", body: { branchId } }, path);
    }
    await authedApi(session, "/cart/items", { method: "POST", body: { variantId, quantity } }, path);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  revalidatePath("/cart");
  revalidatePath("/checkout");
  refresh();
  return { success: "Added to your cart." };
}

export async function updateCartItemAction(formData: FormData) {
  const session = await requireSession("/cart", ["CUSTOMER"]);
  const variantId = int(formData.get("variantId"));
  const quantity = int(formData.get("quantity"));

  if (quantity <= 0) {
    await authedApi(session, `/cart/items/${variantId}`, { method: "DELETE" }, "/cart").catch(() => null);
  } else {
    await authedApi(
      session,
      `/cart/items/${variantId}`,
      { method: "PATCH", body: { quantity: Math.min(quantity, 20) } },
      "/cart",
    ).catch(() => null);
  }
  refresh();
}

export async function removeCartItemAction(formData: FormData) {
  const session = await requireSession("/cart", ["CUSTOMER"]);
  const variantId = int(formData.get("variantId"));
  await authedApi(session, `/cart/items/${variantId}`, { method: "DELETE" }, "/cart").catch(() => null);
  refresh();
}

/**
 * CU-07/CU-08: place a cash-on-delivery order. The idempotency key is
 * created when the checkout page renders, so a double-tap or a retried
 * submit returns the same order instead of a second one (BR-11).
 */
export async function checkoutAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/checkout", ["CUSTOMER"]);
  const fulfilment = String(formData.get("fulfilment"));
  const scheduledLocal = String(formData.get("scheduledFor") ?? "");
  const values = {
    fulfilment,
    addressId: String(formData.get("addressId") ?? ""),
    scheduledFor: scheduledLocal,
    notes: String(formData.get("notes") ?? ""),
  };

  const body: Record<string, unknown> = { fulfilment };
  if (fulfilment === "DELIVERY") {
    if (!values.addressId) return { error: "Please choose a delivery address.", values };
    body.addressId = Number(values.addressId);
  }
  if (formData.get("timing") === "SCHEDULED") {
    if (!scheduledLocal) return { error: "Please choose a date and time.", values };
    // <input type="datetime-local"> has no zone; the bakery runs on Karachi time (UTC+5)
    body.scheduledFor = new Date(`${scheduledLocal}:00+05:00`).toISOString();
  }
  if (values.notes.trim()) body.notes = values.notes.trim();

  let order: Order;
  try {
    order = await authedApi<Order>(
      session,
      "/orders",
      {
        method: "POST",
        body,
        headers: { "Idempotency-Key": String(formData.get("idempotencyKey")) },
      },
      "/checkout",
    );
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  // The cart is now empty and the order list has a new entry
  revalidatePath("/cart");
  revalidatePath("/orders");
  redirect(`/orders/${order.id}?placed=1`);
}

/** CU-12 / BR-03: customers may cancel until the order is being prepared. */
export async function cancelOrderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = int(formData.get("orderId"));
  const session = await requireSession(`/orders/${id}`);
  const reason = String(formData.get("reason") ?? "").trim();

  try {
    await authedApi(
      session,
      `/orders/${id}/cancel`,
      { method: "POST", body: reason ? { reason } : {} },
      `/orders/${id}`,
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Order cancelled." };
}

/** CU-11: rebuild the cart from a past order. */
export async function reorderAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const id = int(formData.get("orderId"));
  const session = await requireSession(`/orders/${id}`, ["CUSTOMER"]);

  let skipped: string[];
  try {
    const result = await authedApi<{ skipped: string[] }>(
      session,
      `/orders/${id}/reorder`,
      { method: "POST" },
      `/orders/${id}`,
    );
    skipped = result.skipped;
  } catch (error) {
    return { error: errorMessage(error) };
  }

  revalidatePath("/cart");
  if (skipped.length > 0) {
    redirect(`/cart?skipped=${encodeURIComponent(skipped.join(", "))}`);
  }
  redirect("/cart");
}

/** CU-05: address book. */
export async function createAddressAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/account", ["CUSTOMER"]);
  const values = {
    label: String(formData.get("label") ?? "").trim(),
    line1: String(formData.get("line1") ?? "").trim(),
    area: String(formData.get("area") ?? "").trim(),
    city: "Lahore",
  };

  try {
    await authedApi(
      session,
      "/me/addresses",
      { method: "POST", body: { ...values, isDefault: formData.get("isDefault") === "on" } },
      "/account",
    );
  } catch (error) {
    return { error: errorMessage(error), values };
  }

  revalidatePath("/checkout");
  const returnTo = String(formData.get("returnTo") ?? "");
  if (returnTo === "/checkout") redirect("/checkout");
  refresh();
  return { success: "Address saved." };
}

export async function deleteAddressAction(formData: FormData) {
  const session = await requireSession("/account", ["CUSTOMER"]);
  const id = int(formData.get("addressId"));
  await authedApi(session, `/me/addresses/${id}`, { method: "DELETE" }, "/account").catch(() => null);
  refresh();
}

export async function makeDefaultAddressAction(formData: FormData) {
  const session = await requireSession("/account", ["CUSTOMER"]);
  const id = int(formData.get("addressId"));
  await authedApi(
    session,
    `/me/addresses/${id}`,
    { method: "PATCH", body: { isDefault: true } },
    "/account",
  ).catch(() => null);
  refresh();
}

export async function updateProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/account");
  const values = {
    name: String(formData.get("name") ?? "").trim(),
    phone: String(formData.get("phone") ?? "").trim(),
  };
  try {
    await authedApi(session, "/auth/profile", { method: "PATCH", body: values }, "/account");
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  refresh();
  return { success: "Profile updated." };
}
