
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
    id: number;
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
      throw new Error(`Products API error: ${response.status}`);
    }

    const result = await response.json();

    return Array.isArray(result) ? result : result.value ?? [];
  } catch (error) {
    console.error("Products API error:", error);
    return [];
  }
}

export default async function ProductsPage() {
  const products = await getProducts();

  const availableProducts = products.filter(
    (product) => product.isAvailable
  );

  const categories = [
    ...new Set(
      availableProducts
        .map((product) => product.category?.name)
        .filter((name): name is string => Boolean(name))
    ),
  ];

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
            <Link href="/products">Our Bakery</Link>
            <Link href="/#story">Our Story</Link>
            <Link href="/#contact">Contact</Link>
          </div>

          <div className="nav-actions">
            <Link href="/" className="nav-cta">
              Back to Home <span>↗</span>
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="container featured">
          <div className="section-heading">
            <div>
              <span className="eyebrow">
                FRESHLY MADE, JUST FOR YOU
              </span>

              <h2>Explore our bakery.</h2>

              <p>
                Discover something delicious for every
                moment and every occasion.
              </p>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="product-categories">
              <span className="eyebrow">OUR CATEGORIES</span>

              <div className="category-list">
                {categories.map((category) => (
                  <span className="category-tag" key={category}>
                    {category}
                  </span>
                ))}
              </div>
            </div>
          )}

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

                      <p className="catalog-price">
                        Rs. {(product.price / 100).toLocaleString("en-PK")}
                      </p>
                    </div>
                  </article>
                );
              })
            ) : (
              <p>
                Our freshly baked products will be available soon.
              </p>
            )}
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
