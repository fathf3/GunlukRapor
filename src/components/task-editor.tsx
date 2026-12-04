"use client";

import { Plus, Trash } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { normalizeCategory } from "@/lib/categories";
import { cn } from "@/lib/cn";
import { formatMinutes, taskMinutes } from "@/lib/dates";
import type { Task } from "@/lib/types";
import { Button, CategoryDot } from "./primitives";
import { Sheet } from "./ui";

export type TaskDraft = Omit<Task, "id">;

const EMPTY: TaskDraft = { start: "", end: "", title: "", category: "İngilizce" };

const inputCls =
  "h-11 w-full rounded-xl border border-line bg-page/60 px-3 text-[15px] outline-none transition-colors focus:border-accent";

export function TaskEditor({
  open,
  heading,
  initial,
  categories,
  hint,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  heading: string;
  initial?: TaskDraft | null;
  categories: string[];
  hint?: string;
  onClose: () => void;
  onSave: (draft: TaskDraft) => void;
  onDelete?: () => void;
}) {
  const [draft, setDraft] = useState<TaskDraft>(EMPTY);
  const [newCategory, setNewCategory] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraft(initial ?? EMPTY);
    setNewCategory(null);
  }, [open, initial]);

  const minutes = taskMinutes(draft);
  const chips = categories.includes(draft.category) || newCategory !== null ? categories : [...categories, draft.category];

  function submit(e?: FormEvent) {
    e?.preventDefault();
    const title = draft.title.trim();
    if (!title) return;
    const category = normalizeCategory(newCategory !== null ? newCategory : draft.category);
    onSave({ ...draft, title, category });
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={heading}
      footer={
        <>
          {onDelete && (
            <Button variant="danger" className="mr-auto" onClick={onDelete}>
              <Trash className="size-4" /> Sil
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            İptal
          </Button>
          <Button variant="primary" onClick={() => submit()} disabled={!draft.title.trim()}>
            Kaydet
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">Görev</span>
          <input
            data-autofocus
            className={inputCls}
            value={draft.title}
            maxLength={200}
            placeholder="Ör. Yatmadan kitap"
            onChange={(e) => setDraft({ ...draft, title: e.target.value })}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <TimeField label="Başlangıç" value={draft.start} onChange={(start) => setDraft({ ...draft, start })} />
          <TimeField label="Bitiş" value={draft.end} onChange={(end) => setDraft({ ...draft, end })} />
        </div>
        <p className="-mt-2 text-xs text-ink-2">
          {minutes > 0 ? `Süre: ${formatMinutes(minutes)}` : "Saat girmek zorunlu değil; süre raporlarda saatlerden hesaplanır."}
        </p>

        <fieldset>
          <legend className="mb-1.5 text-sm font-medium">Kategori</legend>
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => {
              const selected = newCategory === null && draft.category === c;
              return (
                <button
                  key={c}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setNewCategory(null);
                    setDraft({ ...draft, category: c });
                  }}
                  className={cn(
                    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors",
                    selected ? "border-ink bg-ink text-page" : "border-line bg-surface text-ink hover:bg-surface-2",
                  )}
                >
                  <CategoryDot category={c} />
                  {c}
                </button>
              );
            })}
            <button
              type="button"
              aria-pressed={newCategory !== null}
              onClick={() => setNewCategory(newCategory ?? "")}
              className={cn(
                "inline-flex h-9 items-center gap-1 rounded-full border border-dashed px-3 text-sm transition-colors",
                newCategory !== null ? "border-ink text-ink" : "border-baseline text-ink-2 hover:text-ink",
              )}
            >
              <Plus className="size-3.5" /> Yeni
            </button>
          </div>
          {newCategory !== null && (
            <input
              autoFocus
              className={cn(inputCls, "mt-2")}
              value={newCategory}
              maxLength={40}
              placeholder="Yeni kategori adı (ör. Meditasyon)"
              onChange={(e) => setNewCategory(e.target.value)}
            />
          )}
        </fieldset>

        {hint && <p className="rounded-xl bg-surface-2 p-3 text-xs text-ink-2">{hint}</p>}
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}

function TimeField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center justify-between text-sm font-medium">
        {label}
        {value && (
          <button
            type="button"
            className="text-xs font-normal text-ink-2 hover:text-ink"
            onClick={(e) => {
              e.preventDefault();
              onChange("");
            }}
          >
            Temizle
          </button>
        )}
      </span>
      <input type="time" step={300} className={cn(inputCls, "tabular-nums")} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}
