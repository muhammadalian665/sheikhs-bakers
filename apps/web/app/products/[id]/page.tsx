
import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";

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

async function getProduct(id: string): Promise<Product | null> {
  try {
    await connection();

    const apiUrl = process.env.API_URL ?? "http://localhost:4000";

    const response = await fetch(`${apiUrl}/products/${id}`, {
      cache: "no-store",
    });

    if (!response.ok) {
      return null;
    }

    return await response.json();
  } catch (error) {
    console.error("Product details API error:", error);
    return null;
  }
}

export default async function ProductDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const product = await getProduct(id);

  if (product === null) {
    notFound();
  }

  const image =
    product.imageUrl && !product.imageUrl.includes("example.com")
      ? product.imageUrl
      : fallbackImage;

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
            <Link href="/products" className="nav-cta">
              Back to Bakery <span>↗</span>
            </Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="container featured">
          <Link href="/products" className="eyebrow">
            ← BACK TO OUR BAKERY
          </Link>

          <div
            style={{
              display: "grid",
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, 320px), 1fr))",
              gap: "48px",
              alignItems: "center",
              marginTop: "36px",
            }}
          >
            <div
              role="img"
              aria-label={product.name}
              style={{
                width: "100%",
                minHeight: "420px",
                backgroundImage: `url("${image}")`,
                backgroundSize: "cover",
                backgroundPosition: "center",
                borderRadius: "8px",
              }}
            />

            <div>
              <span className="eyebrow">
                {product.category?.name ?? "FRESHLY BAKED"}
              </span>

              <h1
                style={{
                  fontFamily: "Georgia, serif",
                  fontSize: "clamp(36px, 5vw, 56px)",
                  lineHeight: 1.15,
                  margin: "18px 0",
                  color: "var(--chocolate)",
                }}
              >
                {product.name}
              </h1>

              <p style={{ color: "var(--muted)", lineHeight: 1.9 }}>
                {product.description}
              </p>

              <p className="catalog-price" style={{ fontSize: "24px" }}>
                Rs. {(product.price / 100).toLocaleString("en-PK")}
              </p>

              <p style={{ marginTop: "18px", color: "var(--muted)" }}>
                {product.isAvailable
                  ? "Freshly available"
                  : "Currently unavailable"}
              </p>
            </div>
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
