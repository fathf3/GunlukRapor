import { Suspense } from "react";
import { DaySkeleton, DayTracker } from "@/components/day-tracker";

export default function TodayPage() {
  return (
    <Suspense fallback={<DaySkeleton />}>
      <DayTracker />
    </Suspense>
  );
}
