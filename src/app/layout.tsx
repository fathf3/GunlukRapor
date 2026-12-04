import type { Metadata, Viewport } from "next";
import { Nav } from "@/components/nav";
import { authEnabled } from "@/lib/auth";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Günlük Takip", template: "%s · Günlük Takip" },
  description: "Haftalık programına göre her gün yaptıklarını işaretle ve raporla.",
  appleWebApp: { capable: true, title: "Günlük Takip", statusBarStyle: "default" },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f9f9f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0d0d" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-dvh bg-page text-ink antialiased">
        <Nav showLogout={authEnabled()} />
        <main className="mx-auto w-full max-w-3xl px-4 pt-4 pb-28 sm:pb-16">{children}</main>
      </body>
    </html>
  );
}
