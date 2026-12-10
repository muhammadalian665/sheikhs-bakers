import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeading } from "@/components/PageShell";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Create an account" };

type SearchParams = Promise<{ next?: string }>;

export default function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container narrow featured">
      <PageHeading eyebrow="JOIN US" title="Create an account.">
        <p className="muted">You need an account to order, so we can keep you updated.</p>
      </PageHeading>
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Form({ searchParams }: { searchParams: SearchParams }) {
  const { next } = await searchParams;
  return <RegisterForm next={next ?? ""} />;
}
