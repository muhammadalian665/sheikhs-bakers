/** Public catalogue reads used by several pages. */
import { api } from "./api";
import type { Branch, Category, Product } from "./types";

export function getBranches() {
  return api<Branch[]>("/branches");
}

export function getCategories() {
  return api<Category[]>("/categories");
}

export function getProducts(params: { category?: string; q?: string; branchId?: number | null }) {
  const search = new URLSearchParams();
  if (params.category) search.set("category", params.category);
  if (params.q) search.set("q", params.q);
  if (params.branchId) search.set("branchId", String(params.branchId));
  const query = search.toString();
  return api<Product[]>(`/products${query ? `?${query}` : ""}`);
}

export function getProduct(idOrSlug: string, branchId?: number | null) {
  const query = branchId ? `?branchId=${branchId}` : "";
  return api<Product>(`/products/${encodeURIComponent(idOrSlug)}${query}`);
}
