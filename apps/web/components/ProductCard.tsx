import Image from "next/image";
import Link from "next/link";
import { canOptimizeImage, formatPaisa, productImage } from "@/lib/format";
import type { Product } from "@/lib/types";

export function ProductCard({ product, preload = false }: { product: Product; preload?: boolean }) {
  const multipleSizes = product.variants.length > 1;
  const src = productImage(product.imageUrl);

  return (
    <article className="product-card">
      <Link href={`/products/${product.slug}`} className="product-link">
        <div className="product-image">
          <Image
            src={src}
            alt={product.name}
            fill
            sizes="(max-width: 640px) 100vw, (max-width: 900px) 50vw, 33vw"
            preload={preload}
            unoptimized={!canOptimizeImage(src)}
          />
          {!product.available && <span className="badge sold-out">Sold out</span>}
          {product.isMadeToOrder && product.available && (
            <span className="badge">Made to order</span>
          )}
        </div>
        <div className="product-info">
          <span className="eyebrow">{product.category.name.toUpperCase()}</span>
          <h3>{product.name}</h3>
          {product.description && <p>{product.description}</p>}
          <p className="catalog-price">
            {multipleSizes ? "From " : ""}
            {formatPaisa(product.fromPricePaisa)}
          </p>
        </div>
      </Link>
    </article>
  );
}
