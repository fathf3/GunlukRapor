/** Basit şifre koruması: APP_PASSWORD tanımlıysa tüm sayfalar ve API giriş ister. */
export const AUTH_COOKIE = "gt_auth";

export function authEnabled(): boolean {
  return Boolean(process.env.APP_PASSWORD);
}

export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`gunluk-takip:v1:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("");
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function isAuthorized(token: string | undefined): Promise<boolean> {
  const password = process.env.APP_PASSWORD;
  if (!password) return true;
  if (!token) return false;
  return safeEqual(token, await authToken(password));
}
