import type { Task } from "./types";

export const WEEKDAYS = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const WEEKDAYS_SHORT = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];
export const MONTHS = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

function toUTC(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function toISO(d: Date): string {
  return d.toISOString().slice(0, 10);
}

const pad = (n: number) => String(n).padStart(2, "0");

export function isISODate(s: unknown): s is string {
  return typeof s === "string" && ISO_RE.test(s) && toISO(toUTC(s)) === s;
}

export function isTime(s: unknown): s is string {
  return typeof s === "string" && TIME_RE.test(s);
}

export function addDays(iso: string, n: number): string {
  const d = toUTC(iso);
  d.setUTCDate(d.getUTCDate() + n);
  return toISO(d);
}

/** 0 = Pazartesi ... 6 = Pazar */
export function weekdayIndex(iso: string): number {
  return (toUTC(iso).getUTCDay() + 6) % 7;
}

export function startOfWeek(iso: string): string {
  return addDays(iso, -weekdayIndex(iso));
}

export function endOfWeek(iso: string): string {
  return addDays(startOfWeek(iso), 6);
}

export function startOfMonth(iso: string): string {
  return iso.slice(0, 8) + "01";
}

export function endOfMonth(iso: string): string {
  const [y, m] = iso.split("-").map(Number);
  return toISO(new Date(Date.UTC(y, m, 0)));
}

export function diffDays(from: string, to: string): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000);
}

export function datesBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to && out.length < 1000; d = addDays(d, 1)) out.push(d);
  return out;
}

/** Bir sonraki Pazar (bugün Pazar ise bir sonraki hafta). */
export function nextSunday(iso: string): string {
  const wd = weekdayIndex(iso);
  return addDays(iso, wd === 6 ? 7 : 6 - wd);
}

/** Tarayıcının yerel saatine göre bugün. */
export function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Sunucuda, verilen saat dilimine göre bugün. */
export function todayInTZ(tz = "Europe/Istanbul"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/** "4 Aralık 2026, Cuma" */
export function formatLong(iso: string, withYear = false): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${withYear ? " " + y : ""}, ${WEEKDAYS[weekdayIndex(iso)]}`;
}

/** "4 Ara" */
export function formatShort(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

/** "04.12" */
export function formatDM(iso: string): string {
  const [, m, d] = iso.split("-");
  return `${d}.${m}`;
}

export function timeToMinutes(t: string): number | null {
  if (!isTime(t)) return null;
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

/** Görevin planlanan süresi (dakika). Saat yoksa 0. */
export function taskMinutes(task: Pick<Task, "start" | "end">): number {
  const s = timeToMinutes(task.start);
  const e = timeToMinutes(task.end);
  if (s === null || e === null) return 0;
  return e >= s ? e - s : e + 1440 - s;
}

export function formatMinutes(min: number): string {
  if (min <= 0) return "0 dk";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m} dk`;
  if (m === 0) return `${h} sa`;
  return `${h} sa ${m} dk`;
}

/** "08:05–08:30", "20:30 sonrası" ya da "Serbest" */
export function formatTimeRange(task: Pick<Task, "start" | "end">): string {
  if (task.start && task.end) return `${task.start}–${task.end}`;
  if (task.start) return `${task.start} sonrası`;
  if (task.end) return `${task.end}'e kadar`;
  return "Serbest";
}

/** Başlangıç saatine göre sıralar; saati olmayanlar sona (kendi sıralarıyla). */
export function sortTasks<T extends Pick<Task, "start" | "end">>(tasks: T[]): T[] {
  return tasks
    .map((t, i) => ({ t, i }))
    .sort((a, b) => {
      const ka = timeToMinutes(a.t.start) ?? timeToMinutes(a.t.end) ?? 10_000;
      const kb = timeToMinutes(b.t.start) ?? timeToMinutes(b.t.end) ?? 10_000;
      return ka - kb || a.i - b.i;
    })
    .map((x) => x.t);
}
