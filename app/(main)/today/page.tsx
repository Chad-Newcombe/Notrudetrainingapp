"use client";

import { InstrumentPlate } from "@/components/week/InstrumentPlate";
import { WeekHome } from "@/components/week/WeekHome";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";

// Home is the week: what each run is for. Today shows inside it only when the day has something.
export default function TodayPage() {
  const { profile, plan, logs, reload } = useNotrudeStore();
  if (!profile || !plan) return <InstrumentPlate />;
  return <WeekHome profile={profile} plan={plan} logs={logs} reload={reload} />;
}
