import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { CakeHero } from "@/components/CakeHero";
import { ProductCard } from "@/components/ProductCard";
import { ErrorBlock, LoadingBlock } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches, getCategories, getProducts } from "@/lib/data";
import { categoryImage, formatHours, formatPaisa, PHOTOS } from "@/lib/format";
import { getBranchPreference, getSession } from "@/lib/session";

export default function Home() {
  return (
    <>
      <section className="hero-3d">
        <div className="container hero-3d-inner">
          <div>
            <span className="kicker on-dark">Johar Town · DHA · Model Town</span>
            <h1>Fresh from our Lahore ovens</h1>
            <p>
              Order cakes, bread and pastries from your nearest branch for delivery or pickup,
              and pay in cash when it arrives.
            </p>
            <div className="row">
              <Link href="/products" className="button butter">
                See today&apos;s menu
              </Link>
              <Link href="#branches" className="text-link on-dark">
                Find a branch
              </Link>
            </div>
            <ul className="hero-layers" aria-label="How our cakes are built">
              <li>Chocolate sponge</li>
              <li>Fresh cream</li>
              <li>Berry glaze</li>
              <li>Raspberries on top</li>
            </ul>
          </div>
          <CakeHero />
        </div>
      </section>

      <section className="container band">
        <Suspense fallback={<LoadingBlock label="Checking today's bakes…" />}>
          <FreshToday />
        </Suspense>
      </section>

      <section className="band band-butter">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="kicker">Shop by category</span>
              <h2>Something for every occasion</h2>
            </div>
            <Link href="/products" className="text-link">
              Full menu
            </Link>
          </div>
          <Suspense fallback={<LoadingBlock label="Loading categories…" />}>
            <CategoryTiles />
          </Suspense>
        </div>
      </section>

      <section className="band band-cocoa" id="story">
        <div className="container story">
          <div className="story-photo">
            <Image src={PHOTOS.dough} alt="A baker kneading dough by hand" fill sizes="(max-width: 900px) 100vw, 50vw" />
          </div>
          <div>
            <span className="kicker on-dark">How ordering works</span>
            <h2>From our counter to your door</h2>
            <p>
              Choose your branch, pick what you&apos;d like, and we&apos;ll bake, pack and send it
              your way, or keep it ready for you to collect.
            </p>
            <ul className="promise-list">
              <li>
                <strong>Pay when it arrives</strong>
                Cash on delivery, or at the counter when you pick up.
              </li>
              <li>
                <strong>Follow every order</strong>
                See when it&apos;s being prepared, out for delivery and delivered.
              </li>
              <li>
                <strong>Cakes for the big day</strong>
                Schedule celebration and custom cakes up to a week ahead.
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="band band-wash" id="branches">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="kicker">Visit or order from</span>
              <h2>Our branches</h2>
            </div>
          </div>
          <Suspense fallback={<LoadingBlock label="Loading branches…" />}>
            <Branches />
          </Suspense>
        </div>
      </section>
    </>
  );
}

/** Products that can be ordered today at the customer's branch. */
async function FreshToday() {
  const result = await attempt(async () => {
    const [branchId, branches, session] = await Promise.all([
      getBranchPreference(),
      getBranches(),
      getSession(),
    ]);
    const products = await getProducts({ branchId });
    return { products, branch: branches.find((b) => b.id === branchId) ?? null, session };
  });
  if (!result.ok) return <ErrorBlock message={result.error} />;

  const { products, branch, session } = result.data;
  const available = products.filter((p) => p.available);
  // Full rows of four on desktop, so no card sits alone on a row.
  const shown = available.length > 4 ? available.slice(0, Math.min(8, Math.floor(available.length / 4) * 4)) : available;

  return (
    <>
      <div className="section-heading">
        <div>
          <span className="kicker">{branch ? `Fresh today at ${branch.name}` : "Fresh today"}</span>
          <h2>Baked this morning</h2>
          {!branch && <p className="muted">Choose your branch at the top of the page to see what it has today.</p>}
        </div>
        <Link href="/products" className="text-link">
          Everything on the menu
        </Link>
      </div>
      {shown.length === 0 ? (
        <p className="empty">Today&apos;s bakes will be on the shelves soon. Please check back shortly.</p>
      ) : (
        <div className="product-grid">
          {shown.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              branchId={branch?.id ?? null}
              canOrder={session?.user.role === "CUSTOMER"}
            />
          ))}
        </div>
      )}
    </>
  );
}

async function CategoryTiles() {
  const result = await attempt(getCategories);
  if (!result.ok) return <ErrorBlock message={result.error} />;

  return (
    <div className="category-tiles">
      {result.data.map((category) => (
        <Link key={category.id} href={`/products?category=${category.slug}`} className="category-tile">
          <Image src={categoryImage(category.name)} alt="" fill sizes="(max-width: 600px) 50vw, 25vw" />
          <span>{category.name}</span>
        </Link>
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
          <p className="branch-areas">
            {branch.deliveryZones.length > 0 ? (
              <>
                Delivers to {branch.deliveryZones.map((z) => z.name).join(", ")}, from{" "}
                <span className="nowrap">
                  {formatPaisa(Math.min(...branch.deliveryZones.map((z) => z.feePaisa)))}
                </span>
                .
              </>
            ) : (
              "Pickup only."
            )}
          </p>
        </article>
      ))}
    </div>
  );
}
