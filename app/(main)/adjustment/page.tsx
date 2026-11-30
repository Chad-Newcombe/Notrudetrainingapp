"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { DAY_LABELS } from "@/lib/dates";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { undoAdjustment } from "@/lib/running/loop";
import type { Adjustment, RunningRecord } from "@/lib/running/types";
import { savePlan } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";
import type { PlanSession } from "@/lib/types";

export default function AdjustmentPage() {
  return <Suspense><Explained /></Suspense>;
}

function Run({ session, label, muted }: { session: PlanSession; label: string; muted?: boolean }) {
  return (
    <div className={`flex flex-col gap-1 p-4 ${muted ? "border border-[var(--app-line)]" : "bg-[var(--app-raised)]"}`}>
      <span className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">{label}</span>
      <span className={`text-base font-semibold ${muted ? "text-[var(--app-muted)]" : "text-[var(--app-text)]"}`}>{session.title}</span>
      <span className="text-sm text-[var(--app-text-2)]">{session.steps.map((s) => s.detail).join(", then ")}</span>
    </div>
  );
}

/** Adjustment explained: what changed, why, and a way back. */
function Explained() {
  const id = useSearchParams().get("id");
  const { plan, logs, reload } = useNotrudeStore();
  const [record, setRecord] = useState<RunningRecord | null>(null);
  const [message, setMessage] = useState("");
  useEffect(() => { void getRunning().then(setRecord); }, []);
  const adjustment = record?.adjustments?.find((a) => a.id === id);
  if (!plan || !record) return null;
  if (!adjustment) return <main className="px-5 pt-4 text-[var(--app-text)]">That change isn’t here anymore. <Link href="/today" className="underline">Back to your week</Link></main>;

  const canUndo = adjustment.status === "applied" && !logs.some((log) => log.sessionId === adjustment.sessionId);

  async function undo(a: Adjustment) {
    if (!plan || !record) return;
    const restored = undoAdjustment(plan, a, logs);
    if (!restored) return setMessage("That run is done, so there’s nothing to undo.");
    await savePlan(restored);
    const next = { ...record, adjustments: record.adjustments!.map((x) => x.id === a.id ? { ...x, status: "undone" as const } : x) };
    await saveRunning(next);
    setRecord(next);
    await reload();
    setMessage(`${DAY_LABELS[a.before.dayIndex]} is back to ${a.before.title.toLowerCase()}.`);
  }

  return (
    <main className="flex min-h-[calc(100dvh-3.25rem)] flex-col gap-5 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">Adjustment · {DAY_LABELS[adjustment.after.dayIndex]}</p>
      <h1 className="text-[2.125rem] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--app-text)]">{adjustment.status === "undone" ? "Changed back." : "Here’s what changed."}</h1>
      <p className="text-[17px] leading-relaxed text-[var(--app-text-2)]">{adjustment.explanation}</p>
      <div className="flex flex-col gap-2.5">
        <Run session={adjustment.before} label="Was" muted={adjustment.status === "applied"} />
        <Run session={adjustment.after} label="Now" muted={adjustment.status === "undone"} />
      </div>
      {message ? <p role="status" className="text-[15px] text-[var(--app-text)]">{message}</p> : null}
      <div className="mt-auto flex flex-col gap-3">
        <Link href="/today" className="flex min-h-12 items-center justify-center bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">Back to your week</Link>
        {canUndo ? <button type="button" onClick={() => void undo(adjustment)} className="min-h-12 border border-[var(--app-text)] text-[15px] font-semibold text-[var(--app-text)]">Undo this change</button> : null}
      </div>
    </main>
  );
}
