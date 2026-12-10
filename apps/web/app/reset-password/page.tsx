import Link from "next/link";
import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthLayout } from "@/components/AuthLayout";
import { ResetForm } from "./ResetForm";

export const metadata: Metadata = { title: "Choose a new password" };

type SearchParams = Promise<{ token?: string }>;

export default function ResetPasswordPage({ searchParams }: { searchParams: SearchParams }) {
  return (
    <AuthLayout eyebrow="Almost done" title="Choose a new password">
      <Suspense fallback={null}>
        <Form searchParams={searchParams} />
      </Suspense>
    </AuthLayout>
  );
}

async function Form({ searchParams }: { searchParams: SearchParams }) {
  const { token } = await searchParams;
  if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return (
      <div className="stack">
        <p className="notice error">This reset link isn&apos;t complete. Please use the full link from the email, or ask for a new one.</p>
        <Link href="/forgot-password" className="button">
          Ask for a new link
        </Link>
      </div>
    );
  }
  return <ResetForm token={token} />;
}
