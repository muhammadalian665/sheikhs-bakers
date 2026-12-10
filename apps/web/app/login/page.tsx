import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Log in" };

type SearchParams = Promise<{ next?: string; expired?: string; reset?: string }>;

export default function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthLayout eyebrow="Welcome back" title="Log in" intro="Log in to order, track your orders and reorder favourites.">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function Form({ searchParams }: { searchParams: SearchParams }) {
  const { next, expired, reset } = await searchParams;
  return <LoginForm next={next ?? ""} expired={expired === "1"} reset={reset === "1"} />;
}
