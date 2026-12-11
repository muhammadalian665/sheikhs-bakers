import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { toggleCategoryAction, toggleProductAction } from "@/app/actions/admin";
import { SubmitButton } from "@/components/forms";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { AdminProduct, Category } from "@/lib/types";
import { CategoryForm, ProductForm, VariantPriceForm } from "../AdminForms";

export const metadata: Metadata = { title: "Menu management" };

export default function AdminMenuPage() {
  return (
    <section className="container featured">
      <PageHeading eyebrow="Admin" title="Menu">
        <p className="muted small">
          New items are listed at every branch with zero stock; branch staff set today&apos;s stock
          on their <Link href="/staff/menu" className="text-link">availability page</Link>.
          Deactivated items disappear from the menu but stay in past orders.
        </p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock label="Loading menu…" />}>
        <Menu />
      </Suspense>
    </section>
  );
}

async function Menu() {
  const session = await requireSession("/admin/menu", ADMIN_ROLES);
  const result = await attempt(() =>
    Promise.all([
      authedApi<(Category & { _count: { products: number } })[]>(session, "/admin/categories", {}, "/admin/menu"),
      authedApi<AdminProduct[]>(session, "/admin/products", {}, "/admin/menu"),
    ]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [categories, products] = result.data;

  return (
    <div className="stack gap-lg">
      <div className="account-grid">
        <div className="panel stack">
          <h2 className="section-title">Add a product</h2>
          <ProductForm categories={categories} />
        </div>
        <div className="panel stack">
          <h2 className="section-title">Categories</h2>
          <ul className="address-list">
            {categories.map((c) => (
              <li key={c.id}>
                <div>
                  <strong>{c.name}</strong>
                  {!c.isActive && <span className="badge sold-out inline">Hidden</span>}
                  <p className="muted small">
                    {c._count.products} product{c._count.products === 1 ? "" : "s"} · order {c.sortOrder}
                  </p>
                </div>
                <form action={toggleCategoryAction}>
                  <input type="hidden" name="categoryId" value={c.id} />
                  <input type="hidden" name="activate" value={String(!c.isActive)} />
                  <SubmitButton className="link-button" pendingText="…">
                    {c.isActive ? "Hide" : "Show"}
                  </SubmitButton>
                </form>
              </li>
            ))}
          </ul>
          <h3 className="section-subtitle">Add a category</h3>
          <CategoryForm />
        </div>
      </div>

      <div className="panel">
        <h2 className="section-title">Products</h2>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Product</th>
                <th scope="col">Sizes and prices (Rs.)</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={p.isActive ? "" : "row-off"}>
                  <td>
                    <strong>{p.name}</strong>
                    <span className="muted small block">
                      {p.category.name}
                      {p.isMadeToOrder ? ` · made to order (${Math.round(p.leadTimeMinutes / 60)} h notice)` : ""}
                    </span>
                    <span className="row compact">
                      <Link href={`/admin/menu/${p.id}`} className="text-link small">
                        Edit details, sizes and branch prices
                      </Link>
                      {p.isActive && (
                        <Link href={`/products/${p.slug}`} className="text-link small">
                          View
                        </Link>
                      )}
                    </span>
                  </td>
                  <td>
                    {p.variants.map((v) => (
                      <VariantPriceForm
                        key={v.id}
                        productId={p.id}
                        variantId={v.id}
                        pricePaisa={v.pricePaisa}
                        label={v.label}
                      />
                    ))}
                  </td>
                  <td>
                    <form action={toggleProductAction}>
                      <input type="hidden" name="productId" value={p.id} />
                      <input type="hidden" name="activate" value={String(!p.isActive)} />
                      <SubmitButton className={`button small ${p.isActive ? "secondary" : ""}`} pendingText="…">
                        {p.isActive ? "Deactivate" : "Reactivate"}
                      </SubmitButton>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
