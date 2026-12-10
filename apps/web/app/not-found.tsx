import Link from "next/link";

export default function NotFound() {
  return (
    <section className="container featured">
      <span className="eyebrow">PAGE NOT FOUND</span>
      <h1 className="product-title">This page has gone stale.</h1>
      <p className="muted">The link may be old or mistyped.</p>
      <Link href="/" className="button">
        Back to home
      </Link>
    </section>
  );
}
