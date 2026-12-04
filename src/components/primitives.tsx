import type { ReactNode } from "react";
import { categoryColor } from "@/lib/categories";
import { cn } from "@/lib/cn";

/** Sunucu ve istemci bileşenlerinde ortak kullanılan basit parçalar (hook yok). */

/* ------------------------------------------------------------------ */
/* Düğme                                                               */
/* ------------------------------------------------------------------ */

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  size?: "sm" | "md";
};

export function Button({ variant = "secondary", size = "md", className, ...props }: ButtonProps) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-xl font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        size === "sm" ? "h-8 px-3 text-sm" : "h-10 px-4 text-sm",
        variant === "primary" && "bg-ink text-page hover:opacity-90",
        variant === "secondary" && "border border-line bg-surface text-ink hover:bg-surface-2",
        variant === "ghost" && "text-ink-2 hover:bg-surface-2 hover:text-ink",
        variant === "danger" && "border border-line bg-surface text-bad hover:bg-surface-2",
        className,
      )}
    />
  );
}

/* ------------------------------------------------------------------ */
/* Kategori                                                            */
/* ------------------------------------------------------------------ */

export function CategoryDot({ category, className }: { category: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ background: categoryColor(category) }}
    />
  );
}

export function CategoryLabel({ category }: { category: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <CategoryDot category={category} />
      {category}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Sayaç çubuğu (meter)                                                */
/* ------------------------------------------------------------------ */

export function Meter({
  value,
  max,
  color = "var(--accent)",
  className,
  label,
}: {
  value: number;
  max: number;
  color?: string;
  className?: string;
  label?: string;
}) {
  const ratio = max > 0 ? Math.min(1, value / max) : 0;
  return (
    <div
      role="meter"
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={value}
      aria-label={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full", className)}
      style={{ background: `color-mix(in srgb, ${color} 18%, transparent)` }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${ratio * 100}%`, background: color }}
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Kart                                                                */
/* ------------------------------------------------------------------ */

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <section className={cn("rounded-2xl border border-line bg-surface p-4", className)}>{children}</section>;
}
