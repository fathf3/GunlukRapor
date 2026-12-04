"use client";

import { Check, Copy, Info, ListPlus, LoaderCircle, RotateCcw } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { allCategories } from "@/lib/categories";
import { ApiError, api } from "@/lib/client-api";
import { cn } from "@/lib/cn";
import { formatMinutes, formatTimeRange, localToday, sortTasks, taskMinutes, WEEKDAYS, WEEKDAYS_SHORT, weekdayIndex } from "@/lib/dates";
import { newId } from "@/lib/id";
import { byCategory } from "@/lib/stats";
import type { Program, Task } from "@/lib/types";
import { ErrorNotice } from "./notices";
import { Button, Card, CategoryLabel } from "./primitives";
import { TaskEditor, type TaskDraft } from "./task-editor";
import { Sheet, Toast, useToast } from "./ui";

type SaveState = "idle" | "saving" | "saved" | "error";
type EditorState = { mode: "add" } | { mode: "edit"; task: Task } | null;

export function ProgramEditor() {
  const [program, setProgramState] = useState<Program | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [weekday, setWeekday] = useState(0);
  const [editor, setEditor] = useState<EditorState>(null);
  const [copyOpen, setCopyOpen] = useState(false);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [rulesText, setRulesText] = useState("");
  const { toast, show: showToast, hide: hideToast } = useToast();

  const programRef = useRef<Program | null>(null);
  const queue = useRef<{ inFlight: boolean; pending: Program | null }>({ inFlight: false, pending: null });

  useEffect(() => {
    setWeekday(weekdayIndex(localToday()));
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .getProgram()
      .then((p) => {
        if (cancelled) return;
        programRef.current = p;
        setProgramState(p);
        setRulesText(p.rules.join("\n"));
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof ApiError ? err : new ApiError(String(err), 0));
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  function pump() {
    const q = queue.current;
    if (q.inFlight || !q.pending) return;
    const p = q.pending;
    q.pending = null;
    q.inFlight = true;
    setSaveState("saving");
    api
      .saveProgram(p)
      .then(() => setSaveState(q.pending ? "saving" : "saved"))
      .catch((err: unknown) => {
        setSaveState("error");
        showToast(
          {
            tone: "error",
            message: `Program kaydedilemedi: ${err instanceof Error ? err.message : "bilinmeyen hata"}`,
            action: {
              label: "Tekrar dene",
              onClick: () => {
                if (programRef.current) {
                  queue.current.pending = programRef.current;
                  pump();
                }
              },
            },
          },
          12000,
        );
      })
      .finally(() => {
        q.inFlight = false;
        pump();
      });
  }

  function commit(mutate: (p: Program) => Program) {
    const cur = programRef.current;
    if (!cur) return;
    const next = mutate(cur);
    programRef.current = next;
    setProgramState(next);
    queue.current.pending = next;
    pump();
  }

  const setDayTasks = (p: Program, idx: number, tasks: Task[]): Program => ({
    ...p,
    days: p.days.map((d, i) => (i === idx ? sortTasks(tasks) : d)),
  });

  function saveTask(draft: TaskDraft) {
    if (editor?.mode === "edit") {
      const id = editor.task.id;
      commit((p) => setDayTasks(p, weekday, p.days[weekday].map((t) => (t.id === id ? { ...t, ...draft, id } : t))));
    } else {
      commit((p) => setDayTasks(p, weekday, [...p.days[weekday], { ...draft, id: newId() }]));
    }
    setEditor(null);
  }

  function deleteTask(task: Task) {
    const idx = weekday;
    commit((p) => setDayTasks(p, idx, p.days[idx].filter((t) => t.id !== task.id)));
    setEditor(null);
    showToast({
      message: `${WEEKDAYS[idx]} programından silindi`,
      action: { label: "Geri al", onClick: () => commit((p) => setDayTasks(p, idx, [...p.days[idx], task])) },
    });
  }

  function copyDay(targets: number[]) {
    const src = weekday;
    commit((p) => ({
      ...p,
      days: p.days.map((d, i) => (targets.includes(i) ? p.days[src].map((t) => ({ ...t, id: newId() })) : d)),
    }));
    setCopyOpen(false);
    showToast({ message: `${WEEKDAYS[src]}, ${targets.map((i) => WEEKDAYS[i]).join(", ")} günlerine kopyalandı` });
  }

  function saveRules() {
    const rules = rulesText
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    const cur = programRef.current;
    if (!cur || rules.join("\n") === cur.rules.join("\n")) return;
    commit((p) => ({ ...p, rules }));
  }

  async function reset() {
    const ok = window.confirm(
      "Haftalık program, Excel'deki varsayılan programa döndürülecek. Yaptığın program değişiklikleri silinir (işaretlediğin günler etkilenmez). Emin misin?",
    );
    if (!ok) return;
    try {
      const p = await api.resetProgram();
      programRef.current = p;
      setProgramState(p);
      setRulesText(p.rules.join("\n"));
      showToast({ message: "Varsayılan program yüklendi" });
    } catch (err) {
      showToast({ tone: "error", message: err instanceof Error ? err.message : "İşlem başarısız" });
    }
  }

  const categories = useMemo(() => allCategories(program?.days.flat().map((t) => t.category) ?? []), [program]);

  const weeklyTotals = useMemo(
    () => (program ? byCategory(program.days.map((tasks) => ({ tasks: tasks.map((t) => ({ ...t, done: false })) }))) : []),
    [program],
  );

  if (error) return <ErrorNotice message={error.message} code={error.code} onRetry={() => setReloadKey((k) => k + 1)} />;
  if (!program) return <ProgramSkeleton />;

  const tasks = program.days[weekday];
  const dayMinutes = tasks.reduce((sum, t) => sum + taskMinutes(t), 0);

  return (
    <>
      <div className="space-y-4">
        <header className="flex items-end justify-between gap-3">
          <div>
            <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-muted uppercase">
              Şablon
              {saveState === "saving" && (
                <span className="inline-flex items-center gap-1 normal-case tracking-normal">
                  <LoaderCircle className="size-3 animate-spin" /> Kaydediliyor
                </span>
              )}
              {saveState === "saved" && (
                <span className="inline-flex items-center gap-1 normal-case tracking-normal">
                  <Check className="size-3" /> Kaydedildi
                </span>
              )}
              {saveState === "error" && <span className="text-bad normal-case tracking-normal">Kaydedilemedi</span>}
            </p>
            <h1 className="text-2xl font-semibold tracking-tight">Haftalık program</h1>
          </div>
        </header>

        {/* Haftalık toplamlar (Excel'deki saat/hafta özeti) */}
        <Card>
          <h2 className="mb-2 text-sm font-semibold">Haftalık plan</h2>
          <ul className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-3">
            {weeklyTotals.map((c) => (
              <li key={c.category} className="flex items-baseline justify-between gap-2">
                <CategoryLabel category={c.category} />
                <span className="text-ink-2 tabular-nums">
                  {c.category === "Spor" || c.minutesPlanned === 0
                    ? `${c.planned} ${c.category === "Spor" ? "seans" : "kez"}`
                    : formatMinutes(c.minutesPlanned)}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        {/* Gün sekmeleri */}
        <div className="grid grid-cols-7 gap-1.5" role="tablist" aria-label="Haftanın günü">
          {WEEKDAYS_SHORT.map((label, i) => (
            <button
              key={label}
              type="button"
              role="tab"
              aria-selected={weekday === i}
              onClick={() => setWeekday(i)}
              className={cn(
                "flex flex-col items-center rounded-xl border py-2 text-sm font-medium transition-colors",
                weekday === i ? "border-ink bg-ink text-page" : "border-line bg-surface hover:bg-surface-2",
              )}
            >
              {label}
              <span className={cn("text-[11px] font-normal", weekday === i ? "opacity-80" : "text-ink-2")}>
                {program.days[i].length} görev
              </span>
            </button>
          ))}
        </div>

        <section role="tabpanel" aria-label={WEEKDAYS[weekday]} className="space-y-2">
          <div className="flex items-baseline justify-between gap-2 px-1">
            <h2 className="text-lg font-semibold">{WEEKDAYS[weekday]}</h2>
            <span className="text-sm text-ink-2">
              {tasks.length} görev{dayMinutes > 0 && ` · ${formatMinutes(dayMinutes)} planlı`}
            </span>
          </div>

          {tasks.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-baseline p-6 text-center text-sm text-ink-2">
              Bu gün için görev yok.
            </p>
          ) : (
            <ul className="space-y-2">
              {tasks.map((t) => {
                const minutes = taskMinutes(t);
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      aria-label={`${formatTimeRange(t)} ${t.title}, ${t.category} — düzenle`}
                      onClick={() => setEditor({ mode: "edit", task: t })}
                      className="flex w-full items-start gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition-colors hover:bg-surface-2"
                    >
                      <span className="w-[5.5rem] shrink-0 pt-px text-sm text-ink-2 tabular-nums">{formatTimeRange(t)}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[15px] leading-snug font-medium">{t.title}</span>
                        <span className="mt-1 flex items-center gap-2 text-xs text-ink-2">
                          <CategoryLabel category={t.category} />
                          {minutes > 0 && (
                            <>
                              <span aria-hidden className="text-muted">·</span>
                              {formatMinutes(minutes)}
                            </>
                          )}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div className="flex flex-wrap gap-2 pt-1">
            <Button onClick={() => setEditor({ mode: "add" })}>
              <ListPlus className="size-4" /> Görev ekle
            </Button>
            <Button onClick={() => setCopyOpen(true)} disabled={tasks.length === 0}>
              <Copy className="size-4" /> Günü kopyala
            </Button>
          </div>
        </section>

        <div className="flex gap-3 rounded-2xl border border-line bg-surface p-4 text-sm text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0" />
          <p>
            Değişiklikler, henüz hiç işaretleme yapmadığın günlere (bugün dahil) hemen yansır. İşaretleme yaptığın
            günler olduğu gibi kalır; bir günü yeni programa göre güncellemek için Bugün sayfasındaki
            <b className="font-medium text-ink"> “Günü programa göre sıfırla”</b> düğmesini kullan.
          </p>
        </div>

        {/* Kurallar */}
        <Card>
          <label htmlFor="rules" className="mb-1 block text-sm font-semibold">
            Esneklik kuralları
          </label>
          <p className="mb-2 text-xs text-ink-2">Satır başına bir kural. Bugün sayfasında her gün biri hatırlatılır.</p>
          <textarea
            id="rules"
            rows={8}
            value={rulesText}
            onChange={(e) => setRulesText(e.target.value)}
            onBlur={saveRules}
            className="w-full resize-y rounded-xl border border-line bg-page/60 p-3 text-sm leading-relaxed outline-none transition-colors focus:border-accent"
          />
        </Card>

        <div className="flex justify-center pt-2">
          <Button variant="ghost" size="sm" onClick={reset}>
            <RotateCcw className="size-3.5" /> Excel&apos;deki varsayılan programa dön
          </Button>
        </div>
      </div>

      <TaskEditor
        open={editor !== null}
        heading={editor?.mode === "edit" ? `${WEEKDAYS[weekday]} · görevi düzenle` : `${WEEKDAYS[weekday]} programına ekle`}
        initial={editor?.mode === "edit" ? editor.task : null}
        categories={categories}
        hint="Program her hafta tekrarlanır. Sadece tek bir günü değiştirmek istiyorsan Bugün sayfasını kullan."
        onClose={() => setEditor(null)}
        onSave={saveTask}
        onDelete={editor?.mode === "edit" ? () => deleteTask(editor.task) : undefined}
      />
      {copyOpen && <CopySheet source={weekday} onClose={() => setCopyOpen(false)} onCopy={copyDay} />}
      <Toast toast={toast} onClose={hideToast} />
    </>
  );
}

function CopySheet({ source, onClose, onCopy }: { source: number; onClose: () => void; onCopy: (targets: number[]) => void }) {
  const [targets, setTargets] = useState<number[]>([]);
  const toggle = (i: number) => setTargets((t) => (t.includes(i) ? t.filter((x) => x !== i) : [...t, i]));
  return (
    <Sheet
      open
      onClose={onClose}
      title={`${WEEKDAYS[source]} gününü kopyala`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            İptal
          </Button>
          <Button variant="primary" disabled={targets.length === 0} onClick={() => onCopy(targets)}>
            Kopyala
          </Button>
        </>
      }
    >
      <p className="mb-3 text-sm text-ink-2">
        Seçtiğin günlerin görevleri, {WEEKDAYS[source]} gününün görevleriyle <b className="font-medium text-ink">değiştirilir</b>.
      </p>
      <ul className="space-y-1.5">
        {WEEKDAYS.map((name, i) =>
          i === source ? null : (
            <li key={name}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-line p-3 hover:bg-surface-2">
                <input
                  type="checkbox"
                  className="size-4 accent-[var(--accent)]"
                  checked={targets.includes(i)}
                  onChange={() => toggle(i)}
                />
                <span className="text-sm">{name}</span>
              </label>
            </li>
          ),
        )}
      </ul>
    </Sheet>
  );
}

function ProgramSkeleton() {
  return (
    <div className="animate-pulse space-y-4" aria-busy="true" aria-label="Yükleniyor">
      <div className="h-12 w-1/2 rounded-xl bg-surface-2" />
      <div className="h-24 rounded-2xl bg-surface-2" />
      <div className="grid grid-cols-7 gap-1.5">
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} className="h-14 rounded-xl bg-surface-2" />
        ))}
      </div>
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="h-16 rounded-2xl bg-surface-2" />
      ))}
    </div>
  );
}

