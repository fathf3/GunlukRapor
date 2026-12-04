import { normalizeCategory } from "./categories";
import { datesBetween, isISODate, isTime, sortTasks, todayInTZ, weekdayIndex } from "./dates";
import { defaultProgram } from "./default-program";
import { newId } from "./id";
import { getKV } from "./kv";
import type { DayRecord, DayTask, DayView, Meta, Program, Task } from "./types";

const PROGRAM_KEY = "program";
const META_KEY = "meta";
const dayKey = (date: string) => `day:${date}`;

export class ValidationError extends Error {}

export const appTimeZone = () => process.env.APP_TZ || "Europe/Istanbul";
export const serverToday = () => todayInTZ(appTimeZone());

/* ------------------------------------------------------------------ */
/* Doğrulama                                                           */
/* ------------------------------------------------------------------ */

function str(v: unknown, max: number, trim = true): string {
  if (typeof v !== "string") return "";
  return (trim ? v.trim() : v).slice(0, max);
}

function sanitizeTask(raw: unknown): Task | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, 200);
  if (!title) return null;
  return {
    id: str(r.id, 64) || newId(),
    start: isTime(r.start) ? r.start : "",
    end: isTime(r.end) ? r.end : "",
    title,
    category: normalizeCategory(str(r.category, 40)),
  };
}

function sanitizeDayTask(raw: unknown): DayTask | null {
  const base = sanitizeTask(raw);
  if (!base) return null;
  const r = raw as Record<string, unknown>;
  const task: DayTask = { ...base, done: r.done === true };
  if (isISODate(r.movedTo)) {
    task.movedTo = r.movedTo;
    task.done = false;
    const movedTaskId = str(r.movedTaskId, 64);
    if (movedTaskId) task.movedTaskId = movedTaskId;
  }
  if (isISODate(r.movedFrom)) task.movedFrom = r.movedFrom;
  return task;
}

function uniqueIds<T extends { id: string }>(tasks: T[]): T[] {
  const seen = new Set<string>();
  return tasks.map((t) => {
    const out = seen.has(t.id) ? { ...t, id: newId() } : t;
    seen.add(out.id);
    return out;
  });
}

function sanitizeProgram(raw: unknown): Program {
  const r = (raw ?? {}) as Record<string, unknown>;
  const days = Array.isArray(r.days) ? r.days : [];
  return {
    days: Array.from({ length: 7 }, (_, i) => {
      const list = Array.isArray(days[i]) ? (days[i] as unknown[]) : [];
      const tasks = list.slice(0, 60).map(sanitizeTask).filter((t): t is Task => t !== null);
      return uniqueIds(sortTasks(tasks));
    }),
    rules: (Array.isArray(r.rules) ? r.rules : [])
      .map((x) => str(x, 300))
      .filter(Boolean)
      .slice(0, 30),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : undefined,
  };
}

function sanitizeDay(raw: unknown, date: string): DayRecord {
  const r = (raw ?? {}) as Record<string, unknown>;
  const tasks = (Array.isArray(r.tasks) ? r.tasks : [])
    .slice(0, 100)
    .map(sanitizeDayTask)
    .filter((t): t is DayTask => t !== null);
  return {
    date,
    tasks: uniqueIds(tasks),
    note: str(r.note, 5000, false),
    updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : undefined,
  };
}

/* ------------------------------------------------------------------ */
/* Program                                                             */
/* ------------------------------------------------------------------ */

export async function getProgram(): Promise<Program> {
  const stored = await getKV().get<Program>(PROGRAM_KEY);
  return stored ? sanitizeProgram(stored) : defaultProgram();
}

export async function saveProgram(raw: unknown): Promise<Program> {
  const program = { ...sanitizeProgram(raw), updatedAt: new Date().toISOString() };
  await getKV().set(PROGRAM_KEY, program);
  return program;
}

export async function resetProgram(): Promise<Program> {
  await getKV().del(PROGRAM_KEY);
  return defaultProgram();
}

export function tasksFromProgram(program: Program, date: string): DayTask[] {
  return program.days[weekdayIndex(date)].map((t) => ({ ...t, done: false }));
}

/* ------------------------------------------------------------------ */
/* Günler                                                              */
/* ------------------------------------------------------------------ */

function toView(date: string, stored: unknown, program: Program | null): DayView {
  if (stored) return { ...sanitizeDay(stored, date), saved: true };
  return { date, tasks: program ? tasksFromProgram(program, date) : [], note: "", saved: false };
}

export async function getDay(date: string): Promise<DayView> {
  if (!isISODate(date)) throw new ValidationError("Geçersiz tarih");
  const stored = await getKV().get<DayRecord>(dayKey(date));
  return toView(date, stored, stored ? null : await getProgram());
}

export async function getRange(from: string, to: string): Promise<DayView[]> {
  if (!isISODate(from) || !isISODate(to) || from > to) throw new ValidationError("Geçersiz tarih aralığı");
  const [program, rows] = await Promise.all([
    getProgram(),
    getKV().range<DayRecord>(dayKey(from), dayKey(to)),
  ]);
  const byDate = new Map(rows.map((r) => [r.key.slice(4), r.value]));
  return datesBetween(from, to).map((d) => toView(d, byDate.get(d), program));
}

export async function saveDay(raw: unknown): Promise<DayView> {
  const date = (raw as { date?: unknown } | null)?.date;
  if (!isISODate(date)) throw new ValidationError("Geçersiz tarih");
  const record: DayRecord = { ...sanitizeDay(raw, date), updatedAt: new Date().toISOString() };
  await getKV().set(dayKey(date), record);
  await touchStartDate(date);
  return { ...record, saved: true };
}

export async function resetDay(date: string): Promise<DayView> {
  if (!isISODate(date)) throw new ValidationError("Geçersiz tarih");
  await getKV().del(dayKey(date));
  return getDay(date);
}

/* ------------------------------------------------------------------ */
/* Görev taşıma (erteleme)                                             */
/* ------------------------------------------------------------------ */

export async function moveTasks(
  from: string,
  to: string,
  taskIds: string[],
  addToSource: unknown[] = [],
): Promise<{ from: DayView; to: DayView }> {
  if (!isISODate(from) || !isISODate(to)) throw new ValidationError("Geçersiz tarih");
  if (from === to) throw new ValidationError("Görev aynı güne taşınamaz");
  const src = await getDay(from);
  const ids = new Set(taskIds);
  const moving = src.tasks.filter((t) => ids.has(t.id) && !t.movedTo);
  if (moving.length === 0 && addToSource.length === 0) throw new ValidationError("Taşınacak görev bulunamadı");

  const dst = await getDay(to);
  const copies = new Map<string, DayTask>();
  for (const t of moving) {
    copies.set(t.id, {
      id: newId(),
      start: t.start,
      end: t.end,
      title: t.title,
      category: t.category,
      done: false,
      movedFrom: from,
    });
  }
  const srcTasks: DayTask[] = src.tasks.map((t) => {
    const copy = copies.get(t.id);
    return copy ? { ...t, done: false, movedTo: to, movedTaskId: copy.id } : t;
  });
  const extra = addToSource.map(sanitizeDayTask).filter((t): t is DayTask => t !== null);

  const savedTo = await saveDay({ ...dst, tasks: [...dst.tasks, ...copies.values()] });
  const savedFrom = await saveDay({ ...src, tasks: [...srcTasks, ...extra] });
  return { from: savedFrom, to: savedTo };
}

export async function undoMove(from: string, taskId: string): Promise<{ from: DayView; to: DayView }> {
  const src = await getDay(from);
  const task = src.tasks.find((t) => t.id === taskId);
  if (!task?.movedTo) throw new ValidationError("Taşınmış görev bulunamadı");
  const dst = await getDay(task.movedTo);
  const copy = dst.tasks.find((t) => t.id === task.movedTaskId);
  if (copy?.done) throw new ValidationError("Görev taşındığı gün tamamlanmış; geri alınamaz.");

  const savedTo = await saveDay({ ...dst, tasks: dst.tasks.filter((t) => t.id !== task.movedTaskId) });
  const savedFrom = await saveDay({
    ...src,
    tasks: src.tasks.map((t) =>
      t.id === taskId ? { ...t, movedTo: undefined, movedTaskId: undefined } : t,
    ),
  });
  return { from: savedFrom, to: savedTo };
}

/* ------------------------------------------------------------------ */
/* Meta                                                                */
/* ------------------------------------------------------------------ */

let knownStart: string | null = null;

async function touchStartDate(date: string) {
  const today = serverToday();
  const candidate = date < today ? date : today;
  if (knownStart && knownStart <= candidate) return;
  const kv = getKV();
  const meta = await kv.get<Meta>(META_KEY);
  if (meta?.startDate && meta.startDate <= candidate) {
    knownStart = meta.startDate;
    return;
  }
  await kv.set<Meta>(META_KEY, { startDate: candidate });
  knownStart = candidate;
}

export async function getStartDate(): Promise<string | null> {
  const meta = await getKV().get<Meta>(META_KEY);
  return meta?.startDate ?? null;
}
