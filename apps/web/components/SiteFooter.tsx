import Link from "next/link";
import { Suspense } from "react";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { formatHours } from "@/lib/format";

export function SiteFooter() {
  return (
    <footer className="footer" id="contact">
      <div className="container">
        <div className="footer-grid">
          <div>
            <div className="brand">
              <span className="brand-name">Sheikh&apos;s Bakers</span>
              <span className="brand-tag">Lahore bakery</span>
            </div>
            <p className="footer-lead">
              Cakes, bread and pastries, baked every morning and delivered across Lahore.
            </p>
          </div>

          <div>
            <h2>Order</h2>
            <ul>
              <li>
                <Link href="/products">Full menu</Link>
              </li>
              <li>
                <Link href="/cart">Your cart</Link>
              </li>
              <li>
                <Link href="/orders">Track an order</Link>
              </li>
              <li>
                <Link href="/account">Your account</Link>
              </li>
            </ul>
          </div>

          <div>
            <h2>Branches</h2>
            <Suspense fallback={<p>Johar Town · DHA · Model Town</p>}>
              <FooterBranches />
            </Suspense>
          </div>

          <div>
            <h2>Paying</h2>
            <p>Cash on delivery or at pickup. Prices include tax.</p>
            <p>Custom cakes are made to order: each cake&apos;s page shows how much notice it needs.</p>
          </div>
        </div>

        <div className="footer-base">
          <p>© 2026 Sheikh&apos;s Bakers, Lahore.</p>
          <p>
            Designed &amp; built by <span className="footer-credit">Muhammad Alian</span>
          </p>
        </div>
      </div>
    </footer>
  );
}

/** Real branch names, phones and hours from the API. */
async function FooterBranches() {
  const result = await attempt(getBranches);
  if (!result.ok) return <p>Johar Town · DHA · Model Town</p>;
  return (
    <ul>
      {result.data.map((branch) => (
        <li key={branch.id}>
          <strong className="footer-branch">{branch.name}</strong>
          <br />
          {branch.phone ? <a href={`tel:${branch.phone}`}>{branch.phone}</a> : formatHours(branch.opensAt, branch.closesAt)}
        </li>
      ))}
    </ul>
  );
}
