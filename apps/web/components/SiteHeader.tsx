import Link from "next/link";
import { Suspense } from "react";
import { getSession } from "@/lib/session";
import { isAdmin } from "@/lib/format";
import { logoutAction } from "@/app/actions/auth";

type NavLink = { href: string; label: string };

const PUBLIC_LINKS: NavLink[] = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Menu" },
  { href: "/#branches", label: "Branches" },
];

/** Site header shared by every page; the account part streams in. */
export function SiteHeader() {
  return (
    <>
      <div className="announcement">Fresh from our ovens, every single day</div>
      <header className="container header-shell">
        <nav className="navbar" aria-label="Main">
          <Link href="/" className="brand">
            Sheikh&apos;s <span>Bakers.</span>
          </Link>
          <Suspense fallback={<Nav links={PUBLIC_LINKS} />}>
            <AccountNav />
          </Suspense>
        </nav>
      </header>
    </>
  );
}

async function AccountNav() {
  const session = await getSession();

  if (!session) {
    return (
      <Nav
        links={PUBLIC_LINKS}
        action={
          <Link href="/login" className="nav-cta">
            Log in <span aria-hidden>↗</span>
          </Link>
        }
      />
    );
  }

  const { role, name } = session.user;
  const links: NavLink[] =
    role === "CUSTOMER"
      ? [
          { href: "/products", label: "Menu" },
          { href: "/cart", label: "Cart" },
          { href: "/orders", label: "My orders" },
          { href: "/account", label: "Account" },
        ]
      : isAdmin(role)
        ? [
            { href: "/admin", label: "Dashboard" },
            { href: "/staff", label: "Orders" },
            { href: "/admin/menu", label: "Menu" },
            { href: "/admin/branches", label: "Branches" },
            { href: "/admin/audit", label: "Audit log" },
          ]
        : [
            { href: "/staff", label: "Order board" },
            { href: "/staff/menu", label: "Availability" },
          ];

  return (
    <Nav
      links={links}
      action={
        <form action={logoutAction}>
          <button type="submit" className="nav-cta" title={`Signed in as ${name}`}>
            Log out
          </button>
        </form>
      }
    />
  );
}

function Nav({ links, action }: { links: NavLink[]; action?: React.ReactNode }) {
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
        {action}
        {/* Mobile menu: works without JavaScript */}
        <details className="mobile-menu">
          <summary aria-label="Open menu">Menu</summary>
          <div className="mobile-menu-panel">
            {links.map((link) => (
              <Link key={link.href} href={link.href}>
                {link.label}
              </Link>
            ))}
            {action}
          </div>
        </details>
      </div>
    </>
  );
}
