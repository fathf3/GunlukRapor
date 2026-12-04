"use client";

import { Lock } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "./primitives";

export function LoginForm() {
  const params = useSearchParams();
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError("");
    const res = await fetch("/api/auth", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ password }),
    }).catch(() => null);
    if (res?.ok) {
      const next = params.get("next");
      window.location.href = next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
      return;
    }
    const data = (await res?.json().catch(() => null)) as { error?: string } | null;
    setError(data?.error || "Giriş yapılamadı, bağlantını kontrol et.");
    setPending(false);
  }

  return (
    <div className="mx-auto mt-12 max-w-sm">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <span className="grid size-12 place-items-center rounded-2xl bg-accent text-white">
          <Lock className="size-5" />
        </span>
        <h1 className="text-xl font-semibold">Günlük Takip</h1>
        <p className="text-sm text-ink-2">Devam etmek için şifreni gir.</p>
      </div>
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Şifre</span>
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-11 w-full rounded-xl border border-line bg-page/60 px-3 outline-none transition-colors focus:border-accent"
          />
        </label>
        {error && (
          <p role="alert" className="text-sm text-bad">
            {error}
          </p>
        )}
        <Button variant="primary" type="submit" className="w-full" disabled={pending || !password}>
          {pending ? "Kontrol ediliyor…" : "Giriş yap"}
        </Button>
      </form>
    </div>
  );
}
