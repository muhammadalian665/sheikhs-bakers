import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { ProductCard } from "@/components/ProductCard";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getCategories, getProducts } from "@/lib/data";
import { getBranchPreference, getSession } from "@/lib/session";
import type { Product } from "@/lib/types";

export const metadata: Metadata = { title: "Menu" };

type SearchParams = Promise<{ category?: string; q?: string }>;

export default function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <Suspense
      fallback={
        <div className="container featured">
          <LoadingBlock label="Loading the menu…" />
        </div>
      }
    >
      <Catalogue searchParams={searchParams} />
    </Suspense>
  );
}

async function Catalogue({ searchParams }: { searchParams: SearchParams }) {
  const { category, q } = await searchParams;
  const query = q?.trim().slice(0, 60) || undefined;

  const result = await attempt(async () => {
    const [branchId, session] = await Promise.all([getBranchPreference(), getSession()]);
    const [branches, categories, products] = await Promise.all([
      getBranches(),
      getCategories(),
      getProducts({ category, q: query, branchId }),
    ]);
    return { branchId, session, branches, categories, products };
  });
  if (!result.ok) {
    return (
      <div className="container featured">
        <ErrorBlock message={result.error} />
      </div>
    );
  }

  const { branchId, session, branches, categories, products } = result.data;
  const branch = branches.find((b) => b.id === branchId) ?? null;
  const activeCategory = categories.find((c) => c.slug === category);
  const canOrder = session?.user.role === "CUSTOMER";

  const link = (slug?: string) => {
    const params = new URLSearchParams();
    if (slug) params.set("category", slug);
    if (query) params.set("q", query);
    const s = params.toString();
    return `/products${s ? `?${s}` : ""}`;
  };

  // With no filter, show the menu the way a bakery prints it: by category.
  const grouped = !category && !query;
  const sections = grouped
    ? categories
        .map((c) => ({ category: c, items: products.filter((p) => p.category.id === c.id) }))
        .filter((s) => s.items.length > 0)
    : [];

  const grid = (items: Product[], inSection = false) => (
    <div className={`product-grid${inSection ? " three" : ""}`}>
      {items.map((product, index) => (
        <ProductCard
          key={product.id}
          product={product}
          branchId={branch?.id ?? null}
          canOrder={canOrder}
          preload={index < 4}
        />
      ))}
    </div>
  );

  return (
    <>
      <section className="menu-band">
        <div className="container">
          <span className="kicker">{branch ? `Today at ${branch.name}` : "Freshly made, just for you"}</span>
          <h1 className="product-title">{activeCategory?.name ?? "Our menu"}</h1>
          <p className="muted">
            {branch
              ? "Prices and availability are for your branch. Prices include tax."
              : "Choose your branch in the bar at the top to see what's available today."}
          </p>

          <div className="catalogue-tools">
            <form action="/products" className="search-form" role="search">
              {category && <input type="hidden" name="category" value={category} />}
              <label htmlFor="q" className="visually-hidden">
                Search the menu
              </label>
              <input
                id="q"
                name="q"
                type="search"
                placeholder="Search cakes, bread, pastries…"
                defaultValue={query}
                maxLength={60}
              />
              <button type="submit" className="button dark">
                Search
              </button>
            </form>
          </div>

          <nav className="category-list" aria-label="Categories">
            <Link href={link()} className={`category-tag${!category ? " active" : ""}`}>
              Everything
            </Link>
            {categories.map((c) => (
              <Link
                key={c.id}
                href={link(c.slug)}
                className={`category-tag${category === c.slug ? " active" : ""}`}
                aria-current={category === c.slug ? "page" : undefined}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        </div>
      </section>

      <div className="container featured">
        {query && (
          <p className="muted">
            {products.length} result{products.length === 1 ? "" : "s"} for “{query}”.{" "}
            <Link href={link(category)} className="text-link">
              Clear search
            </Link>
          </p>
        )}

        {products.length === 0 ? (
          <p className="empty">
            {query
              ? "Nothing matched your search. Try a different word, like “cake” or “bread”."
              : "Nothing in this category right now. Please check back soon."}
          </p>
        ) : grouped ? (
          sections.map((section) => (
            <section key={section.category.id} className="menu-section" aria-labelledby={`cat-${section.category.id}`}>
              <header className="menu-section-head">
                <h2 id={`cat-${section.category.id}`}>{section.category.name}</h2>
                <p className="muted small">
                  {section.items.length} item{section.items.length === 1 ? "" : "s"} ·{" "}
                  <Link href={link(section.category.slug)} className="text-link">
                    See all
                  </Link>
                </p>
              </header>
              {grid(section.items, true)}
            </section>
          ))
        ) : (
          grid(products)
        )}
      </div>
    </>
  );
}
