"use server";

import { refresh } from "next/cache";
import { errorMessage } from "@/lib/api";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { FormState } from "./state";

function text(formData: FormData, key: string): string {
  return String(formData.get(key) ?? "").trim();
}

/** Rupees typed by the admin → integer paisa (BR-10). */
function toPaisa(value: string): number | null {
  if (!value) return null;
  const rupees = Number(value);
  return Number.isFinite(rupees) && rupees > 0 ? Math.round(rupees * 100) : NaN;
}

export async function createCategoryAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const name = text(formData, "name");
  const sortOrder = Number(text(formData, "sortOrder") || "0");

  try {
    await authedApi(session, "/categories", { method: "POST", body: { name, sortOrder } }, "/admin/menu");
  } catch (error) {
    return { error: errorMessage(error), values: { name } };
  }
  refresh();
  return { success: `Category "${name}" added.` };
}

export async function toggleCategoryAction(formData: FormData) {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const id = Number(formData.get("categoryId"));
  const activate = formData.get("activate") === "true";
  await authedApi(
    session,
    `/categories/${id}`,
    activate ? { method: "PATCH", body: { isActive: true } } : { method: "DELETE" },
    "/admin/menu",
  ).catch(() => null);
  refresh();
}

/** AD-01: add a product with up to three sizes. */
export async function createProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const values = {
    name: text(formData, "name"),
    description: text(formData, "description"),
    imageUrl: text(formData, "imageUrl"),
    categoryId: text(formData, "categoryId"),
    leadTimeHours: text(formData, "leadTimeHours"),
  };

  const variants: { label: string; pricePaisa: number }[] = [];
  for (const n of [1, 2, 3]) {
    const label = text(formData, `size${n}`);
    const price = toPaisa(text(formData, `price${n}`));
    if (!label && price === null) continue;
    if (!label || price === null || Number.isNaN(price)) {
      return { error: `Size ${n} needs both a name and a price in rupees.`, values };
    }
    variants.push({ label, pricePaisa: price });
  }
  if (variants.length === 0) return { error: "Add at least one size with a price.", values };

  const isMadeToOrder = formData.get("isMadeToOrder") === "on";
  const body: Record<string, unknown> = {
    name: values.name,
    categoryId: Number(values.categoryId),
    isMadeToOrder,
    variants,
  };
  if (values.description) body.description = values.description;
  if (values.imageUrl) body.imageUrl = values.imageUrl;
  if (isMadeToOrder) body.leadTimeMinutes = Math.round(Number(values.leadTimeHours || "24") * 60);

  try {
    await authedApi(session, "/products", { method: "POST", body }, "/admin/menu");
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  refresh();
  return { success: `"${values.name}" added. Branch staff can now set its stock.` };
}

export async function toggleProductAction(formData: FormData) {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const id = Number(formData.get("productId"));
  const activate = formData.get("activate") === "true";
  await authedApi(
    session,
    `/products/${id}`,
    activate ? { method: "PATCH", body: { isActive: true } } : { method: "DELETE" },
    "/admin/menu",
  ).catch(() => null);
  refresh();
}

/** AD-01: change a size's base price. */
export async function updateVariantPriceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const productId = Number(formData.get("productId"));
  const variantId = Number(formData.get("variantId"));
  const price = toPaisa(text(formData, "price"));
  if (price === null || Number.isNaN(price)) return { error: "Enter a price in rupees." };

  try {
    await authedApi(
      session,
      `/products/${productId}/variants/${variantId}`,
      { method: "PATCH", body: { pricePaisa: price } },
      "/admin/menu",
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** AD-02: branch contact details and hours. */
export async function updateBranchAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/branches", ADMIN_ROLES);
  const id = Number(formData.get("branchId"));
  const body: Record<string, unknown> = {
    name: text(formData, "name"),
    address: text(formData, "address"),
  };
  const phone = text(formData, "phone");
  const opensAt = text(formData, "opensAt");
  const closesAt = text(formData, "closesAt");
  if (phone) body.phone = phone;
  if (opensAt) body.opensAt = opensAt;
  if (closesAt) body.closesAt = closesAt;
  if (formData.has("isActive")) body.isActive = formData.get("isActive") === "true";

  try {
    await authedApi(session, `/admin/branches/${id}`, { method: "PATCH", body }, "/admin/branches");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Branch saved." };
}

/** AD-02 / BR-09: delivery areas and fees. */
export async function createZoneAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/branches", ADMIN_ROLES);
  const branchId = Number(formData.get("branchId"));
  const fee = toPaisa(text(formData, "fee")) ?? 0;
  const minOrder = toPaisa(text(formData, "minOrder"));
  if (Number.isNaN(fee) || Number.isNaN(minOrder)) return { error: "Fees must be amounts in rupees." };

  const body: Record<string, unknown> = {
    name: text(formData, "name"),
    feePaisa: fee,
    estMinutes: Number(text(formData, "estMinutes") || "45"),
  };
  if (minOrder !== null) body.minOrderPaisa = minOrder;

  try {
    await authedApi(session, `/admin/branches/${branchId}/zones`, { method: "POST", body }, "/admin/branches");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Delivery area added." };
}

export async function toggleZoneAction(formData: FormData) {
  const session = await requireSession("/admin/branches", ADMIN_ROLES);
  const branchId = Number(formData.get("branchId"));
  const zoneId = Number(formData.get("zoneId"));
  await authedApi(
    session,
    `/admin/branches/${branchId}/zones/${zoneId}`,
    { method: "PATCH", body: { isActive: formData.get("activate") === "true" } },
    "/admin/branches",
  ).catch(() => null);
  refresh();
}

/** AD-03: invite a staff member; they set their own password from the email. */
export async function createStaffAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/staff", ADMIN_ROLES);
  const values = {
    name: text(formData, "name"),
    email: text(formData, "email"),
    phone: text(formData, "phone"),
    role: text(formData, "role"),
    branchId: text(formData, "branchId"),
  };
  const body: Record<string, unknown> = { name: values.name, email: values.email, role: values.role };
  if (values.phone) body.phone = values.phone;
  if (values.role !== "ADMIN") body.branchId = Number(values.branchId);

  try {
    await authedApi(session, "/admin/users", { method: "POST", body }, "/admin/staff");
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  refresh();
  return { success: `Invitation sent to ${values.email}. They choose their own password from the email.` };
}

/** AD-03: change role/branch, or deactivate and reactivate. */
export async function updateStaffAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/staff", ADMIN_ROLES);
  const id = Number(formData.get("userId"));
  const body: Record<string, unknown> = {};
  if (formData.has("role")) body.role = text(formData, "role");
  if (formData.has("branchId") && text(formData, "branchId")) body.branchId = Number(text(formData, "branchId"));
  if (formData.has("isActive")) body.isActive = formData.get("isActive") === "true";

  try {
    await authedApi(session, `/admin/users/${id}`, { method: "PATCH", body }, "/admin/staff");
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** AD-03: email a staff member a link to set a new password. */
export async function sendStaffResetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/staff", ADMIN_ROLES);
  const id = Number(formData.get("userId"));
  try {
    const res = await authedApi<{ message: string }>(session, `/admin/users/${id}/reset-password`, { method: "POST" }, "/admin/staff");
    return { success: res.message };
  } catch (error) {
    return { error: errorMessage(error) };
  }
}

// ───────── AD-01: edit an existing product ─────────

/** Name, description, photo, category and made-to-order settings. */
export async function updateProductAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const id = Number(formData.get("productId"));
  const isMadeToOrder = formData.get("isMadeToOrder") === "on";
  const hours = Number(text(formData, "leadTimeHours") || "24");
  if (isMadeToOrder && (!Number.isFinite(hours) || hours < 1 || hours > 168)) {
    return { error: "Notice must be between 1 and 168 hours." };
  }
  const imageUrl = text(formData, "imageUrl");
  const body: Record<string, unknown> = {
    name: text(formData, "name"),
    description: text(formData, "description"),
    categoryId: Number(text(formData, "categoryId")),
    isMadeToOrder,
    leadTimeMinutes: isMadeToOrder ? Math.round(hours * 60) : 60,
  };
  // An empty photo field keeps the current photo (the API has no "remove" value)
  if (imageUrl) body.imageUrl = imageUrl;

  try {
    await authedApi(session, `/products/${id}`, { method: "PATCH", body }, `/admin/menu/${id}`);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Details saved." };
}

/** Adds a size; it is listed at every branch with zero stock. */
export async function addSizeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const productId = Number(formData.get("productId"));
  const label = text(formData, "label");
  const price = toPaisa(text(formData, "price"));
  if (!label) return { error: "Give the size a name, e.g. 2 lb.", values: { label, price: text(formData, "price") } };
  if (price === null || Number.isNaN(price)) return { error: "Enter a price in rupees.", values: { label, price: text(formData, "price") } };

  try {
    await authedApi(
      session,
      `/products/${productId}/variants`,
      { method: "POST", body: { label, pricePaisa: price, sortOrder: Number(text(formData, "sortOrder") || "0") } },
      `/admin/menu/${productId}`,
    );
  } catch (error) {
    return { error: errorMessage(error), values: { label, price: text(formData, "price") } };
  }
  refresh();
  return { success: `Size "${label}" added at every branch. Staff set its stock on their availability page.` };
}

/** Renames a size and/or changes its base price, or hides/shows it. */
export async function updateSizeAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const productId = Number(formData.get("productId"));
  const variantId = Number(formData.get("variantId"));
  const body: Record<string, unknown> = {};
  if (formData.has("isActive")) body.isActive = formData.get("isActive") === "true";
  if (formData.has("label")) {
    const label = text(formData, "label");
    if (!label) return { error: "A size needs a name." };
    body.label = label;
  }
  if (formData.has("price")) {
    const price = toPaisa(text(formData, "price"));
    if (price === null || Number.isNaN(price)) return { error: "Enter a price in rupees." };
    body.pricePaisa = price;
  }

  try {
    await authedApi(session, `/products/${productId}/variants/${variantId}`, { method: "PATCH", body }, `/admin/menu/${productId}`);
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: "Saved" };
}

/** BR-07: a different price at one branch; empty goes back to the base price. */
export async function setBranchPriceAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const productId = Number(formData.get("productId"));
  const variantId = Number(formData.get("variantId"));
  const branchId = Number(formData.get("branchId"));
  const raw = text(formData, "price");
  const price = raw ? toPaisa(raw) : null;
  if (Number.isNaN(price)) return { error: "Enter a price in rupees, or leave it empty." };

  try {
    await authedApi(
      session,
      `/staff/products/${variantId}?branchId=${branchId}`,
      { method: "PATCH", body: { priceOverridePaisa: price } },
      `/admin/menu/${productId}`,
    );
  } catch (error) {
    return { error: errorMessage(error) };
  }
  refresh();
  return { success: price === null ? "Uses base price" : "Saved" };
}
