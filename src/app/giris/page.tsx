import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/login-form";
import { usernameRequired } from "@/lib/auth";

export const metadata: Metadata = { title: "Giriş" };

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm needsUsername={usernameRequired()} />
    </Suspense>
  );
}
