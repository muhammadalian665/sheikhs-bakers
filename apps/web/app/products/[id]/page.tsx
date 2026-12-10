import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getProduct } from "@/lib/data";
import { canOptimizeImage, formatHours, formatPaisa, productImage } from "@/lib/format";
import { getBranchPreference, getSession } from "@/lib/session";
import { AddToCartForm } from "./AddToCartForm";

type Params = Promise<{ id: string }>;

export default function ProductDetailsPage({ params }: { params: Params }) {
  return (
    <section className="container featured">
      <Suspense fallback={<LoadingBlock label="Loading product…" />}>
        <ProductDetails params={params} />
      </Suspense>
    </section>
  );
}

async function ProductDetails({ params }: { params: Params }) {
  const { id } = await params;

  const result = await attempt(async () => {
    const [branchId, session] = await Promise.all([getBranchPreference(), getSession()]);
    const [product, branches] = await Promise.all([getProduct(id, branchId), getBranches()]);
    return { product, branches, branchId, session };
  });

  if (!result.ok) {
    if (result.status === 404 || result.status === 400) notFound();
    return <ErrorBlock message={result.error} />;
  }

  const { product, branches, branchId, session } = result.data;
  const branch = branches.find((b) => b.id === branchId) ?? null;
  const image = productImage(product.imageUrl, product.category.name);
  const leadHours = Math.ceil(product.leadTimeMinutes / 60);
  const cheapestDelivery = branch?.deliveryZones.length
    ? Math.min(...branch.deliveryZones.map((z) => z.feePaisa))
    : null;

  return (
    <>
      <nav className="breadcrumb" aria-label="Breadcrumb">
        <Link href="/products">Menu</Link>
        <span aria-hidden>/</span>
        <Link href={`/products?category=${product.category.slug}`}>{product.category.name}</Link>
      </nav>

      <div className="product-detail">
        <div className="product-detail-image">
          <Image
            src={image}
            alt={product.name}
            fill
            sizes="(max-width: 900px) 100vw, 55vw"
            preload
            unoptimized={!canOptimizeImage(image)}
          />
        </div>

        <div className="stack">
          <span className="kicker">{product.category.name}</span>
          <h1 className="product-title">{product.name}</h1>
          {product.description && <p className="muted">{product.description}</p>}

          <AddToCartForm
            variants={product.variants}
            branchId={branch?.id ?? null}
            returnTo={`/products/${product.slug}`}
            signedIn={!!session}
            isCustomer={session?.user.role === "CUSTOMER"}
          />

          <ul className="fact-list">
            {branch && (
              <li>
                <span>Availability</span>
                <span>{product.available ? `Available at ${branch.name}` : `Sold out at ${branch.name} today`}</span>
              </li>
            )}
            {product.isMadeToOrder && (
              <li>
                <span>Made to order</span>
                <span>Schedule at least {leadHours} hour{leadHours === 1 ? "" : "s"} ahead</span>
              </li>
            )}
            <li>
              <span>Delivery</span>
              <span>
                {cheapestDelivery !== null
                  ? `From ${formatPaisa(cheapestDelivery)}, depending on your area`
                  : branch
                    ? "Pickup only from this branch"
                    : "Fee depends on your area"}
              </span>
            </li>
            {branch && (
              <li>
                <span>Pickup</span>
                <span>
                  {branch.name} · {formatHours(branch.opensAt, branch.closesAt)}
                </span>
              </li>
            )}
            <li>
              <span>Payment</span>
              <span>Cash on delivery or at pickup</span>
            </li>
          </ul>
        </div>
      </div>
    </>
  );
}
