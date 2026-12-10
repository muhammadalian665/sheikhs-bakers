import Link from "next/link";
import { Suspense } from "react";
import { ProductCard } from "@/components/ProductCard";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getProducts } from "@/lib/data";
import { formatHours, formatPaisa } from "@/lib/format";
import { getBranchPreference } from "@/lib/session";

export default function Home() {
  return (
    <>
      <section className="container hero">
        <div className="hero-copy">
          <span className="eyebrow">GOOD FOOD. GOOD MOMENTS.</span>

          <h1>
            A little joy,
            <br />
            <em>freshly baked.</em>
          </h1>

          <p className="hero-description">
            From celebration cakes to everyday favourites, order something freshly made from
            your nearest branch, for delivery or pickup.
          </p>

          <Link href="/products" className="primary-button">
            ORDER NOW →
          </Link>

          <p className="hero-note">
            Johar Town · DHA · Model Town · Cash on delivery
          </p>
        </div>

        <div className="hero-image" role="img" aria-label="Fresh artisan bread from the bakery" />
      </section>

      <section className="container featured" id="collection">
        <div className="section-heading">
          <div>
            <span className="eyebrow">A FEW CUSTOMER FAVOURITES</span>
            <h2>Something for every occasion.</h2>
          </div>

          <Link href="/products" className="text-link">
            See the full menu →
          </Link>
        </div>

        <Suspense fallback={<LoadingBlock label="Loading favourites…" />}>
          <Favourites />
        </Suspense>
      </section>

      <section className="container story" id="story">
        <div>
          <span className="eyebrow">A BAKERY WITH HEART</span>
          <h2>
            Good baking
            <br />
            brings people together.
          </h2>
        </div>

        <div>
          <p>
            Some moments call for cake. Some mornings call for fresh bread. And some days simply
            need a little something sweet.
          </p>

          <p>
            At Sheikh&apos;s Bakers, we believe good baking belongs in everyday life as much as it
            does in life&apos;s biggest celebrations.
          </p>

          <Link href="#branches" className="text-link">
            Find your nearest branch →
          </Link>
        </div>
      </section>

      <section className="container featured" id="branches">
        <div className="section-heading">
          <div>
            <span className="eyebrow">VISIT OR ORDER FROM</span>
            <h2>Our branches.</h2>
          </div>
        </div>
        <Suspense fallback={<LoadingBlock label="Loading branches…" />}>
          <Branches />
        </Suspense>
      </section>
    </>
  );
}

async function Favourites() {
  const result = await attempt(async () => {
    const branchId = await getBranchPreference();
    return getProducts({ branchId });
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const shown = result.data.filter((p) => p.available).slice(0, 6);
  if (shown.length === 0) {
    return <p className="empty">Our freshly baked products will be available soon.</p>;
  }
  return (
    <div className="product-grid">
      {shown.map((product, index) => (
        <ProductCard key={product.id} product={product} preload={index < 3} />
      ))}
    </div>
  );
}

async function Branches() {
  const result = await attempt(getBranches);
  if (!result.ok) return <ErrorBlock message={result.error} />;

  return (
    <div className="branch-grid">
      {result.data.map((branch) => (
        <article className="branch-card" key={branch.id}>
          <h3>{branch.name}</h3>
          <p>{branch.address}</p>
          <p>{formatHours(branch.opensAt, branch.closesAt)}</p>
          {branch.phone && (
            <p>
              <a href={`tel:${branch.phone}`} className="text-link">
                {branch.phone}
              </a>
            </p>
          )}
          {branch.deliveryZones.length > 0 && (
            <p className="muted small">
              Delivers to {branch.deliveryZones.map((z) => z.name).join(", ")} · from{" "}
              {formatPaisa(Math.min(...branch.deliveryZones.map((z) => z.feePaisa)))}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
