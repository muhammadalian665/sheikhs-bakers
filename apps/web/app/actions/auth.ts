"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { api, errorMessage } from "@/lib/api";
import {
  clearSession,
  getBranchPreference,
  saveBranchPreference,
  saveSession,
} from "@/lib/session";
import type { Cart, SessionUser } from "@/lib/types";
import type { FormState } from "./state";

interface LoginResponse {
  accessToken: string;
  user: SessionUser & { email: string };
}

/** Only same-site paths, so ?next= can't send users to another site. */
function safeNext(value: FormDataEntryValue | null, fallback: string): string {
  const next = typeof value === "string" ? value : "";
  return next.startsWith("/") && !next.startsWith("//") ? next : fallback;
}

function homeFor(user: SessionUser): string {
  if (user.role === "ADMIN" || user.role === "SUPER_DEV") return "/admin";
  if (user.role !== "CUSTOMER") return "/staff";
  return "/products";
}

async function startSession(email: string, password: string) {
  const res = await api<LoginResponse>("/auth/login", {
    method: "POST",
    body: { email, password },
  });
  const { id, name, role, branchId } = res.user;
  await saveSession({ token: res.accessToken, user: { id, name, role, branchId } });

  // The branch choice is a per-device cookie; on a new device, pick up the
  // branch the customer's cart already uses so the header and cart agree.
  if (role === "CUSTOMER" && !(await getBranchPreference())) {
    const cart = await api<Cart>("/cart", { token: res.accessToken }).catch(() => null);
    if (cart?.branch) await saveBranchPreference(cart.branch.id);
  }
  return res.user;
}

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  let user: SessionUser;
  try {
    user = await startSession(email, password);
  } catch (error) {
    return { error: errorMessage(error), values: { email } };
  }
  // The header and every signed-in page change with the session
  revalidatePath("/", "layout");
  redirect(safeNext(formData.get("next"), homeFor(user)));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const values = {
    name: String(formData.get("name") ?? ""),
    email: String(formData.get("email") ?? ""),
    phone: String(formData.get("phone") ?? ""),
  };
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirmPassword") ?? "");

  if (password !== confirm) {
    return { error: "The two passwords don't match.", values };
  }

  try {
    await api("/auth/register", { method: "POST", body: { ...values, password } });
    await startSession(values.email, password);
  } catch (error) {
    return { error: errorMessage(error), values };
  }
  revalidatePath("/", "layout");
  redirect(safeNext(formData.get("next"), "/products"));
}

export async function logoutAction() {
  await clearSession();
  revalidatePath("/", "layout");
  redirect("/");
}
