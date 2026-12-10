import Link from "next/link";

export default function ProductNotFound() {
  return (
    <section className="container featured">
      <span className="eyebrow">Not on the menu</span>
      <h1 className="product-title">We couldn&apos;t find that item.</h1>
      <p className="muted">It may have been removed from the menu.</p>
      <Link href="/products" className="button">
        Browse the menu
      </Link>
    </section>
  );
}
