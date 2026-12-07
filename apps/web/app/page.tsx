
import Link from "next/link";
import { connection } from "next/server";

interface Product {
  id: number;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  isAvailable: boolean;
  category?: {
    name: string;
  };
}

const fallbackImage =
  "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=900&q=85";

async function getProducts(): Promise<Product[]> {
  try {
    await connection();

    const apiUrl = process.env.API_URL ?? "http://localhost:4000";

    const response = await fetch(`${apiUrl}/products`, {
      cache: "no-store",
    });

    if (!response.ok) {
      throw new Error(
        `Products API request failed: ${response.status}`
      );
    }

    const result = await response.json();

    const products: Product[] = Array.isArray(result)
      ? result
      : result.value ?? [];

    return products;
  } catch (error) {
    console.error("Products API error:", error);
    return [];
  }
}

export default async function Home() {
  const products = await getProducts();

  const availableProducts = products.filter(
    (product) => product.isAvailable
  );

  return (
    <>
      <div className="announcement">
        Fresh from our ovens, every single day
      </div>

      <header className="container header-shell">
        <nav className="navbar">
          <Link href="/" className="brand">
            Sheikh&apos;s <span>Bakers.</span>
          </Link>

          <div className="nav-links">
            <Link href="/">Home</Link>
            <a href="#collection">Our Bakery</a>
            <a href="#story">Our Story</a>
            <a href="#contact">Contact</a>
          </div>

          <div className="nav-actions">
            <Link href="#collection" className="nav-cta">
              Explore Products <span>↗</span>
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="container hero">
          <div className="hero-copy">
            <span className="eyebrow">
              GOOD FOOD. GOOD MOMENTS.
            </span>

            <h1>
              A little joy,
              <br />
              <em>freshly baked.</em>
            </h1>

            <p className="hero-description">
              From celebration cakes to everyday favourites,
              find something freshly made to make your day
              a little more special.
            </p>

            <a href="#collection" className="primary-button">
              EXPLORE OUR BAKERY →
            </a>

            <p className="hero-note">
              Quality ingredients · Freshly prepared · Made with care
            </p>
          </div>

          <div
            className="hero-image"
            role="img"
            aria-label="Fresh artisan bread from the bakery"
          />
        </section>

        <section className="container featured" id="collection">
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                A FEW CUSTOMER FAVOURITES
              </span>
              <h2>Something for every occasion.</h2>
            </div>

            <a href="#contact" className="text-link">
              View our bakery →
            </a>
          </div>

          <div className="product-grid">
            {availableProducts.length > 0 ? (
              availableProducts.map((product) => {
                const image =
                  product.imageUrl &&
                  !product.imageUrl.includes("example.com")
                    ? product.imageUrl
                    : fallbackImage;

                return (
                  <article className="product-card" key={product.id}>
                    <div
                      className="product-image"
                      role="img"
                      aria-label={product.name}
                      style={{
                        backgroundImage: `url("${image}")`,
                      }}
                    />

                    <div className="product-info">
                      <span className="eyebrow">
                        {product.category?.name ?? "FRESHLY BAKED"}
                      </span>

                      <h3>{product.name}</h3>

                      <p>{product.description}</p>

                      <p>
                        Rs. {(product.price / 100).toLocaleString("en-PK")}
                      </p>
                    </div>
                  </article>
                );
              })
            ) : (
              <p>Our freshly baked products will be available soon.</p>
            )}
          </div>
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
              Some moments call for cake. Some mornings call
              for fresh bread. And some days simply need a
              little something sweet.
            </p>

            <p>
              At Sheikh&apos;s Bakers, we believe good baking
              belongs in everyday life as much as it does
              in life&apos;s biggest celebrations.
            </p>

            <a href="#contact" className="text-link">
              Get in touch →
            </a>
          </div>
        </section>
      </main>

      <footer className="footer" id="contact">
        <div className="container footer-content">
          <div>
            <div className="brand">
              Sheikh&apos;s <span>Bakers.</span>
            </div>
            <p>Freshly made for the moments that matter.</p>
          </div>

          <div>
            <p>Thank you for making us part of your day.</p>
            <p>© 2026 Sheikh&apos;s Bakers.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
