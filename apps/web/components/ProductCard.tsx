import Image from "next/image";
import Link from "next/link";
import { canOptimizeImage, formatPaisa, productImage } from "@/lib/format";
import type { Product } from "@/lib/types";
import { QuickAdd } from "./QuickAdd";

/**
 * A product as a counter price tag: photo, name, then a perforated strip
 * with the price and the quickest next step.
 */
export function ProductCard({
  product,
  branchId = null,
  canOrder = false,
  preload = false,
}: {
  product: Product;
  /** The branch the customer is ordering from, if chosen. */
  branchId?: number | null;
  /** Signed in as a customer, so the card can add to the cart directly. */
  canOrder?: boolean;
  preload?: boolean;
}) {
  const href = `/products/${product.slug}`;
  const src = productImage(product.imageUrl, product.category.name);
  const soldOut = !!branchId && !product.available;
  const single = product.variants.length === 1 ? product.variants[0] : null;

  let action: React.ReactNode;
  if (soldOut) {
    action = <span className="muted small">Sold out today</span>;
  } else if (canOrder && branchId && single?.available && !product.isMadeToOrder) {
    action = <QuickAdd variantId={single.id} branchId={branchId} name={product.name} />;
  } else {
    // The whole card is already a link; this is a visual cue, not a second tab stop.
    action = (
      <Link href={href} className="button small secondary" tabIndex={-1} aria-hidden>
        {product.variants.length > 1 ? "Choose size" : "View"}
      </Link>
    );
  }

  return (
    <article className={`product-card${soldOut ? " unavailable" : ""}`}>
      <Link href={href} className="product-link">
        <div className="product-image">
          <Image
            src={src}
            alt={product.name}
            fill
            sizes="(max-width: 600px) 100vw, (max-width: 1100px) 33vw, 25vw"
            preload={preload}
            unoptimized={!canOptimizeImage(src)}
          />
          {soldOut && <span className="badge sold-out">Sold out</span>}
          {product.isMadeToOrder && !soldOut && <span className="badge">Made to order</span>}
        </div>
        <div className="product-info">
          <span className="kicker">{product.category.name}</span>
          <h3>{product.name}</h3>
          {product.description && <p>{product.description}</p>}
        </div>
      </Link>
      <div className="product-tag">
        <p className="price">
          {product.variants.length > 1 && <span className="price-from">from </span>}
          {formatPaisa(product.fromPricePaisa)}
        </p>
        {action}
      </div>
    </article>
  );
}
