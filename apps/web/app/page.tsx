
import Link from "next/link";

const products = [
  {
    name: "Celebration Cakes",
    description: "Made for birthdays, gatherings and special moments.",
    category: "CAKES",
    image:
      "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=900&q=85",
  },
  {
    name: "Butter Croissants",
    description: "Golden layers, delicate texture and fresh flavour.",
    category: "FROM THE OVEN",
    image:
      "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=900&q=85",
  },
  {
    name: "Artisan Bread",
    description: "Freshly baked bread for your everyday table.",
    category: "FRESH BREAD",
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=900&q=85",
  },
];

export default function Home() {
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
            {products.map((product) => (
              <article className="product-card" key={product.name}>
                <div
                  className="product-image"
                  role="img"
                  aria-label={product.name}
                  style={{
                    backgroundImage: `url("${product.image}")`,
                  }}
                />

                <div className="product-info">
                  <span className="eyebrow">
                    {product.category}
                  </span>
                  <h3>{product.name}</h3>
                  <p>{product.description}</p>
                </div>
              </article>
            ))}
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
