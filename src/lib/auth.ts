/**
 * Basit giriş koruması (ortam değişkenleriyle):
 * - APP_PASSWORD tanımlıysa tüm sayfalar ve API giriş ister.
 * - APP_USERNAME de tanımlıysa giriş ekranı kullanıcı adı da sorar.
 * Bilgiler koda ya da depoya yazılmaz; Vercel'de Environment Variables'a,
 * yerelde .env.local dosyasına girilir.
 */
export const AUTH_COOKIE = "gt_auth";

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export function usernameRequired(): boolean {
  return Boolean(process.env.APP_USERNAME?.trim());
}

const normalizeUser = (u: string) => u.trim().toLowerCase();

async function sha256Hex(text: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Oturum çerezinin beklenen değeri (giriş kapalıysa null). */
export async function expectedToken(): Promise<string | null> {
  const password = process.env.APP_PASSWORD;
  if (!password) return null;
  const username = normalizeUser(process.env.APP_USERNAME ?? "");
  return sha256Hex(`gunluk-takip:v2:${username}:${password}`);
}

/** Girilen kullanıcı adı ve şifreyi kontrol eder (kullanıcı adı büyük/küçük harf duyarsız). */
export function checkCredentials(username: unknown, password: unknown): boolean {
  const expectedPassword = process.env.APP_PASSWORD;
  if (!expectedPassword) return true;
  const expectedUser = normalizeUser(process.env.APP_USERNAME ?? "");
  const userOk = !expectedUser || (typeof username === "string" && safeEqual(normalizeUser(username), expectedUser));
  const passwordOk = typeof password === "string" && safeEqual(password, expectedPassword);
  return userOk && passwordOk;
}

export async function isAuthorized(token: string | undefined): Promise<boolean> {
  const expected = await expectedToken();
  if (expected === null) return true;
  if (!token) return false;
  return safeEqual(token, expected);
}
