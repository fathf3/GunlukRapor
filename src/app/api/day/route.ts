import type { NextRequest } from "next/server";
import { handle, readJson } from "@/lib/http";
import { getDay, resetDay, saveDay } from "@/lib/store";

/** Tek bir günün görevleri (kayıt yoksa programdan türetilir). */
export async function GET(req: NextRequest) {
  return handle(() => getDay(req.nextUrl.searchParams.get("date") ?? ""));
}

/** Günün tamamını kaydeder: { date, tasks, note } */
export async function PUT(req: NextRequest) {
  return handle(async () => saveDay(await readJson(req)));
}

/** Günün kaydını siler → gün yeniden programdan türetilir. */
export async function DELETE(req: NextRequest) {
  return handle(() => resetDay(req.nextUrl.searchParams.get("date") ?? ""));
}
