import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatPaisa } from "@/lib/format";
import { ADMIN_ROLES, authedApi, requireSession } from "@/lib/session";
import type { AdminProductDetail, Category } from "@/lib/types";
import { AddSizeForm, BranchPriceForm, ProductDetailsForm, SizeRow } from "./EditForms";

export const metadata: Metadata = { title: "Edit product" };

type Params = Promise<{ id: string }>;

export default function EditProductPage({ params }: { params: Params }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading product…" />}>
        <EditProduct params={params} />
      </Suspense>
    </section>
  );
}

async function EditProduct({ params }: { params: Params }) {
  const { id } = await params;
  const session = await requireSession(`/admin/menu/${id}`, ADMIN_ROLES);
  const result = await attempt(() =>
    Promise.all([
      authedApi<AdminProductDetail>(session, `/admin/products/${Number(id)}`, {}, `/admin/menu/${id}`),
      authedApi<Category[]>(session, "/admin/categories", {}, `/admin/menu/${id}`),
      getBranches(),
    ]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [product, categories, branches] = result.data;
  const activeSizes = product.variants.filter((v) => v.isActive);

  return (
    <>
      <p className="breadcrumb">
        <Link href="/admin/menu" className="text-link">
          Menu
        </Link>{" "}
        / {product.name}
      </p>
      <PageHeading eyebrow={product.category.name} title={product.name}>
        <p className="muted small">
          {product.isActive ? (
            <>
              On the menu ·{" "}
              <Link href={`/products/${product.slug}`} className="text-link">
                see it as a customer
              </Link>
            </>
          ) : (
            "Deactivated: not shown to customers. Reactivate it from the menu list."
          )}
        </p>
      </PageHeading>

      <div className="stack gap-lg">
        <div className="panel stack">
          <h2 className="section-title">Details</h2>
          <ProductDetailsForm product={product} categories={categories} />
        </div>

        <div className="panel stack">
          <h2 className="section-title">Sizes and base prices</h2>
          <p className="muted small">
            The base price applies at every branch unless a branch has its own price below. Hiding a
            size removes it from the menu but keeps it in past orders.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Size and base price</th>
                  <th scope="col">On the menu</th>
                </tr>
              </thead>
              <tbody>
                {product.variants.map((size) => (
                  <SizeRow key={size.id} productId={product.id} size={size} />
                ))}
              </tbody>
            </table>
          </div>
          <AddSizeForm
            productId={product.id}
            nextSort={Math.max(0, ...product.variants.map((v) => v.sortOrder)) + 1}
          />
        </div>

        {activeSizes.length > 0 && branches.length > 0 && (
          <div className="panel stack">
            <h2 className="section-title">Price at each branch</h2>
            <p className="muted small">
              Leave a box empty to use the base price. Branch staff cannot change prices.
            </p>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Size</th>
                    {branches.map((b) => (
                      <th key={b.id} scope="col">
                        {b.name}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {activeSizes.map((size) => (
                    <tr key={size.id}>
                      <th scope="row">
                        {size.label}
                        <span className="muted small block">Base {formatPaisa(size.pricePaisa)}</span>
                      </th>
                      {branches.map((b) => {
                        const row = size.branchProducts.find((r) => r.branchId === b.id);
                        return (
                          <td key={b.id}>
                            {row ? (
                              <BranchPriceForm
                                productId={product.id}
                                variantId={size.id}
                                branchId={b.id}
                                branchName={b.name}
                                sizeLabel={size.label}
                                basePaisa={size.pricePaisa}
                                overridePaisa={row.priceOverridePaisa}
                              />
                            ) : (
                              <span className="muted small">Not sold here</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
