import { ArrowDown, ArrowUp, CalendarRange, Download, Flame, NotebookPen, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { categoryColor, GROWTH_CATEGORIES } from "@/lib/categories";
import { cn } from "@/lib/cn";
import {
  addDays,
  datesBetween,
  endOfWeek,
  formatDM,
  formatLong,
  formatMinutes,
  formatShort,
  startOfWeek,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  weekdayIndex,
} from "@/lib/dates";
import { PRESETS, type ReportRange } from "@/lib/report-range";
import {
  byCategory,
  byTask,
  byWeek,
  byWeekday,
  chains,
  dayTotals,
  emptyTotals,
  mergeTotals,
  pct,
  rate,
  sumTotals,
  type Totals,
} from "@/lib/stats";
import type { DayView } from "@/lib/types";
import { Card, CategoryDot, CategoryLabel, Meter } from "./primitives";

const NON_HABIT = ["Sosyal", "Plan", "Dinlenme"];

type Props = {
  range: ReportRange;
  today: string;
  startDate: string | null;
  days: DayView[];
  prevDays: DayView[] | null;
  chainDays: DayView[];
};

export function Report({ range, today, startDate, days, prevDays, chainDays }: Props) {
  const header = <ReportHeader range={range} />;

  if (!startDate) {
    return (
      <div className="space-y-4">
        {header}
        <Empty>
          Henüz kayıt yok. <Link href="/" className="font-medium text-ink underline underline-offset-2">Bugün</Link>{" "}
          sayfasında görevlerini işaretlemeye başladığında raporun burada oluşacak.
        </Empty>
      </div>
    );
  }
  if (days.length === 0) {
    return (
      <div className="space-y-4">
        {header}
        <Empty>Bu aralıkta veri yok. Takip {formatLong(startDate, true)} tarihinde başladı.</Empty>
      </div>
    );
  }

  const total = sumTotals(days);
  const prevTotal = prevDays && prevDays.length ? sumTotals(prevDays) : null;
  const cats = byCategory(days);
  const growth = cats.filter((c) => GROWTH_CATEGORIES.includes(c.category)).reduce<Totals>(mergeTotals, emptyTotals());
  const sport = cats.find((c) => c.category === "Spor");
  const byDate = new Map(days.map((d) => [d.date, d]));
  const slotDates = datesBetween(range.from, range.to);
  const weeks = byWeek(days);
  const missed = byTask(days)
    .filter((t) => t.planned - t.done > 0)
    .sort((a, b) => b.planned - b.done - (a.planned - a.done) || a.done / a.planned - b.done / b.planned)
    .slice(0, 6);
  const notes = days.filter((d) => d.note.trim()).reverse();
  const chainList = chains(chainDays, today).filter((c) => !NON_HABIT.includes(c.category) && c.occurrences > 0);
  const coverage = `${formatShort(days[0].date)} – ${formatShort(days[days.length - 1].date)}`;

  return (
    <div className="space-y-4">
      {header}

      {range.from < startDate && (
        <p className="text-xs text-ink-2">Takip {formatLong(startDate, true)} tarihinde başladı; öncesi hesaba katılmadı.</p>
      )}

      {/* Özet kutucukları */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Tamamlama" value={pct(rate(total))} delta={<Delta current={rate(total)} previous={prevTotal ? rate(prevTotal) : null} />} />
        <Stat label="Tamamlanan görev" value={String(total.done)} sub={`${total.planned} planlı görevden`} />
        <Stat
          label="Gelişim süresi"
          value={formatMinutes(growth.minutesDone)}
          sub={`${formatMinutes(growth.minutesPlanned)} planlıydı · İngilizce, yazılım, kitap`}
        />
        <Stat label="Spor" value={`${sport?.done ?? 0} seans`} sub={`${sport?.planned ?? 0} planlı seanstan`} />
      </div>

      {/* Günlük tamamlama */}
      <Card>
        <div className="mb-4 flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold">Günlük tamamlama oranı</h2>
          <span className="text-xs text-muted">Çubuğa tıkla → o güne git</span>
        </div>
        <DailyChart dates={slotDates} byDate={byDate} />
        <DailyTable days={days} />
      </Card>

      {slotDates.length > 14 && (
        <Card>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold">Takvim</h2>
            <HeatLegend />
          </div>
          <Heatmap from={range.from} to={range.to} today={today} byDate={byDate} />
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {/* Kategoriler */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Kategoriler</h2>
          <ul className="space-y-3.5">
            {cats.map((c) => (
              <li key={c.category}>
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <CategoryLabel category={c.category} />
                  <span className="text-ink-2 tabular-nums">
                    {c.done}/{c.planned} · {pct(rate(c))}
                  </span>
                </div>
                <Meter
                  value={c.done}
                  max={c.planned}
                  color={categoryColor(c.category)}
                  className="mt-1.5"
                  label={`${c.category}: ${c.done}/${c.planned}`}
                />
                {c.minutesPlanned > 0 && (
                  <p className="mt-1 text-xs text-ink-2 tabular-nums">
                    {formatMinutes(c.minutesDone)} / {formatMinutes(c.minutesPlanned)}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </Card>

        {/* Haftanın günleri */}
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Haftanın günlerine göre</h2>
          <ul className="space-y-3.5">
            {byWeekday(days).map((t, i) =>
              t.planned === 0 ? null : (
                <li key={WEEKDAYS[i]}>
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span>{WEEKDAYS[i]}</span>
                    <span className="text-ink-2 tabular-nums">
                      {pct(rate(t))} · {t.done}/{t.planned}
                    </span>
                  </div>
                  <Meter value={t.done} max={t.planned} className="mt-1.5" label={`${WEEKDAYS[i]}: ${pct(rate(t))}`} />
                </li>
              ),
            )}
          </ul>
        </Card>
      </div>

      {/* Zincir */}
      {chainList.length > 0 && (
        <Card>
          <div className="mb-3 flex items-baseline justify-between gap-2">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Flame className="size-4 text-ink-2" /> Zinciri kırma
            </h2>
            <span className="text-xs text-muted">Son 180 gün</span>
          </div>
          <ul className="grid gap-2 sm:grid-cols-2">
            {chainList.map((c) => {
              const unit = c.category === "Spor" ? "seans" : "gün";
              return (
                <li key={c.category} className="flex items-center justify-between gap-3 rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
                  <CategoryLabel category={c.category} />
                  <span className="text-right">
                    <b className="font-semibold">
                      {c.current} {unit}
                    </b>
                    <span className="text-ink-2"> üst üste · en iyi {c.best}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-2 text-xs text-ink-2">
            Kategorinin planlandığı her günde en az bir görevi yapınca zincir uzar; planlanmadığı günler zinciri bozmaz.
          </p>
        </Card>
      )}

      {/* Haftalık özet */}
      {weeks.length >= 2 && (
        <Card>
          <h2 className="mb-3 text-sm font-semibold">Haftalık özet</h2>
          <div className="-mx-4 overflow-x-auto px-4">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs text-ink-2">
                  <th className="py-2 pr-3 font-medium">Hafta</th>
                  <th className="py-2 pr-3 text-right font-medium">Tamamlama</th>
                  {GROWTH_CATEGORIES.map((c) => (
                    <th key={c} className="py-2 pr-3 text-right font-medium">
                      <span className="inline-flex items-center gap-1.5">
                        <CategoryDot category={c} /> {c}
                      </span>
                    </th>
                  ))}
                  <th className="py-2 text-right font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      <CategoryDot category="Spor" /> Spor
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {weeks.map((w) => {
                  const cat = (name: string) => w.categories.find((c) => c.category === name);
                  return (
                    <tr key={w.weekStart} className="border-b border-line last:border-0">
                      <td className="py-2 pr-3 whitespace-nowrap">
                        {formatShort(w.weekStart)} – {formatShort(addDays(w.weekStart, 6))}
                      </td>
                      <td className="py-2 pr-3 text-right">{pct(rate(w.totals))}</td>
                      {GROWTH_CATEGORIES.map((c) => (
                        <td key={c} className="py-2 pr-3 text-right whitespace-nowrap">
                          {formatMinutes(cat(c)?.minutesDone ?? 0)}
                        </td>
                      ))}
                      <td className="py-2 text-right whitespace-nowrap">
                        {cat("Spor")?.done ?? 0}/{cat("Spor")?.planned ?? 0}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* En çok kaçırılanlar */}
      {missed.length > 0 && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <TriangleAlert className="size-4 text-ink-2" /> En çok kaçırılanlar
          </h2>
          <ul className="divide-y divide-line">
            {missed.map((t) => (
              <li key={`${t.category}-${t.title}`} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="flex min-w-0 items-center gap-2">
                  <CategoryDot category={t.category} />
                  <span className="truncate">{t.title}</span>
                </span>
                <span className="shrink-0 text-ink-2 tabular-nums">
                  {t.planned - t.done} kez kaçtı · {t.done}/{t.planned}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Notlar */}
      {notes.length > 0 && (
        <Card>
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <NotebookPen className="size-4 text-ink-2" /> Günlük notlar
          </h2>
          <ul className="space-y-3">
            {notes.map((d) => (
              <li key={d.date} className="text-sm">
                <Link href={`/?d=${d.date}`} className="text-xs font-medium text-ink-2 hover:text-ink">
                  {formatLong(d.date)}
                </Link>
                <p className="mt-0.5 whitespace-pre-wrap">{d.note}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <p className="flex items-center justify-center gap-1.5 pt-2 text-xs text-muted">
        <CalendarRange className="size-3.5" /> Hesaplanan günler: {coverage} ({days.length} gün)
      </p>
    </div>
  );
}

/* ------------------------------------------------------------------ */

function ReportHeader({ range }: { range: ReportRange }) {
  return (
    <div className="space-y-3">
      <header className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted uppercase">{range.label}</p>
          <h1 className="text-2xl font-semibold tracking-tight">Rapor</h1>
          <p className="text-sm text-ink-2">
            {formatShort(range.from)} – {formatShort(range.to)} {range.to.slice(0, 4)}
          </p>
        </div>
        <a
          href={`/api/export?from=${range.from}&to=${range.to}`}
          className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2"
        >
          <Download className="size-4" /> CSV indir
        </a>
      </header>
      <nav aria-label="Tarih aralığı" className="flex flex-wrap items-start gap-1.5">
        {PRESETS.map((p) => {
          const active = range.key === p.key;
          return (
            <Link
              key={p.key}
              href={`/rapor?aralik=${p.key}`}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-8 items-center rounded-full border px-3 text-sm transition-colors",
                active ? "border-ink bg-ink text-page" : "border-line bg-surface text-ink-2 hover:text-ink",
              )}
            >
              {p.label}
            </Link>
          );
        })}
        <details className="group" open={range.key === "ozel"}>
          <summary
            className={cn(
              "inline-flex h-8 cursor-pointer list-none items-center rounded-full border px-3 text-sm transition-colors [&::-webkit-details-marker]:hidden",
              range.key === "ozel" ? "border-ink bg-ink text-page" : "border-line bg-surface text-ink-2 hover:text-ink",
            )}
          >
            Özel aralık
          </summary>
          <form method="get" action="/rapor" className="mt-2 flex flex-wrap items-end gap-2">
            <label className="text-xs text-ink-2">
              Başlangıç
              <input
                type="date"
                name="bas"
                required
                defaultValue={range.from}
                className="mt-1 block h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
              />
            </label>
            <label className="text-xs text-ink-2">
              Bitiş
              <input
                type="date"
                name="bit"
                required
                defaultValue={range.to}
                className="mt-1 block h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink"
              />
            </label>
            <button type="submit" className="h-9 rounded-lg bg-ink px-3 text-sm font-medium text-page hover:opacity-90">
              Uygula
            </button>
          </form>
        </details>
      </nav>
    </div>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-baseline p-8 text-center text-sm text-ink-2">{children}</p>
  );
}

function Stat({ label, value, sub, delta }: { label: string; value: string; sub?: string; delta?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <p className="text-sm text-ink-2">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight">{value}</p>
      {sub && <p className="mt-0.5 text-xs text-ink-2">{sub}</p>}
      {delta}
    </div>
  );
}

function Delta({ current, previous }: { current: number | null; previous: number | null }) {
  if (current === null || previous === null) {
    return <p className="mt-0.5 text-xs text-ink-2">Karşılaştırma için önceki dönem yok</p>;
  }
  const diff = Math.round((current - previous) * 100);
  if (diff === 0) return <p className="mt-0.5 text-xs text-ink-2">Önceki dönemle aynı</p>;
  const up = diff > 0;
  return (
    <p className={cn("mt-0.5 flex items-center gap-1 text-xs font-medium", up ? "text-good" : "text-bad")}>
      {up ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />}
      {Math.abs(diff)} puan {up ? "artış" : "düşüş"}
      <span className="sr-only"> önceki döneme göre</span>
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Günlük sütun grafiği                                                */
/* ------------------------------------------------------------------ */

function DailyChart({ dates, byDate }: { dates: string[]; byDate: Map<string, DayView> }) {
  const n = dates.length;
  const gap = n > 120 ? 0 : n > 45 ? 1 : 2;
  const label = (d: string, i: number) => {
    if (n <= 14) return WEEKDAYS_SHORT[weekdayIndex(d)];
    return weekdayIndex(d) === 0 || i === 0 ? formatDM(d) : "";
  };
  const PLOT = 150;

  return (
    <figure aria-label="Günlük tamamlama oranı grafiği" className="relative">
      <div className="relative" style={{ height: PLOT }}>
        {[100, 50, 0].map((v) => (
          <div
            key={v}
            className={cn("absolute inset-x-0 border-t", v === 0 ? "border-baseline" : "border-grid")}
            style={{ top: `${100 - v}%` }}
          >
            <span className="absolute -top-2 left-0 bg-surface pr-1 text-[10px] leading-none text-muted tabular-nums">
              %{v}
            </span>
          </div>
        ))}
        <div className="absolute inset-0 flex items-end pl-8" style={{ gap }}>
          {dates.map((d, i) => {
            const day = byDate.get(d);
            const t = day ? dayTotals(day) : null;
            const r = t && t.planned ? t.done / t.planned : null;
            const tip = t
              ? `${formatShort(d)} ${WEEKDAYS[weekdayIndex(d)]}: ${t.done}/${t.planned}${r !== null ? ` · ${pct(r)}` : ""}`
              : `${formatShort(d)} ${WEEKDAYS[weekdayIndex(d)]}: kayıt yok`;
            const align = i < n * 0.2 ? "left-0" : i > n * 0.8 ? "right-0" : "left-1/2 -translate-x-1/2";
            return (
              <Link
                key={d}
                href={`/?d=${d}`}
                aria-label={tip}
                className="group relative flex h-full min-w-0 flex-1 items-end justify-center outline-none"
              >
                {r !== null && r > 0 && (
                  <span
                    className="block w-full max-w-6 rounded-t-[4px] bg-accent transition-opacity group-hover:opacity-75 group-focus-visible:opacity-75"
                    style={{ height: `${r * 100}%` }}
                  />
                )}
                {/* %0 olan gün "kayıt yok" ile karışmasın: tabanda ince işaret */}
                {r === 0 && <span className="mb-px block h-[3px] w-full max-w-6 rounded-full bg-muted/60" />}
                <span
                  className={cn(
                    "pointer-events-none absolute -top-1 z-10 hidden -translate-y-full rounded-lg bg-ink px-2 py-1 text-xs whitespace-nowrap text-page shadow-lg group-hover:block group-focus-visible:block",
                    align,
                  )}
                >
                  {tip}
                </span>
              </Link>
            );
          })}
        </div>
      </div>
      <div className="mt-1.5 flex pl-8" style={{ gap }}>
        {dates.map((d, i) => (
          <span key={d} className="min-w-0 flex-1 overflow-visible text-center text-[10px] whitespace-nowrap text-muted">
            {label(d, i)}
          </span>
        ))}
      </div>
    </figure>
  );
}

function DailyTable({ days }: { days: DayView[] }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-xs text-ink-2 hover:text-ink">Tablo olarak göster</summary>
      <div className="mt-2 max-h-72 overflow-y-auto">
        <table className="w-full text-left tabular-nums">
          <thead className="sticky top-0 bg-surface">
            <tr className="border-b border-line text-xs text-ink-2">
              <th className="py-1.5 font-medium">Gün</th>
              <th className="py-1.5 text-right font-medium">Yapılan</th>
              <th className="py-1.5 text-right font-medium">Oran</th>
              <th className="py-1.5 text-right font-medium">Süre</th>
            </tr>
          </thead>
          <tbody>
            {days.map((d) => {
              const t = dayTotals(d);
              return (
                <tr key={d.date} className="border-b border-line last:border-0">
                  <td className="py-1.5">
                    <Link href={`/?d=${d.date}`} className="hover:underline">
                      {formatLong(d.date)}
                    </Link>
                  </td>
                  <td className="py-1.5 text-right">
                    {t.done}/{t.planned}
                  </td>
                  <td className="py-1.5 text-right">{pct(rate(t))}</td>
                  <td className="py-1.5 text-right">{formatMinutes(t.minutesDone)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </details>
  );
}

/* ------------------------------------------------------------------ */
/* Takvim ısı haritası                                                 */
/* ------------------------------------------------------------------ */

function heatStep(r: number): number {
  if (r <= 0) return 0;
  if (r >= 1) return 5;
  if (r < 0.25) return 1;
  if (r < 0.5) return 2;
  if (r < 0.75) return 3;
  return 4;
}

function Heatmap({
  from,
  to,
  today,
  byDate,
}: {
  from: string;
  to: string;
  today: string;
  byDate: Map<string, DayView>;
}) {
  const weeks: string[][] = [];
  for (let ws = startOfWeek(from); ws <= endOfWeek(to); ws = addDays(ws, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(ws, i)));
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[300px] table-fixed border-separate" style={{ borderSpacing: 3 }}>
        <thead>
          <tr>
            <th className="w-14" />
            {WEEKDAYS_SHORT.map((w) => (
              <th key={w} className="text-[10px] font-medium text-muted">
                {w}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((week) => (
            <tr key={week[0]}>
              <td className="pr-1 text-right text-[10px] whitespace-nowrap text-muted tabular-nums">{formatShort(week[0])}</td>
              {week.map((d) => {
                if (d < from || d > to) return <td key={d} />;
                if (d > today) {
                  return (
                    <td key={d} className="p-0">
                      <span title={`${formatLong(d)}: henüz gelmedi`} className="block h-7 rounded-md bg-surface-2/60" />
                    </td>
                  );
                }
                const day = byDate.get(d);
                const t = day ? dayTotals(day) : null;
                const r = t && t.planned ? t.done / t.planned : null;
                const tip = t
                  ? `${formatLong(d)}: ${t.done}/${t.planned}${r !== null ? ` · ${pct(r)}` : ""}`
                  : `${formatLong(d)}: kayıt yok`;
                return (
                  <td key={d} className="p-0">
                    <Link
                      href={`/?d=${d}`}
                      title={tip}
                      aria-label={tip}
                      className={cn(
                        "block h-7 rounded-md transition-opacity hover:opacity-80",
                        r === null && "border border-dashed border-baseline",
                      )}
                      style={r === null ? undefined : { background: `var(--seq-${heatStep(r)})` }}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function HeatLegend() {
  return (
    <span className="flex items-center gap-1 text-[10px] text-muted" aria-label="Renk ölçeği: açık az, koyu çok">
      %0
      {[0, 1, 2, 3, 4, 5].map((s) => (
        <span key={s} className="size-3 rounded-[3px]" style={{ background: `var(--seq-${s})` }} />
      ))}
      %100
      <span className="ml-2 size-3 rounded-[3px] border border-dashed border-baseline" /> kayıt yok
    </span>
  );
}
