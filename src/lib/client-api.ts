import type { DayRecord, DayTask, DayView, Program } from "./types";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      ...init,
      cache: "no-store",
      headers: init?.body ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    throw new ApiError("Sunucuya ulaşılamadı. İnternet bağlantını kontrol et.", 0);
  }
  const data = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
  if (res.status === 401 && typeof window !== "undefined") {
    const next = window.location.pathname + window.location.search;
    window.location.href = `/giris?next=${encodeURIComponent(next)}`;
  }
  if (!res.ok) throw new ApiError(data.error || `İstek başarısız (${res.status})`, res.status, data.code);
  return data as T;
}

export const api = {
  getDay: (date: string) => request<DayView>(`/api/day?date=${date}`),
  // keepalive: sayfa kapanırken başlayan kayıt da tamamlansın
  saveDay: (day: DayRecord) =>
    request<DayView>("/api/day", { method: "PUT", body: JSON.stringify(day), keepalive: true }),
  resetDay: (date: string) => request<DayView>(`/api/day?date=${date}`, { method: "DELETE" }),
  getDays: (from: string, to: string) =>
    request<{ days: DayView[] }>(`/api/days?from=${from}&to=${to}`),
  moveTasks: (body: { from: string; to: string; taskIds: string[]; addToSource?: DayTask[] }) =>
    request<{ from: DayView; to: DayView }>("/api/day/move", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  undoMove: (from: string, taskId: string) =>
    request<{ from: DayView; to: DayView }>("/api/day/move", {
      method: "DELETE",
      body: JSON.stringify({ from, taskId }),
    }),
  getProgram: () => request<Program>("/api/program"),
  saveProgram: (program: Program) =>
    request<Program>("/api/program", { method: "PUT", body: JSON.stringify(program) }),
  resetProgram: () => request<Program>("/api/program", { method: "DELETE" }),
};
