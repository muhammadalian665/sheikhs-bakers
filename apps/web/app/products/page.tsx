import Link from "next/link";
import { Suspense } from "react";
import type { Metadata } from "next";
import { BranchPicker } from "@/components/BranchPicker";
import { ProductCard } from "@/components/ProductCard";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getCategories, getProducts } from "@/lib/data";
import { getBranchPreference } from "@/lib/session";

export const metadata: Metadata = { title: "Menu" };

type SearchParams = Promise<{ category?: string; q?: string }>;

export default function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="FRESHLY MADE, JUST FOR YOU" title="Our menu.">
        <p className="muted">
          Choose your branch to see what&apos;s available today. Prices include tax.
        </p>
      </PageHeading>

      <Suspense fallback={<LoadingBlock label="Loading the menu…" />}>
        <Catalogue searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Catalogue({ searchParams }: { searchParams: SearchParams }) {
  const { category, q } = await searchParams;
  const query = q?.trim().slice(0, 60) || undefined;

  const result = await attempt(async () => {
    const branchId = await getBranchPreference();
    const [branches, categories, products] = await Promise.all([
      getBranches(),
      getCategories(),
      getProducts({ category, q: query, branchId }),
    ]);
    return { branchId, branches, categories, products };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { branchId, branches, categories, products } = result.data;
  const selectedBranch = branches.find((b) => b.id === branchId) ?? null;

  const link = (slug?: string) => {
    const params = new URLSearchParams();
    if (slug) params.set("category", slug);
    if (query) params.set("q", query);
    const s = params.toString();
    return `/products${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <div className="catalogue-tools">
        <BranchPicker branches={branches} selectedId={selectedBranch?.id ?? null} />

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
          <button type="submit" className="button">
            Search
          </button>
        </form>
      </div>

      {!selectedBranch && (
        <p className="notice">Choose a branch above to see availability and order.</p>
      )}

      <nav className="category-list" aria-label="Categories">
        <Link href={link()} className={`category-tag${!category ? " active" : ""}`}>
          All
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

      {query && (
        <p className="muted">
          {products.length} result{products.length === 1 ? "" : "s"} for “{query}”.{" "}
          <Link href={link(category)} className="text-link">
            Clear search
          </Link>
        </p>
      )}

      {products.length > 0 ? (
        <div className="product-grid">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} preload={index < 3} />
          ))}
        </div>
      ) : (
        <p className="empty">
          {query
            ? "Nothing matched your search. Try another word."
            : "Nothing in this category right now. Please check back soon."}
        </p>
      )}
    </>
  );
}
