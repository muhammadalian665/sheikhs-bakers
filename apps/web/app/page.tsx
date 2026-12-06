
import Link from "next/link";

const products = [
  {
    name: "Signature Celebration Cake",
    description: "Beautifully crafted for your special moments.",
    image:
      "https://images.unsplash.com/photo-1578985545062-69928b1d9587?w=800&q=85",
    category: "Cakes",
  },
  {
    name: "Freshly Baked Croissants",
    description: "Golden, flaky and baked to perfection.",
    image:
      "https://images.unsplash.com/photo-1555507036-ab1f4038808a?w=800&q=85",
    category: "Pastries",
  },
  {
    name: "Artisan Bread",
    description: "A warm, comforting everyday favourite.",
    image:
      "https://images.unsplash.com/photo-1509440159596-0249088772ff?w=800&q=85",
    category: "Fresh Bread",
  },
];

export default function Home() {
  return (
    <>
      <div className="announcement">
        Freshly baked goodness, made with love
      </div>

      <header className="container">
        <nav className="navbar">
          <Link href="/" className="brand">
            Sheikh&apos;s <span>Bakers.</span>
          </Link>

          <div className="nav-links">
            <Link href="/">Home</Link>
            <a href="#featured">Our Products</a>
            <a href="#story">Our Story</a>
            <a href="#contact">Contact</a>
          </div>

          <div className="nav-actions">
            <a href="#featured">Explore Menu ↗</a>
          </div>
        </nav>
      </header>

      <main>
        <section className="container hero">
          <div>
            <span className="eyebrow">
              A little sweetness in every moment
            </span>

            <h1>
              Baked with love.
              <br />
              <em>Made for you.</em>
            </h1>

            <p className="hero-description">
              From delightful cakes to freshly baked breads,
              discover the joy of quality baking and flavours
              that make every moment special.
            </p>

            <a href="#featured" className="primary-button">
              EXPLORE OUR COLLECTION &nbsp; →
            </a>
          </div>

          <div
            className="hero-image"
            role="img"
            aria-label="Freshly baked artisan bakery goods"
          />
        </section>

        <section className="container featured" id="featured">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Made fresh, made special</span>
              <h2>Our favourites</h2>
            </div>

            <a href="#contact" className="text-link">
              Discover more →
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

                <span className="eyebrow">{product.category}</span>
                <h3>{product.name}</h3>
                <p>{product.description}</p>
              </article>
            ))}
          </div>
        </section>

        <section className="container story" id="story">
          <div>
            <span className="eyebrow">More than just a bakery</span>
            <h2>
              Every creation
              <br />
              tells a story.
            </h2>
          </div>

          <div>
            <p>
              At Sheikh&apos;s Bakers, we believe that the best
              moments deserve something special. Every bake
              should bring warmth, happiness and a little
              extra joy to your day.
            </p>

            <p>
              Whether it is a celebration, a family gathering
              or simply a treat for yourself, we want every
              experience to feel memorable.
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
            <p>Freshly baked. Beautifully made. Always memorable.</p>
          </div>

          <div>
            <p>Made with love for every occasion.</p>
            <p>© 2026 Sheikh&apos;s Bakers.</p>
          </div>
        </div>
      </footer>
    </>
  );
}
