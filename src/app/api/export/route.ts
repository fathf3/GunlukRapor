import { cookies } from "next/headers";
import type { NextRequest } from "next/server";
import { AUTH_COOKIE, isAuthorized } from "@/lib/auth";
import { diffDays, isISODate, sortTasks, taskMinutes, WEEKDAYS, weekdayIndex } from "@/lib/dates";
import { getRange, getStartDate, serverToday } from "@/lib/store";

const esc = (s: string) => (/[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

/** Seçili aralığı Excel'de açılabilir CSV olarak indirir. */
export async function GET(req: NextRequest) {
  if (!(await isAuthorized((await cookies()).get(AUTH_COOKIE)?.value))) {
    return new Response("Giriş gerekli", { status: 401 });
  }
  const today = serverToday();
  let from = req.nextUrl.searchParams.get("from") ?? "";
  let to = req.nextUrl.searchParams.get("to") ?? "";
  if (!isISODate(from) || !isISODate(to) || from > to || diffDays(from, to) > 800) {
    return new Response("Geçersiz tarih aralığı", { status: 400 });
  }

  const start = await getStartDate();
  if (start && from < start) from = start;
  if (to > today) to = today;

  const rows: string[][] = [
    ["Tarih", "Gün", "Başlangıç", "Bitiş", "Görev", "Kategori", "Durum", "Süre (dk)", "Gün notu"],
  ];
  if (start && from <= to) {
    for (const day of await getRange(from, to)) {
      sortTasks(day.tasks).forEach((t, i) => {
        rows.push([
          day.date,
          WEEKDAYS[weekdayIndex(day.date)],
          t.start,
          t.end,
          t.title,
          t.category,
          t.movedTo ? `Taşındı (${t.movedTo})` : t.done ? "Yapıldı" : "Yapılmadı",
          String(taskMinutes(t)),
          i === 0 ? day.note : "",
        ]);
      });
    }
  }

  // Türkçe Excel için: UTF-8 BOM + noktalı virgül ayırıcı.
  const csv = "﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="gunluk-takip_${from}_${to}.csv"`,
      "cache-control": "no-store",
    },
  });
}
