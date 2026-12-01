"use client";

import { requestFirstReadEmail } from "@/lib/email/client";
import { Capacitor } from "@capacitor/core";
import { useState } from "react";
import { appleHealthAvailable, readRuns } from "@/lib/health/runs";
import { logsFromRuns } from "@/lib/running/loop";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import type { RunningRecord } from "@/lib/running/types";
import { listLogs, savePlan, upsertLog } from "@/lib/store";
import { saveRunning } from "@/lib/store/running";

/**
 * Shown while the saved runs are samples. On iPhone it swaps them for real runs from Apple Health and
 * rebuilds the week from them; elsewhere it says where real runs come from.
 */
export function RealRunsCard({ record, onDone }: { record: RunningRecord; onDone: () => void }) {
  const [state, setState] = useState<"idle" | "busy" | "none">("idle");
  const [error, setError] = useState("");
  if (!record.sample) return null;
  const native = Capacitor.isNativePlatform();
  const health = appleHealthAvailable();

  async function connect() {
    setState("busy"); setError("");
    try {
      const runs = await readRuns();
      if (!runs.length) { setState("none"); return; }
      await saveRunning({ ...record, runs, sample: undefined, syncedAt: new Date().toISOString() });
      const plan = buildRunningWeek(runs, record.goal ?? "consistency");
      await savePlan(plan);
      for (const log of logsFromRuns(plan, runs, await listLogs())) await upsertLog(log);
      onDone();
      requestFirstReadEmail();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t read Apple Health.");
      setState("idle");
    }
  }

  return (
    <section className="flex flex-col gap-3 border border-[var(--app-text)] bg-[var(--app-raised)] p-5">
      <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">Sample runs</p>
      <p className="text-base leading-relaxed text-[var(--app-text)]">
        {!native ? "This week is built from sample runs. Open the iPhone app to use your own runs from Apple Health."
          : !health ? "This version of the app can’t reach Apple Health. Update from TestFlight, then try again."
          : state === "none" ? "Apple Health has no runs from the last 12 weeks. Check that Not Rude can read workouts in the Health app, under Sharing, Apps."
          : "This week is built from sample runs, not yours. Connect Apple Health and we'll rebuild it from your own runs."}
      </p>
      {native && health ? (
        <button type="button" disabled={state === "busy"} onClick={() => void connect()} className="min-h-12 bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">
          {state === "busy" ? "Reading your runs…" : state === "none" ? "Try again" : "Connect Apple Health"}
        </button>
      ) : null}
      {error ? <p role="alert" className="text-[15px] text-[var(--app-pro)]">{error}</p> : null}
    </section>
  );
}
