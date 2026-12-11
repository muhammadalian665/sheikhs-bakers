import Link from "next/link";
import { Suspense } from "react";
import { logoutAction } from "@/app/actions/auth";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { isAdmin } from "@/lib/format";
import { authedApi, getBranchPreference, getSession } from "@/lib/session";
import type { Cart } from "@/lib/types";
import { BranchPicker } from "./BranchPicker";

type NavLink = { href: string; label: string };

const SHOP_LINKS: NavLink[] = [
  { href: "/products", label: "Menu" },
  { href: "/#branches", label: "Branches" },
  { href: "/orders", label: "Track an order" },
];

/**
 * Shopfront header: a cocoa strip with the branch you're ordering from,
 * then the wordmark, navigation and cart. Anything that reads the session
 * streams in behind <Suspense> so the shell renders instantly.
 */
export function SiteHeader() {
  return (
    <>
      <div className="site-strip">
        <div className="container site-strip-inner">
          <span>Baked fresh every morning in Lahore · Cash on delivery</span>
          <Suspense fallback={null}>
            <StripBranch />
          </Suspense>
        </div>
      </div>
      <header className="site-header">
        <nav className="container site-header-inner" aria-label="Main">
          <Link href="/" className="brand" aria-label="Sheikh's Bakers home">
            <span className="brand-name">Sheikh&apos;s Bakers</span>
            <span className="brand-tag">Lahore bakery</span>
          </Link>
          <Suspense fallback={<Nav links={SHOP_LINKS} />}>
            <AccountNav />
          </Suspense>
        </nav>
      </header>
    </>
  );
}

/** Branch choice for customers and guests (staff work in their own branch). */
async function StripBranch() {
  const session = await getSession();
  if (session && session.user.role !== "CUSTOMER") {
    return <span>Signed in as {session.user.name}</span>;
  }
  const result = await attempt(async () => {
    const [branches, branchId] = await Promise.all([getBranches(), getBranchPreference()]);
    return { branches, branchId };
  });
  if (!result.ok) return null;
  return <BranchPicker branches={result.data.branches} selectedId={result.data.branchId} compact />;
}

async function AccountNav() {
  const session = await getSession();

  if (!session) {
    return (
      <Nav
        links={SHOP_LINKS}
        actions={
          <Link href="/login" className="button small dark">
            Log in
          </Link>
        }
        menuExtra={<Link href="/login">Log in</Link>}
      />
    );
  }

  const { role } = session.user;
  const logout = (
    <form action={logoutAction}>
      <button type="submit" className="logout-button">
        Log out
      </button>
    </form>
  );

  if (role === "CUSTOMER") {
    const cart = await attempt(() => authedApi<Cart>(session, "/cart"));
    const count = cart.ok ? cart.data.itemCount : 0;
    return (
      <Nav
        links={SHOP_LINKS}
        actions={
          <>
            <Link href="/account" className="account-link">
              Account
            </Link>
            {logout}
            <Link href="/cart" className="cart-link" aria-label={`Cart, ${count} item${count === 1 ? "" : "s"}`}>
              Cart <span className="cart-count">{count}</span>
            </Link>
          </>
        }
        menuExtra={
          <>
            <Link href="/orders">My orders</Link>
            <Link href="/account">Account</Link>
            {logout}
          </>
        }
      />
    );
  }

  const links: NavLink[] = isAdmin(role)
    ? [
        { href: "/admin", label: "Dashboard" },
        { href: "/staff", label: "Orders" },
        { href: "/admin/menu", label: "Menu" },
        { href: "/admin/inventory", label: "Inventory" },
        { href: "/admin/branches", label: "Branches" },
        { href: "/admin/staff", label: "Staff" },
        { href: "/admin/reports", label: "Reports" },
        { href: "/admin/audit", label: "Audit log" },
      ]
    : [
        { href: "/staff", label: "Order board" },
        { href: "/staff/orders/new", label: "New order" },
        { href: "/staff/menu", label: "Availability" },
        { href: "/staff/stock", label: "Stock" },
        // SRS §3: managers also get their branch report
        ...(role === "BRANCH_MANAGER" ? [{ href: "/staff/reports", label: "Branch report" }] : []),
      ];

  return <Nav links={links} actions={logout} menuExtra={logout} />;
}

function Nav({
  links,
  actions,
  menuExtra,
}: {
  links: NavLink[];
  actions?: React.ReactNode;
  menuExtra?: React.ReactNode;
}) {
  return (
    <>
      <div className="nav-links">
        {links.map((link) => (
          <Link key={link.href} href={link.href}>
            {link.label}
          </Link>
        ))}
      </div>
      <div className="nav-actions">
        {actions}
        {/* Small screens: a menu that works without JavaScript */}
        <details className="mobile-menu">
          <summary>Menu</summary>
          <div className="mobile-menu-panel">
            {links.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
            {menuExtra}
          </div>
        </details>
      </div>
    </>
  );
}
