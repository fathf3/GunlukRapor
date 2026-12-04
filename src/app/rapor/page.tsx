import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ErrorNotice } from "@/components/notices";
import { Report } from "@/components/report";
import { AUTH_COOKIE, isAuthorized } from "@/lib/auth";
import { addDays, diffDays } from "@/lib/dates";
import { StorageNotConfiguredError } from "@/lib/kv";
import { resolveRange } from "@/lib/report-range";
import { getRange, getStartDate, serverToday } from "@/lib/store";

export const metadata: Metadata = { title: "Rapor" };

const max = (a: string, b: string) => (a > b ? a : b);
const min = (a: string, b: string) => (a < b ? a : b);

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  if (!(await isAuthorized((await cookies()).get(AUTH_COOKIE)?.value))) redirect("/giris?next=/rapor");

  const sp = await searchParams;
  const today = serverToday();
  const range = resolveRange(sp, today);

  try {
    const startDate = await getStartDate();
    if (!startDate) {
      return <Report range={range} today={today} startDate={null} days={[]} prevDays={null} chainDays={[]} />;
    }

    // Takip başlamadan önceki ve gelecekteki günler hesaba katılmaz.
    const from = max(range.from, startDate);
    const to = min(range.to, today);

    const len = diffDays(range.from, range.to) + 1;
    const prevFrom = max(addDays(range.from, -len), startDate);
    const prevTo = min(addDays(range.from, -1), today);
    const chainFrom = max(addDays(today, -179), startDate);

    const [days, prevDays, chainDays] = await Promise.all([
      from <= to ? getRange(from, to) : Promise.resolve([]),
      prevFrom <= prevTo ? getRange(prevFrom, prevTo) : Promise.resolve(null),
      chainFrom <= today ? getRange(chainFrom, today) : Promise.resolve([]),
    ]);

    return (
      <Report
        range={range}
        today={today}
        startDate={startDate}
        days={days}
        prevDays={prevDays}
        chainDays={chainDays}
      />
    );
  } catch (err) {
    if (err instanceof StorageNotConfiguredError) return <ErrorNotice code="NO_DB" message={err.message} />;
    throw err;
  }
}
