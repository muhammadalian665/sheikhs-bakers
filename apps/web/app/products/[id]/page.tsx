import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BranchPicker } from "@/components/BranchPicker";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getProduct } from "@/lib/data";
import { canOptimizeImage, productImage } from "@/lib/format";
import { getBranchPreference, getSession } from "@/lib/session";
import { AddToCartForm } from "./AddToCartForm";

type Params = Promise<{ id: string }>;

export default function ProductDetailsPage({ params }: { params: Params }) {
  return (
    <section className="container featured">
      <Link href="/products" className="eyebrow">
        ← BACK TO THE MENU
      </Link>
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
  const selectedBranch = branches.find((b) => b.id === branchId) ?? null;
  const image = productImage(product.imageUrl);
  const leadHours = Math.ceil(product.leadTimeMinutes / 60);

  return (
    <div className="product-detail">
      <div className="product-detail-image">
        <Image
          src={image}
          alt={product.name}
          fill
          sizes="(max-width: 900px) 100vw, 50vw"
          preload
          unoptimized={!canOptimizeImage(image)}
        />
      </div>

      <div className="stack">
        <span className="eyebrow">{product.category.name.toUpperCase()}</span>
        <h1 className="product-title">{product.name}</h1>
        {product.description && <p className="muted">{product.description}</p>}
        {product.isMadeToOrder && (
          <p className="notice">
            Made to order: please schedule at least {leadHours} hour{leadHours === 1 ? "" : "s"} ahead.
          </p>
        )}

        <BranchPicker branches={branches} selectedId={selectedBranch?.id ?? null} />

        {selectedBranch && !product.available && (
          <p className="notice error">Not available at {selectedBranch.name} right now.</p>
        )}

        <AddToCartForm
          variants={product.variants}
          branchId={selectedBranch?.id ?? null}
          returnTo={`/products/${product.slug}`}
          signedIn={!!session}
        />
      </div>
    </div>
  );
}
