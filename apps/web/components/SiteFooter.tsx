import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="footer" id="contact">
      <div className="container footer-content">
        <div>
          <div className="brand">
            Sheikh&apos;s <span>Bakers.</span>
          </div>
          <p>Freshly made for the moments that matter.</p>
        </div>
        <div className="footer-links">
          <Link href="/products">Menu</Link>
          <Link href="/#branches">Branches &amp; contact</Link>
          <Link href="/orders">Track an order</Link>
        </div>
        <div>
          <p>Thank you for making us part of your day.</p>
          <p>© 2026 Sheikh&apos;s Bakers.</p>
        </div>
      </div>
    </footer>
  );
}
