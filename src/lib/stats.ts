import { compareCategories } from "./categories";
import { startOfWeek, taskMinutes, weekdayIndex } from "./dates";
import type { DayTask, DayView } from "./types";

export type Totals = {
  planned: number;
  done: number;
  minutesPlanned: number;
  minutesDone: number;
};

export const emptyTotals = (): Totals => ({ planned: 0, done: 0, minutesPlanned: 0, minutesDone: 0 });

/** Başka güne taşınan görevler o günün istatistiğine girmez. */
export const countable = (tasks: DayTask[]) => tasks.filter((t) => !t.movedTo);

function addTask(t: Totals, task: DayTask) {
  const m = taskMinutes(task);
  t.planned += 1;
  t.minutesPlanned += m;
  if (task.done) {
    t.done += 1;
    t.minutesDone += m;
  }
}

export function mergeTotals(a: Totals, b: Totals): Totals {
  return {
    planned: a.planned + b.planned,
    done: a.done + b.done,
    minutesPlanned: a.minutesPlanned + b.minutesPlanned,
    minutesDone: a.minutesDone + b.minutesDone,
  };
}

export function rate(t: Totals): number | null {
  return t.planned > 0 ? t.done / t.planned : null;
}

export function pct(r: number | null): string {
  return r === null ? "—" : `%${Math.round(r * 100)}`;
}

export function dayTotals(day: Pick<DayView, "tasks">): Totals {
  const t = emptyTotals();
  for (const task of countable(day.tasks)) addTask(t, task);
  return t;
}

export function sumTotals(days: Pick<DayView, "tasks">[]): Totals {
  return days.map(dayTotals).reduce(mergeTotals, emptyTotals());
}

export type CategoryTotals = Totals & { category: string };

export function byCategory(days: Pick<DayView, "tasks">[]): CategoryTotals[] {
  const map = new Map<string, Totals>();
  for (const day of days) {
    for (const task of countable(day.tasks)) {
      if (!map.has(task.category)) map.set(task.category, emptyTotals());
      addTask(map.get(task.category)!, task);
    }
  }
  return [...map.entries()]
    .map(([category, t]) => ({ category, ...t }))
    .sort((a, b) => compareCategories(a.category, b.category));
}

/** 0 = Pazartesi ... 6 = Pazar */
export function byWeekday(days: DayView[]): Totals[] {
  const out = Array.from({ length: 7 }, emptyTotals);
  for (const day of days) {
    const t = out[weekdayIndex(day.date)];
    for (const task of countable(day.tasks)) addTask(t, task);
  }
  return out;
}

export type TaskTotals = Totals & { title: string; category: string };

export function byTask(days: DayView[]): TaskTotals[] {
  const map = new Map<string, TaskTotals>();
  for (const day of days) {
    for (const task of countable(day.tasks)) {
      const key = `${task.category}\u0000${task.title.toLocaleLowerCase("tr")}`;
      if (!map.has(key)) map.set(key, { title: task.title, category: task.category, ...emptyTotals() });
      addTask(map.get(key)!, task);
    }
  }
  return [...map.values()];
}

export type WeekSummary = {
  weekStart: string;
  days: DayView[];
  totals: Totals;
  categories: CategoryTotals[];
};

export function byWeek(days: DayView[]): WeekSummary[] {
  const map = new Map<string, DayView[]>();
  for (const day of days) {
    const ws = startOfWeek(day.date);
    if (!map.has(ws)) map.set(ws, []);
    map.get(ws)!.push(day);
  }
  return [...map.entries()].map(([weekStart, list]) => ({
    weekStart,
    days: list,
    totals: sumTotals(list),
    categories: byCategory(list),
  }));
}

export type Chain = { category: string; current: number; best: number; occurrences: number };

/**
 * "Zinciri kırma": bir kategorinin planlandığı her günde en az bir görevi
 * yapıldıysa zincir uzar. Planlanmadığı günler zinciri etkilemez.
 * Bugün henüz bitmediği için bugün yapılmamışsa zincir kırılmış sayılmaz.
 */
export function chains(days: DayView[], today: string): Chain[] {
  const state = new Map<string, Chain>();
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (day.date > today) continue;
    const perCat = new Map<string, boolean>();
    for (const task of countable(day.tasks)) {
      perCat.set(task.category, (perCat.get(task.category) ?? false) || task.done);
    }
    for (const [category, anyDone] of perCat) {
      if (!state.has(category)) state.set(category, { category, current: 0, best: 0, occurrences: 0 });
      const c = state.get(category)!;
      if (anyDone) {
        c.occurrences += 1;
        c.current += 1;
        c.best = Math.max(c.best, c.current);
      } else if (day.date !== today) {
        c.occurrences += 1;
        c.current = 0;
      }
    }
  }
  return [...state.values()].sort((a, b) => compareCategories(a.category, b.category));
}
