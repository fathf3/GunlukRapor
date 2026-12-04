"use client";

import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  CornerUpRight,
  Lightbulb,
  LoaderCircle,
  Pencil,
  Plus,
  RotateCcw,
  StickyNote,
  Trash,
  Undo2,
  Users,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { allCategories, categoryColor } from "@/lib/categories";
import { ApiError, api } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import {
  addDays,
  diffDays,
  formatLong,
  formatMinutes,
  formatShort,
  formatTimeRange,
  isISODate,
  localToday,
  nextSunday,
  sortTasks,
  startOfWeek,
  taskMinutes,
  timeToMinutes,
  WEEKDAYS,
  WEEKDAYS_SHORT,
  weekdayIndex,
} from "@/lib/dates";
import { newId } from "@/lib/id";
import { byCategory, dayTotals } from "@/lib/stats";
import type { DayTask, DayView, Program } from "@/lib/types";
import { ErrorNotice } from "./notices";
import { Button, Card, CategoryLabel, Meter } from "./primitives";
import { TaskEditor, type TaskDraft } from "./task-editor";
import { Menu, Sheet, Toast, useToast } from "./ui";

type SaveState = "idle" | "saving" | "saved" | "error";
type EditorState = { mode: "add" } | { mode: "edit"; task: DayTask } | null;

const NON_GOAL_CATEGORIES = ["Sosyal", "Plan", "Dinlenme"];
const short = (s: string) => (s.length > 32 ? s.slice(0, 31) + "…" : s);
const dayName = (iso: string) => `${formatShort(iso)} ${WEEKDAYS[weekdayIndex(iso)]}`;

function relativeLabel(date: string, today: string): string {
  const n = diffDays(today, date);
  if (n === 0) return "Bugün";
  if (n === -1) return "Dün";
  if (n === 1) return "Yarın";
  return n < 0 ? `${-n} gün önce` : `${n} gün sonra`;
}

export function DayTracker() {
  const searchParams = useSearchParams();
  const [today, setToday] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [day, setDayState] = useState<DayView | null>(null);
  const [week, setWeekState] = useState<DayView[] | null>(null);
  const [program, setProgram] = useState<Program | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [busy, setBusy] = useState(false);
  const [editor, setEditor] = useState<EditorState>(null);
  const [moving, setMoving] = useState<DayTask | null>(null);
  const [eveningOpen, setEveningOpen] = useState(false);
  const [nowMin, setNowMin] = useState<number | null>(null);
  const { toast, show: showToast, hide: hideToast } = useToast();

  const dayRef = useRef<DayView | null>(null);
  const weekRef = useRef<DayView[] | null>(null);
  /** Gün başına yerel düzenleme sayacı: yüklenen veri yerel değişikliği ezmesin. */
  const edits = useRef(new Map<string, number>());
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const queues = useRef(new Map<string, { inFlight: boolean; pending: DayView | null }>());
  const failed = useRef(new Map<string, DayView>());
  const idleWaiters = useRef<(() => void)[]>([]);

  /* ---------------- durum yardımcıları ---------------- */

  function setWeek(w: DayView[] | null) {
    weekRef.current = w;
    setWeekState(w);
  }

  function patchWeek(d: DayView) {
    const w = weekRef.current;
    if (w?.some((x) => x.date === d.date)) setWeek(w.map((x) => (x.date === d.date ? d : x)));
  }

  function showDay(d: DayView) {
    dayRef.current = d;
    setDayState(d);
    patchWeek(d);
  }

  /** Sunucudan dönen günü uygula (görünen gün ise ekrana, haftadaysa şeride). */
  function applyServerDay(d: DayView) {
    edits.current.set(d.date, (edits.current.get(d.date) ?? 0) + 1);
    if (dayRef.current?.date === d.date) {
      dayRef.current = d;
      setDayState(d);
    }
    patchWeek(d);
  }

  /* ---------------- kayıt kuyruğu (gün başına sıralı) ---------------- */

  const isIdle = () => [...queues.current.values()].every((q) => !q.inFlight && !q.pending);

  function pump(d: string) {
    const q = queues.current.get(d);
    if (!q || q.inFlight || !q.pending) return;
    const rec = q.pending;
    q.pending = null;
    q.inFlight = true;
    setSaveState("saving");
    api
      .saveDay({ date: rec.date, tasks: rec.tasks, note: rec.note })
      .then(() => {
        failed.current.delete(d);
        const cur = dayRef.current;
        if (cur && cur.date === d && !cur.saved) showDay({ ...cur, saved: true });
      })
      .catch((err: unknown) => {
        failed.current.set(d, rec);
        showToast(
          {
            tone: "error",
            message: `Kaydedilemedi: ${err instanceof Error ? err.message : "bilinmeyen hata"}`,
            action: { label: "Tekrar dene", onClick: retryFailed },
          },
          12000,
        );
      })
      .finally(() => {
        q.inFlight = false;
        if (q.pending) return pump(d);
        if (isIdle()) {
          setSaveState(failed.current.size ? "error" : "saved");
          idleWaiters.current.splice(0).forEach((resolve) => resolve());
        }
      });
  }

  function enqueue(d: DayView) {
    let q = queues.current.get(d.date);
    if (!q) {
      q = { inFlight: false, pending: null };
      queues.current.set(d.date, q);
    }
    q.pending = d;
    pump(d.date);
  }

  function retryFailed() {
    for (const [d, rec] of [...failed.current]) {
      enqueue(dayRef.current?.date === d ? dayRef.current : rec);
    }
  }

  function whenIdle(): Promise<void> {
    if (isIdle()) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.current.push(resolve));
  }

  /** Yerel değişiklik: ekrana hemen uygula, arkadan kaydet. */
  function commit(mutate: (d: DayView) => DayView) {
    const cur = dayRef.current;
    if (!cur) return;
    const next = mutate(cur);
    edits.current.set(next.date, (edits.current.get(next.date) ?? 0) + 1);
    showDay(next);
    if (noteTimer.current) {
      clearTimeout(noteTimer.current);
      noteTimer.current = null;
    }
    enqueue(next);
  }

  function flushNote() {
    if (!noteTimer.current) return;
    clearTimeout(noteTimer.current);
    noteTimer.current = null;
    if (dayRef.current) enqueue(dayRef.current);
  }

  function changeNote(note: string) {
    const cur = dayRef.current;
    if (!cur) return;
    const next = { ...cur, note };
    edits.current.set(next.date, (edits.current.get(next.date) ?? 0) + 1);
    dayRef.current = next;
    setDayState(next);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => {
      noteTimer.current = null;
      if (dayRef.current) {
        patchWeek(dayRef.current);
        enqueue(dayRef.current);
      }
    }, 700);
  }

  const flushNoteRef = useRef(flushNote);
  flushNoteRef.current = flushNote;

  function goTo(d: string) {
    flushNote();
    setDate(d);
  }

  /* ---------------- efektler ---------------- */

  // İlk açılış: tarih URL'den (?d=) ya da bugün.
  useEffect(() => {
    const t = localToday();
    setToday(t);
    const d = searchParams.get("d");
    setDate(isISODate(d) ? d : t);

    const onVisibility = () => {
      if (document.visibilityState === "visible") setToday(localToday());
      else flushNoteRef.current();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      flushNoteRef.current();
      if (!isIdle()) e.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Seçili tarihi adres çubuğuna yaz (yenileyince aynı gün açılsın).
  useEffect(() => {
    if (!date || !today) return;
    window.history.replaceState(null, "", date === today ? "/" : `/?d=${date}`);
  }, [date, today]);

  useEffect(() => {
    api.getProgram().then(setProgram).catch(() => undefined);
  }, []);

  // Gün + hafta verisi
  useEffect(() => {
    if (!date) return;
    let cancelled = false;
    const ws = startOfWeek(date);
    const cachedWeek = weekRef.current && weekRef.current[0]?.date === ws ? weekRef.current : null;
    const cached = cachedWeek?.find((x) => x.date === date) ?? null;
    if (cached) {
      dayRef.current = cached;
      setDayState(cached);
      setLoading(false);
    } else {
      setLoading(true);
    }
    const startEdits = edits.current.get(date) ?? 0;

    Promise.all([api.getDay(date), cachedWeek ? Promise.resolve(null) : api.getDays(ws, addDays(ws, 6))])
      .then(([fresh, w]) => {
        if (cancelled) return;
        setLoadError(null);
        if (w) setWeek(w.days);
        if ((edits.current.get(date) ?? 0) === startEdits) {
          showDay(fresh);
        } else if (dayRef.current?.date === date) {
          patchWeek(dayRef.current);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(err instanceof ApiError ? err : new ApiError(String(err), 0));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, reloadKey]);

  // "Şimdi" göstergesi
  useEffect(() => {
    if (!date || date !== today) {
      setNowMin(null);
      return;
    }
    const tick = () => {
      const n = new Date();
      setNowMin(n.getHours() * 60 + n.getMinutes());
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [date, today]);

  const categories = useMemo(
    () =>
      allCategories([
        ...(program?.days.flat().map((t) => t.category) ?? []),
        ...(day?.tasks.map((t) => t.category) ?? []),
      ]),
    [program, day],
  );

  /* ---------------- işlemler ---------------- */

  function toggle(id: string) {
    commit((d) => ({
      ...d,
      tasks: d.tasks.map((t) => (t.id === id && !t.movedTo ? { ...t, done: !t.done } : t)),
    }));
  }

  function saveTask(draft: TaskDraft) {
    if (editor?.mode === "edit") {
      const id = editor.task.id;
      commit((d) => ({ ...d, tasks: d.tasks.map((t) => (t.id === id ? { ...t, ...draft } : t)) }));
    } else {
      commit((d) => ({ ...d, tasks: [...d.tasks, { ...draft, id: newId(), done: false }] }));
    }
    setEditor(null);
  }

  function deleteTask(task: DayTask) {
    const cur = dayRef.current;
    if (!cur) return;
    const index = cur.tasks.findIndex((t) => t.id === task.id);
    const d = cur.date;
    commit((x) => ({ ...x, tasks: x.tasks.filter((t) => t.id !== task.id) }));
    setEditor(null);
    showToast({
      message: "Görev silindi",
      action: {
        label: "Geri al",
        onClick: () => {
          if (dayRef.current?.date !== d) return;
          commit((x) => {
            const tasks = [...x.tasks];
            tasks.splice(Math.min(index, tasks.length), 0, task);
            return { ...x, tasks };
          });
        },
      },
    });
  }

  /** Sunucu tarafında birden çok günü değiştiren işlemler: önce bekleyen kayıtlar bitsin. */
  async function serverOp(fn: () => Promise<void>) {
    flushNote();
    setBusy(true);
    try {
      await whenIdle();
      await fn();
    } catch (err) {
      showToast({ tone: "error", message: err instanceof Error ? err.message : "İşlem başarısız" }, 8000);
    } finally {
      setBusy(false);
    }
  }

  function undoMove(from: string, taskId: string) {
    serverOp(async () => {
      const r = await api.undoMove(from, taskId);
      applyServerDay(r.from);
      applyServerDay(r.to);
    });
  }

  function moveTask(task: DayTask, to: string) {
    const from = dayRef.current?.date;
    setMoving(null);
    if (!from) return;
    serverOp(async () => {
      const r = await api.moveTasks({ from, to, taskIds: [task.id] });
      applyServerDay(r.from);
      applyServerDay(r.to);
      showToast({
        message: `“${short(task.title)}” ${dayName(to)} gününe taşındı`,
        action: { label: "Geri al", onClick: () => undoMove(from, task.id) },
      });
    });
  }

  function goingOut(ids: string[], to: string, addSocial: boolean) {
    const cur = dayRef.current;
    setEveningOpen(false);
    if (!cur) return;
    // Taşınan ilk görevin saati (en erken 18:00) — iş çıkışı buluşma varsayımı
    const firstStart = sortTasks(cur.tasks.filter((t) => ids.includes(t.id)))[0]?.start ?? "";
    const social: DayTask = {
      id: newId(),
      start: firstStart > "18:00" ? firstStart : "18:00",
      end: "",
      title: "Arkadaşlarla dışarı",
      category: "Sosyal",
      done: false,
    };
    if (ids.length === 0) {
      if (addSocial) commit((d) => ({ ...d, tasks: [...d.tasks, social] }));
      return;
    }
    serverOp(async () => {
      const r = await api.moveTasks({ from: cur.date, to, taskIds: ids, addToSource: addSocial ? [social] : [] });
      applyServerDay(r.from);
      applyServerDay(r.to);
      showToast({ message: `${ids.length} görev ${dayName(to)} gününe kaydırıldı. İyi eğlenceler!` });
    });
  }

  function resetDay() {
    const d = dayRef.current?.date;
    if (!d) return;
    const ok = window.confirm(
      "Bu günün işaretleri ve değişiklikleri silinecek, görevler programdan yeniden yüklenecek. Emin misin?",
    );
    if (!ok) return;
    serverOp(async () => applyServerDay(await api.resetDay(d)));
  }

  /* ---------------- görünüm ---------------- */

  if (!date || !today || !day) {
    if (loadError) {
      return <ErrorNotice message={loadError.message} code={loadError.code} onRetry={() => setReloadKey((k) => k + 1)} />;
    }
    return <DaySkeleton />;
  }

  const totals = dayTotals(day);
  const regular = sortTasks(day.tasks.filter((t) => !t.movedFrom));
  const carried = sortTasks(day.tasks.filter((t) => t.movedFrom));
  const nowTaskId =
    nowMin === null
      ? undefined
      : regular.find((t) => {
          const s = timeToMinutes(t.start);
          const e = timeToMinutes(t.end);
          return !t.movedTo && s !== null && e !== null && s <= nowMin && nowMin < e;
        })?.id;
  const allDone = totals.planned > 0 && totals.done === totals.planned;

  const rowMenu = (task: DayTask) => [
    { label: "Düzenle", icon: Pencil, onSelect: () => setEditor({ mode: "edit", task }) },
    { label: "Ertele / taşı", icon: CornerUpRight, onSelect: () => setMoving(task), hidden: task.done },
    { label: "Sil", icon: Trash, danger: true, onSelect: () => deleteTask(task) },
  ];

  const renderRow = (task: DayTask) => (
    <TaskRow
      key={task.id}
      task={task}
      isNow={task.id === nowTaskId}
      onToggle={() => toggle(task.id)}
      onUndoMove={() => undoMove(day.date, task.id)}
      menu={<Menu items={rowMenu(task)} label={`${task.title} için işlemler`} />}
    />
  );

  return (
    <>
      <div
        className={cn(
          "space-y-4 transition-opacity",
          (loading || busy) && "pointer-events-none opacity-60",
        )}
      >
        {/* Başlık + tarih gezinme */}
        <header className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted uppercase">
              {relativeLabel(date, today)}
              <SaveIndicator state={saveState} />
            </p>
            <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{formatLong(date)}</h1>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {date !== today && (
              <Button size="sm" variant="ghost" onClick={() => goTo(today)}>
                Bugün
              </Button>
            )}
            <IconButton label="Önceki gün" onClick={() => goTo(addDays(date, -1))}>
              <ChevronLeft className="size-5" />
            </IconButton>
            <DatePickerButton value={date} onChange={goTo} />
            <IconButton label="Sonraki gün" onClick={() => goTo(addDays(date, 1))}>
              <ChevronRight className="size-5" />
            </IconButton>
          </div>
        </header>

        {week && <WeekStrip week={week} selected={date} today={today} onSelect={goTo} />}

        {loadError && (
          <ErrorNotice message={loadError.message} code={loadError.code} onRetry={() => setReloadKey((k) => k + 1)} />
        )}

        {/* Günün ilerlemesi */}
        <Card>
          <div className="flex items-end justify-between gap-4">
            <div>
              <p className="text-3xl font-semibold tracking-tight">
                {totals.done}
                <span className="text-ink-2">/{totals.planned}</span>
              </p>
              <p className="text-sm text-ink-2">
                {allDone ? "Harika, bugünkü tüm görevler tamam!" : "görev tamamlandı"}
              </p>
            </div>
            <div className="text-right text-sm">
              <p className="text-ink-2">Planlanan süre</p>
              <p className="font-medium tabular-nums">
                {formatMinutes(totals.minutesDone)} / {formatMinutes(totals.minutesPlanned)}
              </p>
            </div>
          </div>
          <Meter value={totals.done} max={totals.planned} className="mt-3 h-2" label="Günün tamamlanma oranı" />
        </Card>

        {/* Görevler */}
        <section aria-label="Görevler">
          {regular.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-baseline p-6 text-center text-sm text-ink-2">
              Bu gün için planlanmış görev yok.
            </p>
          ) : (
            <ul className="space-y-2">{regular.map(renderRow)}</ul>
          )}
        </section>

        {carried.length > 0 && (
          <section aria-labelledby="carried-title" className="space-y-2">
            <h2 id="carried-title" className="pt-1 text-sm font-semibold">
              Telafi listesi <span className="font-normal text-ink-2">· başka günlerden taşınanlar</span>
            </h2>
            <ul className="space-y-2">{carried.map(renderRow)}</ul>
          </section>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => setEditor({ mode: "add" })}>
            <Plus className="size-4" /> Görev ekle
          </Button>
          <Button onClick={() => setEveningOpen(true)}>
            <Users className="size-4" /> Arkadaş daveti
          </Button>
        </div>

        {/* Not */}
        <Card>
          <label htmlFor="day-note" className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <StickyNote className="size-4 text-ink-2" /> Günün notu
          </label>
          <textarea
            id="day-note"
            rows={3}
            value={day.note}
            maxLength={5000}
            onChange={(e) => changeNote(e.target.value)}
            onBlur={flushNote}
            placeholder="Bugün ne öğrendin, kaç sayfa okudun, nasıl geçti?"
            className="w-full resize-y rounded-xl border border-line bg-page/60 p-3 text-sm outline-none transition-colors focus:border-accent"
          />
        </Card>

        {week && <WeeklyGoals week={week} />}

        {program && program.rules.length > 0 && <RuleTip rules={program.rules} date={date} />}

        {day.saved && (
          <div className="flex justify-center pt-2">
            <Button size="sm" variant="ghost" onClick={resetDay}>
              <RotateCcw className="size-3.5" /> Günü programa göre sıfırla
            </Button>
          </div>
        )}
      </div>

      <TaskEditor
        open={editor !== null}
        heading={editor?.mode === "edit" ? "Görevi düzenle" : `${formatShort(date)} için görev ekle`}
        initial={editor?.mode === "edit" ? editor.task : null}
        categories={categories}
        hint="Bu değişiklik yalnızca bu güne uygulanır. Her hafta tekrarlansın istiyorsan Program sayfasından ekle."
        onClose={() => setEditor(null)}
        onSave={saveTask}
        onDelete={editor?.mode === "edit" ? () => deleteTask(editor.task) : undefined}
      />
      {moving && (
        <MoveSheet key={moving.id} task={moving} from={date} today={today} onClose={() => setMoving(null)} onMove={(to) => moveTask(moving, to)} />
      )}
      {eveningOpen && (
        <EveningSheet day={day} today={today} onClose={() => setEveningOpen(false)} onConfirm={goingOut} />
      )}
      <Toast toast={toast} onClose={hideToast} />
    </>
  );
}

/* ================================================================== */
/* Alt bileşenler                                                      */
/* ================================================================== */

function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="grid size-9 place-items-center rounded-xl text-ink-2 hover:bg-surface-2 hover:text-ink"
    >
      {children}
    </button>
  );
}

function DatePickerButton({ value, onChange }: { value: string; onChange: (d: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className="relative">
      <IconButton
        label="Tarih seç"
        onClick={() => {
          const el = ref.current;
          if (!el) return;
          try {
            el.showPicker();
          } catch {
            el.focus();
          }
        }}
      >
        <CalendarDays className="size-5" />
      </IconButton>
      <input
        ref={ref}
        type="date"
        tabIndex={-1}
        aria-hidden
        value={value}
        onChange={(e) => isISODate(e.target.value) && onChange(e.target.value)}
        className="pointer-events-none absolute inset-0 opacity-0"
      />
    </span>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "saving")
    return (
      <span className="inline-flex items-center gap-1 normal-case tracking-normal">
        <LoaderCircle className="size-3 animate-spin" /> Kaydediliyor
      </span>
    );
  if (state === "saved")
    return (
      <span className="inline-flex items-center gap-1 normal-case tracking-normal">
        <Check className="size-3" /> Kaydedildi
      </span>
    );
  if (state === "error") return <span className="text-bad normal-case tracking-normal">Kaydedilemedi</span>;
  return null;
}

function WeekStrip({
  week,
  selected,
  today,
  onSelect,
}: {
  week: DayView[];
  selected: string;
  today: string;
  onSelect: (d: string) => void;
}) {
  return (
    <div className="grid grid-cols-7 gap-1.5" role="group" aria-label="Haftanın günleri">
      {week.map((d) => {
        const t = dayTotals(d);
        const ratio = t.planned ? t.done / t.planned : 0;
        const isSel = d.date === selected;
        const isToday = d.date === today;
        return (
          <button
            key={d.date}
            type="button"
            onClick={() => onSelect(d.date)}
            aria-pressed={isSel}
            aria-label={`${formatLong(d.date)}: ${t.done}/${t.planned} görev`}
            className={cn(
              "flex flex-col items-center gap-1 rounded-xl border px-1 pt-1.5 pb-2 transition-colors",
              isSel ? "border-ink bg-ink text-page" : "border-line bg-surface hover:bg-surface-2",
            )}
          >
            <span className={cn("text-[11px] font-medium", isSel ? "opacity-80" : "text-ink-2")}>
              {WEEKDAYS_SHORT[weekdayIndex(d.date)]}
            </span>
            <span className={cn("text-base leading-none font-semibold", isToday && !isSel && "text-accent")}>
              {Number(d.date.slice(8))}
            </span>
            <span
              className="mt-0.5 block h-1 w-7 overflow-hidden rounded-full"
              style={{ background: isSel ? "color-mix(in srgb, var(--page) 30%, transparent)" : "var(--grid)" }}
            >
              <span
                className="block h-full rounded-full"
                style={{ width: `${ratio * 100}%`, background: isSel ? "var(--page)" : "var(--accent)" }}
              />
            </span>
          </button>
        );
      })}
    </div>
  );
}

function TaskRow({
  task,
  isNow,
  onToggle,
  onUndoMove,
  menu,
}: {
  task: DayTask;
  isNow: boolean;
  onToggle: () => void;
  onUndoMove: () => void;
  menu: React.ReactNode;
}) {
  const moved = Boolean(task.movedTo);
  const minutes = taskMinutes(task);
  return (
    <li
      className={cn(
        "flex items-center gap-1 rounded-2xl border bg-surface pr-1.5 transition-colors",
        isNow && !task.done ? "border-accent" : "border-line",
        moved && "bg-transparent",
      )}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={task.done}
        disabled={moved}
        onClick={onToggle}
        className="flex min-w-0 flex-1 items-start gap-3 rounded-2xl p-3 text-left disabled:cursor-default"
      >
        <span
          className={cn(
            "mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-colors",
            task.done ? "border-accent bg-accent text-white" : moved ? "border-dashed border-baseline" : "border-baseline",
          )}
        >
          {task.done && <Check className="size-4" strokeWidth={3} />}
          {moved && <CornerUpRight className="size-3.5 text-muted" />}
        </span>
        <span className="min-w-0 flex-1">
          <span
            className={cn(
              "block text-[15px] leading-snug font-medium",
              (task.done || moved) && "text-muted",
              task.done && "line-through decoration-1",
            )}
          >
            {task.title}
          </span>
          <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-ink-2">
            <span className="tabular-nums">{formatTimeRange(task)}</span>
            <span aria-hidden className="text-muted">·</span>
            <CategoryLabel category={task.category} />
            {minutes > 0 && (
              <>
                <span aria-hidden className="text-muted">·</span>
                <span>{formatMinutes(minutes)}</span>
              </>
            )}
            {isNow && !task.done && (
              <span className="rounded-full bg-accent px-1.5 py-px text-[10px] font-semibold tracking-wide text-white uppercase">
                Şimdi
              </span>
            )}
          </span>
          {task.movedTo && (
            <span className="mt-1 block text-xs text-ink-2">→ {dayName(task.movedTo)} gününe taşındı</span>
          )}
          {task.movedFrom && (
            <span className="mt-1 block text-xs text-ink-2">← {dayName(task.movedFrom)} gününden taşındı</span>
          )}
        </span>
      </button>
      {moved ? (
        <Button size="sm" variant="ghost" onClick={onUndoMove}>
          <Undo2 className="size-3.5" /> Geri al
        </Button>
      ) : (
        menu
      )}
    </li>
  );
}

function WeeklyGoals({ week }: { week: DayView[] }) {
  const cats = byCategory(week).filter((c) => !NON_GOAL_CATEGORIES.includes(c.category));
  if (cats.length === 0) return null;
  return (
    <Card>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold">Bu haftanın hedefleri</h2>
        <span className="text-xs text-muted">
          {formatShort(week[0].date)} – {formatShort(week[week.length - 1].date)}
        </span>
      </div>
      <ul className="space-y-3">
        {cats.map((c) => {
          const timeBased = c.category !== "Spor" && c.minutesPlanned > 0;
          const text = timeBased
            ? `${formatMinutes(c.minutesDone)} / ${formatMinutes(c.minutesPlanned)}`
            : `${c.done} / ${c.planned} ${c.category === "Spor" ? "seans" : "görev"}`;
          return (
            <li key={c.category}>
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <CategoryLabel category={c.category} />
                <span className="text-ink-2 tabular-nums">{text}</span>
              </div>
              <Meter
                value={timeBased ? c.minutesDone : c.done}
                max={timeBased ? c.minutesPlanned : c.planned}
                color={categoryColor(c.category)}
                className="mt-1.5"
                label={`${c.category}: ${text}`}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function RuleTip({ rules, date }: { rules: string[]; date: string }) {
  const n = rules.length;
  const idx = ((diffDays("2026-01-05", date) % n) + n) % n;
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
      <Lightbulb className="mt-0.5 size-4 shrink-0 text-ink-2" />
      <div>
        <p className="mb-0.5 text-xs font-medium tracking-wide text-muted uppercase">Hatırlatma</p>
        <p className="text-ink-2">{rules[idx]}</p>
      </div>
    </div>
  );
}

function RadioRow({
  checked,
  onSelect,
  title,
  subtitle,
  children,
}: {
  checked: boolean;
  onSelect: () => void;
  title: string;
  subtitle?: string;
  children?: React.ReactNode;
}) {
  return (
    <div
      role="radio"
      aria-checked={checked}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && (e.preventDefault(), onSelect())}
      className={cn(
        "flex cursor-pointer items-center gap-3 rounded-xl border p-3 transition-colors",
        checked ? "border-ink bg-surface-2" : "border-line hover:bg-surface-2",
      )}
    >
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border-2",
          checked ? "border-ink" : "border-baseline",
        )}
      >
        {checked && <span className="size-2.5 rounded-full bg-ink" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        {subtitle && <span className="block text-xs text-ink-2">{subtitle}</span>}
        {children}
      </span>
    </div>
  );
}

function MoveSheet({
  task,
  from,
  today,
  onClose,
  onMove,
}: {
  task: DayTask;
  from: string;
  today: string;
  onClose: () => void;
  onMove: (to: string) => void;
}) {
  const options = useMemo(() => {
    const base = from > today ? from : today;
    const list: { date: string; label: string }[] = [];
    const push = (d: string, label: string) => {
      if (d !== from && !list.some((o) => o.date === d)) list.push({ date: d, label });
    };
    push(nextSunday(base), "Pazar telafi saati");
    push(today, "Bugün");
    push(addDays(today, 1), "Yarın");
    return list;
  }, [from, today]);

  const [choice, setChoice] = useState<string>(options[0]?.date ?? "custom");
  const [custom, setCustom] = useState<string>(addDays(from, 1));
  const target = choice === "custom" ? custom : choice;

  return (
    <Sheet
      open
      onClose={onClose}
      title="Görevi ertele"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            İptal
          </Button>
          <Button variant="primary" disabled={!isISODate(target) || target === from} onClick={() => onMove(target)}>
            Taşı
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        “{task.title}” seçtiğin güne taşınır ve o günün telafi listesinde görünür. Bu günün istatistiğinden düşülür.
      </p>
      <div role="radiogroup" aria-label="Hedef gün" className="space-y-2">
        {options.map((o) => (
          <RadioRow
            key={o.date}
            checked={choice === o.date}
            onSelect={() => setChoice(o.date)}
            title={o.label}
            subtitle={formatLong(o.date)}
          />
        ))}
        <RadioRow checked={choice === "custom"} onSelect={() => setChoice("custom")} title="Başka bir gün">
          {choice === "custom" && (
            <input
              type="date"
              value={custom}
              onClick={(e) => e.stopPropagation()}
              onChange={(e) => setCustom(e.target.value)}
              className="mt-2 h-10 w-full rounded-lg border border-line bg-surface px-3 text-sm"
            />
          )}
        </RadioRow>
      </div>
    </Sheet>
  );
}

function EveningSheet({
  day,
  today,
  onClose,
  onConfirm,
}: {
  day: DayView;
  today: string;
  onClose: () => void;
  onConfirm: (ids: string[], to: string, addSocial: boolean) => void;
}) {
  const candidates = useMemo(
    () =>
      sortTasks(
        day.tasks.filter(
          (t) => !t.done && !t.movedTo && t.category !== "Sosyal" && (t.start === "" || t.start >= "17:00"),
        ),
      ),
    [day],
  );
  const [selected, setSelected] = useState<Set<string>>(
    () => new Set(candidates.filter((t) => t.category === "İngilizce" || t.category === "Yazılım").map((t) => t.id)),
  );
  const [to, setTo] = useState(() => nextSunday(day.date > today ? day.date : today));
  const hasSocial = day.tasks.some((t) => t.category === "Sosyal" && !t.movedTo);
  const [addSocial, setAddSocial] = useState(!hasSocial);

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <Sheet
      open
      onClose={onClose}
      title="Bu akşam arkadaşlarlayım"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            İptal
          </Button>
          <Button
            variant="primary"
            disabled={(selected.size === 0 && !addSocial) || !isISODate(to) || to === day.date}
            onClick={() => onConfirm([...selected], to, addSocial)}
          >
            Uygula
          </Button>
        </>
      }
    >
      <p className="mb-3 rounded-xl bg-surface-2 p-3 text-xs text-ink-2">
        Kural: Hafta içi arkadaş daveti gelirse git; o akşamın bloğunu Pazar telafi saatine kaydır.
      </p>

      <p className="mb-2 text-sm font-medium">Kaydırılacak görevler</p>
      {candidates.length === 0 ? (
        <p className="mb-4 text-sm text-ink-2">Bu akşam için kaydırılacak açık görev yok.</p>
      ) : (
        <ul className="mb-4 space-y-1.5">
          {candidates.map((t) => (
            <li key={t.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-2.5 hover:bg-surface-2">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent)]"
                  checked={selected.has(t.id)}
                  onChange={() => toggle(t.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{t.title}</span>
                  <span className="flex items-center gap-2 text-xs text-ink-2">
                    <span className="tabular-nums">{formatTimeRange(t)}</span>
                    <CategoryLabel category={t.category} />
                  </span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <label className="mb-4 block">
        <span className="mb-1.5 block text-sm font-medium">Nereye?</span>
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="h-10 w-full rounded-xl border border-line bg-page/60 px-3 text-sm"
        />
        <span className="mt-1 block text-xs text-ink-2">{isISODate(to) && formatLong(to)}</span>
      </label>

      <label className="flex cursor-pointer items-center gap-3 text-sm">
        <input
          type="checkbox"
          className="size-4 accent-[var(--accent)]"
          checked={addSocial}
          onChange={(e) => setAddSocial(e.target.checked)}
        />
        Bugüne “Arkadaşlarla dışarı” (Sosyal) görevi ekle
      </label>
    </Sheet>
  );
}

export function DaySkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Yükleniyor">
      <div className="h-12 w-2/3 rounded-xl bg-surface-2" />
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-16 rounded-xl bg-surface-2" />
        ))}
      </div>
      <div className="h-24 rounded-2xl bg-surface-2" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-16 rounded-2xl bg-surface-2" />
      ))}
    </div>
  );
}
