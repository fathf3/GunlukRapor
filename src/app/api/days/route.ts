import type { NextRequest } from "next/server";
import { diffDays, isISODate } from "@/lib/dates";
import { handle } from "@/lib/http";
import { getRange, ValidationError } from "@/lib/store";

/** Tarih aralığındaki günler: ?from=YYYY-MM-DD&to=YYYY-MM-DD */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const from = req.nextUrl.searchParams.get("from") ?? "";
    const to = req.nextUrl.searchParams.get("to") ?? "";
    if (isISODate(from) && isISODate(to) && diffDays(from, to) > 400) {
      throw new ValidationError("Aralık en fazla 400 gün olabilir");
    }
    return { days: await getRange(from, to) };
  });
}
