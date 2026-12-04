import { NextResponse } from "next/server";
import { AUTH_COOKIE, checkCredentials, expectedToken, usernameRequired } from "@/lib/auth";

/** Giriş: { username?, password } */
export async function POST(req: Request) {
  const token = await expectedToken();
  if (token === null) return NextResponse.json({ ok: true });

  const body = (await req.json().catch(() => ({}))) as { username?: unknown; password?: unknown };
  if (!checkCredentials(body.username, body.password)) {
    // Kaba kuvvet denemelerini yavaşlat.
    await new Promise((r) => setTimeout(r, 700));
    const error = usernameRequired() ? "Kullanıcı adı veya şifre yanlış" : "Şifre yanlış";
    return NextResponse.json({ error }, { status: 401 });
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
  });
  return res;
}

/** Çıkış */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete(AUTH_COOKIE);
  return res;
}
