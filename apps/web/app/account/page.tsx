import type { Metadata } from "next";
import { Suspense } from "react";
import { deleteAddressAction, makeDefaultAddressAction } from "@/app/actions/shop";
import { SubmitButton } from "@/components/forms";
import { ErrorBlock, LoadingBlock, PageHeading } from "@/components/PageShell";
import { attempt } from "@/lib/api";
import { getBranches } from "@/lib/data";
import { authedApi, requireSession } from "@/lib/session";
import type { Address } from "@/lib/types";
import { AddressForm, ProfileForm } from "./AccountForms";

export const metadata: Metadata = { title: "My account" };

type SearchParams = Promise<{ returnTo?: string }>;

export default function AccountPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container featured">
      <PageHeading eyebrow="YOUR DETAILS" title="My account." />
      <Suspense fallback={<LoadingBlock />}>
        <Account searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Account({ searchParams }: { searchParams: SearchParams }) {
  const session = await requireSession("/account", ["CUSTOMER"]);
  const { returnTo } = await searchParams;

  const result = await attempt(() =>
    Promise.all([
      authedApi<{ name: string; email: string; phone: string | null }>(session, "/auth/profile", {}, "/account"),
      authedApi<Address[]>(session, "/me/addresses", {}, "/account"),
      getBranches(),
    ]),
  );
  if (!result.ok) return <ErrorBlock message={result.error} />;
  const [profile, addresses, branches] = result.data;

  const areas = [...new Set(branches.flatMap((b) => b.deliveryZones.map((z) => z.name)))].sort();

  return (
    <div className="account-grid">
      <div className="panel stack">
        <h2 className="section-title">Profile</h2>
        <p className="muted small">{profile.email}</p>
        <ProfileForm name={profile.name} phone={profile.phone ?? ""} />
      </div>

      <div className="panel stack" id="addresses">
        <h2 className="section-title">Delivery addresses</h2>
        {addresses.length === 0 && <p className="muted">No saved addresses yet.</p>}
        <ul className="address-list">
          {addresses.map((address) => (
            <li key={address.id}>
              <div>
                <strong>{address.label}</strong>
                {address.isDefault && <span className="badge inline">Default</span>}
                <p className="muted small">
                  {address.line1}, {address.area}, {address.city}
                </p>
              </div>
              <div className="row">
                {!address.isDefault && (
                  <form action={makeDefaultAddressAction}>
                    <input type="hidden" name="addressId" value={address.id} />
                    <SubmitButton className="link-button" pendingText="…">
                      Make default
                    </SubmitButton>
                  </form>
                )}
                <form action={deleteAddressAction}>
                  <input type="hidden" name="addressId" value={address.id} />
                  <SubmitButton className="link-button" pendingText="…" aria-label={`Delete ${address.label}`}>
                    Delete
                  </SubmitButton>
                </form>
              </div>
            </li>
          ))}
        </ul>

        {addresses.length < 10 ? (
          <>
            <h3 className="section-subtitle">Add an address</h3>
            <AddressForm areas={areas} returnTo={returnTo === "/checkout" ? "/checkout" : ""} />
          </>
        ) : (
          <p className="muted small">You can save up to 10 addresses.</p>
        )}
      </div>
    </div>
  );
}
