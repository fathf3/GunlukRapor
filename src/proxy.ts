import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, isAuthorized } from "@/lib/auth";

/** APP_PASSWORD tanımlıysa giriş yapılmamış istekleri /giris sayfasına yönlendirir. */
export async function proxy(request: NextRequest) {
  if (!process.env.APP_PASSWORD) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname === "/giris" || pathname === "/api/auth") return NextResponse.next();
  if (await isAuthorized(request.cookies.get(AUTH_COOKIE)?.value)) return NextResponse.next();

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Giriş gerekli" }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/giris";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icon|apple-icon|manifest.webmanifest|robots.txt).*)",
  ],
};
