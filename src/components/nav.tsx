"use client";

import { CalendarDays, ChartColumn, Check, ListChecks, LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/", label: "Bugün", icon: ListChecks },
  { href: "/program", label: "Program", icon: CalendarDays },
  { href: "/rapor", label: "Rapor", icon: ChartColumn },
];

export function Nav({ showLogout }: { showLogout: boolean }) {
  const pathname = usePathname();
  if (pathname === "/giris") return null;

  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));

  async function logout() {
    await fetch("/api/auth", { method: "DELETE" }).catch(() => undefined);
    window.location.href = "/giris";
  }

  const logoutButton = showLogout && (
    <button
      type="button"
      onClick={logout}
      className="rounded-lg p-2 text-ink-2 hover:bg-surface-2 hover:text-ink"
      aria-label="Çıkış yap"
      title="Çıkış yap"
    >
      <LogOut className="size-4" />
    </button>
  );

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-line bg-page/85 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="grid size-7 place-items-center rounded-lg bg-accent text-white">
              <Check className="size-4" strokeWidth={3} />
            </span>
            Günlük Takip
          </Link>
          <nav className="hidden items-center gap-1 sm:flex" aria-label="Ana menü">
            {LINKS.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                aria-current={isActive(l.href) ? "page" : undefined}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  isActive(l.href) ? "bg-surface-2 text-ink" : "text-ink-2 hover:text-ink",
                )}
              >
                {l.label}
              </Link>
            ))}
            {logoutButton}
          </nav>
          <div className="sm:hidden">{logoutButton}</div>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-page/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md sm:hidden"
        aria-label="Ana menü"
      >
        <div className="mx-auto grid max-w-md grid-cols-3">
          {LINKS.map((l) => {
            const Icon = l.icon;
            const active = isActive(l.href);
            return (
              <Link
                key={l.href}
                href={l.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2.5 text-[11px] font-medium",
                  active ? "text-accent" : "text-ink-2",
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.4 : 2} />
                {l.label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
