"use server";

import { refresh } from "next/cache";
import { errorMessage } from "@/lib/api";
import { ADMIN_ROLES, authedApi, requireSession, STAFF_ROLES } from "@/lib/session";
import type { FormState } from "./state";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/**
 * An amount typed in g/ml/pcs, or in kg/L when the form's unit picker says
 * so (factor 1000). Returns whole base units, or null when it isn't valid.
 */
function amount(formData: FormData, key: string, allowZero = false): number | null {
  const raw = text(formData, key);
  if (!raw) return null;
  const factor = text(formData, `${key}Factor`) === "1000" ? 1000 : 1;
  const value = Math.round(Number(raw) * factor);
  if (!Number.isFinite(value) || value < 0 || (!allowZero && value === 0)) return null;
  return value;
}

// ───────── Admin: ingredients, alert levels, recipes (AD-05) ─────────

export async function createIngredientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/inventory", ADMIN_ROLES);
  const values = { name: text(formData, "name"), unit: text(formData, "unit") };
  try {
    await authedApi(session, "/admin/inventory/ingredients", { method: "POST", body: values }, "/admin/inventory");
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  refresh();
  return { success: `${values.name} added. Each branch starts at zero until stock is received.` };
}

export async function toggleIngredientAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/inventory", ADMIN_ROLES);
  const id = Number(formData.get("ingredientId"));
  try {
    await authedApi(
      session,
      `/admin/inventory/ingredients/${id}`,
      { method: "PATCH", body: { isActive: formData.get("activate") === "true" } },
      "/admin/inventory",
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return {};
}

/** SY-02: the amount at which the owner is emailed, per branch. 0 switches alerts off. */
export async function setIngredientAlertAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/inventory", ADMIN_ROLES);
  const ingredientId = Number(formData.get("ingredientId"));
  const branchId = Number(formData.get("branchId"));
  const lowThreshold = text(formData, "lowThreshold") === "" ? 0 : amount(formData, "lowThreshold", true);
  if (lowThreshold === null) return { error: "Enter 0 or more." };
  try {
    await authedApi(
      session,
      `/admin/inventory/ingredients/${ingredientId}/branches/${branchId}`,
      { method: "PUT", body: { lowThreshold } },
      "/admin/inventory",
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** SY-02: alert level for a ready-made product at one branch. */
export async function setProductAlertAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff/menu", ADMIN_ROLES);
  const variantId = Number(formData.get("variantId"));
  const branchId = Number(formData.get("branchId"));
  const lowThreshold = Number(text(formData, "lowThreshold") || "0");
  if (!Number.isInteger(lowThreshold) || lowThreshold < 0) return { error: "Enter 0 or more." };
  try {
    await authedApi(
      session,
      `/staff/products/${variantId}?branchId=${branchId}`,
      { method: "PATCH", body: { lowThreshold } },
      "/staff/menu",
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** AD-05: what one unit of a size uses. The form sends the rows as JSON. */
export async function saveRecipeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/inventory", ADMIN_ROLES);
  const variantId = Number(formData.get("variantId"));
  let items: { ingredientId: number; qtyPerUnit: number }[];
  try {
    const parsed = JSON.parse(text(formData, "items") || "[]") as { ingredientId: unknown; qtyPerUnit: unknown }[];
    items = parsed.map((i) => ({ ingredientId: Number(i.ingredientId), qtyPerUnit: Math.round(Number(i.qtyPerUnit)) }));
  } catch {
    return { error: "Could not read the recipe. Please try again." };
  }
  if (items.some((i) => !Number.isInteger(i.ingredientId) || i.ingredientId < 1)) {
    return { error: "Choose an ingredient on every line, or remove the empty line." };
  }
  if (items.some((i) => !Number.isFinite(i.qtyPerUnit) || i.qtyPerUnit < 1)) {
    return { error: "Every amount must be at least 1." };
  }
  try {
    await authedApi(session, `/admin/inventory/recipes/${variantId}`, { method: "PUT", body: { items } }, "/admin/inventory");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: items.length ? "Recipe saved. It is used from the next order that starts preparing." : "Recipe cleared." };
}

// ───────── Staff: record stock (ST-06) ─────────

const KIND_DONE: Record<string, string> = {
  RECEIVED: "Delivery recorded",
  USED: "Use recorded",
  WASTED: "Waste recorded",
  COUNTED: "Count saved",
};

export async function recordMovementAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/staff/stock", STAFF_ROLES);
  const kind = text(formData, "kind");
  const values = {
    ingredientId: text(formData, "ingredientId"),
    kind,
    qty: text(formData, "qty"),
    qtyFactor: text(formData, "qtyFactor"),
    note: text(formData, "note"),
  };
  if (!values.ingredientId) return { error: "Choose an ingredient.", values };
  const qty = amount(formData, "qty", kind === "COUNTED");
  if (qty === null) return { error: kind === "COUNTED" ? "Enter the amount you counted (0 or more)." : "Enter an amount above 0.", values };
  if (kind === "WASTED" && !values.note) return { error: "Please say why it was wasted.", values };

  const branchId = text(formData, "branchId");
  const query = branchId ? `?branchId=${branchId}` : "";
  try {
    await authedApi(
      session,
      `/staff/inventory/movements${query}`,
      { method: "POST", body: { ingredientId: Number(values.ingredientId), kind, qty, note: values.note || undefined } },
      "/staff/stock",
    );
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  refresh();
  // Keep the same choice selected for the next entry; amount and note start empty
  return {
    success: `${KIND_DONE[kind] ?? "Saved"}.`,
    values: { kind, ingredientId: values.ingredientId, qtyFactor: values.qtyFactor },
  };
}
