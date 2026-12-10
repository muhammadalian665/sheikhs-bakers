"use client";

import Link from "next/link";

/** Last-resort error page, so a failure never shows a blank screen. */
export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="container featured">
      <span className="eyebrow">Something went wrong</span>
      <h1 className="product-title">Sorry, that didn&apos;t work.</h1>
      <p className="muted">Please try again. If it keeps happening, call your nearest branch.</p>
      <div className="row">
        <button type="button" className="button" onClick={reset}>
          Try again
        </button>
        <Link href="/" className="button secondary">
          Home
        </Link>
      </div>
    </section>
  );
}
