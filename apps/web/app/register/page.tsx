import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = { title: "Create an account" };

type SearchParams = Promise<{ next?: string }>;

export default function RegisterPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthLayout
      eyebrow="Join us"
      title="Create an account"
      intro="We use your phone number to reach you about your order, and your email for order updates."
    >
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function Form({ searchParams }: { searchParams: SearchParams }) {
  const { next } = await searchParams;
  return <RegisterForm next={next ?? ""} />;
}
