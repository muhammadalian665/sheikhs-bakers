import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeading } from "@/components/PageShell";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

type SearchParams = Promise<{ next?: string; expired?: string }>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <section className="container narrow featured">
      <PageHeading eyebrow="WELCOME BACK" title="Log in." />
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Form({ searchParams }: { searchParams: SearchParams }) {
  const { next, expired } = await searchParams;
  return <LoginForm next={next ?? ""} expired={expired === "1"} />;
}
