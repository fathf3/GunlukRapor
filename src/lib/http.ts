import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { AUTH_COOKIE, isAuthorized } from "./auth";
import { StorageNotConfiguredError } from "./kv";
import { ValidationError } from "./store";

/** Route handler sarmalayıcı: yetki kontrolü + hata → JSON dönüşümü. */
export async function handle(fn: () => Promise<unknown>): Promise<NextResponse> {
  try {
    const token = (await cookies()).get(AUTH_COOKIE)?.value;
    if (!(await isAuthorized(token))) {
      return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
    }
    return NextResponse.json(await fn(), { headers: { "cache-control": "no-store" } });
  } catch (err) {
    if (err instanceof ValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof StorageNotConfiguredError) {
      return NextResponse.json({ error: err.message, code: "NO_DB" }, { status: 503 });
    }
    console.error(err);
    const message = err instanceof Error ? err.message : String(err);
    return NextResponse.json({ error: `Sunucu hatası: ${message}` }, { status: 500 });
  }
}

export async function readJson(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new ValidationError("Geçersiz istek gövdesi");
  }
}
