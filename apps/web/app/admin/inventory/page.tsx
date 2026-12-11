import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatQty } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { AdminProduct, Ingredient, Recipe } from "@/lib/types";
import { AddIngredientForm, IngredientAlertForm, IngredientToggle, RecipeEditor } from "./InventoryForms";

export const metadata: Metadata = { title: "Inventory" };

type SearchParams = Promise<{ variant?: string }>;

export default function AdminInventoryPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="Admin" title="Ingredients and recipes">
        <p className="muted small">
          Set what each item uses and when you want an email. When an order starts preparing, its
          ingredients come off that branch&apos;s stock. You get one email a day per item that runs low.
        </p>
      </PageHeading>
      <Suspense fallback={<LoadingBlock label="Loading inventory…" />}>
        <Inventory searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Inventory({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/admin/inventory", ADMIN_ROLES);
  const variantId = Number((await searchParams).variant) || null;

  const result = await attempt(async () => {
    const [ingredients, branches, products] = await Promise.all([
      authedApi<Ingredient[]>(session, "/admin/inventory/ingredients", {}, "/admin/inventory"),
      getBranches(),
      authedApi<AdminProduct[]>(session, "/admin/products", {}, "/admin/inventory"),
    ]);
    const recipe = variantId
      ? await authedApi<Recipe>(session, `/admin/inventory/recipes/${variantId}`, {}, "/admin/inventory")
      : null;
    return { ingredients, branches, products, recipe };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const { ingredients, branches, products, recipe } = result.data;
  const active = ingredients.filter((i) => i.isActive);
  const sizes = products
    .filter((p) => p.isActive)
    .flatMap((p) => p.variants.filter((v) => v.isActive).map((v) => ({ id: v.id, name: `${p.name} (${v.label})` })))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="stack gap-lg">
      <div className="panel stack">
        <h2 className="section-title">Add an ingredient</h2>
        <AddIngredientForm />
      </div>

      <div className="stack">
        <h2 className="section-title">Stock and alert levels</h2>
        <p className="muted small">
          Each branch shows what it has now and the amount at which you get an email (0 = no email).
          Staff record deliveries and counts on their{" "}
          {branches.map((b, i) => (
            <span key={b.id}>
              {i > 0 && (i === branches.length - 1 ? " or " : ", ")}
              <Link href={`/staff/stock?branchId=${b.id}`} className="text-link">
                {b.name}
              </Link>
            </span>
          ))}{" "}
          stock page. Alert levels for ready items are on the{" "}
          <Link href="/staff/menu" className="text-link">
            availability page
          </Link>
          .
        </p>
        {ingredients.length === 0 ? (
          <p className="empty">No ingredients yet. Add flour, sugar, eggs and so on above.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Ingredient</th>
                  {branches.map((b) => (
                    <th key={b.id} scope="col">
                      {b.name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ingredients.map((ing) => (
                  <tr key={ing.id} className={ing.isActive ? "" : "row-off"}>
                    <th scope="row">
                      {ing.name}
                      <span className="muted small block">
                        {ing.unit === "G" ? "By weight" : ing.unit === "ML" ? "By volume" : "By count"}
                      </span>
                      <IngredientToggle id={ing.id} name={ing.name} isActive={ing.isActive} />
                    </th>
                    {branches.map((b) => {
                      const row = ing.stock.find((s) => s.branchId === b.id);
                      const qty = row?.qty ?? 0;
                      const threshold = row?.lowThreshold ?? 0;
                      const low = threshold > 0 && qty <= threshold;
                      return (
                        <td key={b.id}>
                          <strong className={low ? "short-note" : ""}>{formatQty(qty, ing.unit)}</strong>
                          {low && <span className="badge inline low">Low</span>}
                          {ing.isActive && (
                            <>
                              <span className="muted small block">Email me at</span>
                              <IngredientAlertForm
                                ingredientId={ing.id}
                                ingredientName={ing.name}
                                branchId={b.id}
                                branchName={b.name}
                                unit={ing.unit}
                                current={threshold}
                              />
                            </>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel stack">
        <h2 className="section-title">Recipes</h2>
        <p className="muted small">
          Choose a size and list what one of it uses. Made-to-order cakes and ready items can both have recipes.
        </p>
        <form method="get" className="row align-end">
          <label className="field grow">
            <span>Item and size</span>
            <select name="variant" defaultValue={variantId ?? ""} required>
              <option value="" disabled>
                Choose an item
              </option>
              {sizes.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="button secondary">
            Open recipe
          </button>
        </form>

        {recipe &&
          (active.length === 0 ? (
            <p className="notice">Add ingredients first, then come back to build the recipe.</p>
          ) : (
            <div className="stack">
              <h3>
                One {recipe.product.name} ({recipe.label}) uses:
              </h3>
              <RecipeEditor
                key={recipe.id}
                variantId={recipe.id}
                sizeName={`${recipe.product.name} (${recipe.label})`}
                ingredients={active.map((i) => ({ id: i.id, name: i.name, unit: i.unit }))}
                initial={recipe.recipe.map((r) => ({ ingredientId: r.ingredientId, qtyPerUnit: r.qtyPerUnit }))}
              />
            </div>
          ))}
      </div>
    </div>
  );
}
