"use client";

import { requestFirstReadEmail } from "@/lib/email/client";
import { Capacitor } from "@capacitor/core";
import { Health, type Workout } from "@capgo/capacitor-health";
import { useState } from "react";
import { appleHealthAvailable, mergeRuns, readRuns } from "@/lib/health/runs";
import { logsFromRuns } from "@/lib/running/loop";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import { getPlan, listLogs, savePlan, upsertLog } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";

type Line = { label: string; value: string; ok: boolean };
const DAY = 86_400_000;

/**
 * Runs each step of reading Apple Health on the phone and shows what came back, so a missing run
 * can be traced to permission, the workout type or the save, then offers to use the real runs.
 */
export function HealthCheck() {
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [runsFound, setRunsFound] = useState(0);
  const [done, setDone] = useState("");

  async function check() {
    setBusy(true); setDone("");
    const out: Line[] = [];
    const add = (label: string, value: string, ok: boolean) => { out.push({ label, value, ok }); setLines([...out]); };
    try {
      add("iPhone app", Capacitor.isNativePlatform() ? "Yes" : "No, open the iPhone app", Capacitor.isNativePlatform());
      add("Health plugin", appleHealthAvailable() ? "Installed" : "Missing from this build", appleHealthAvailable());
      if (!appleHealthAvailable()) return;
      const available = await Health.isAvailable();
      add("Apple Health", available.available ? "Available" : available.reason ?? "Not available", available.available);
      if (!available.available) return;
      const auth = await Health.requestAuthorization({ read: ["workouts", "heartRate", "steps", "distance", "sleep", "restingHeartRate"], requestHistoryAccess: true });
      add("Permission asked", auth.readDenied.length ? `Denied: ${auth.readDenied.join(", ")}` : "Done (iOS doesn't say what you allowed)", !auth.readDenied.length);
      const range = { startDate: new Date(Date.now() - 84 * DAY).toISOString(), endDate: new Date().toISOString(), limit: 500 };
      const all: Workout[] = (await Health.queryWorkouts(range).catch((e: unknown) => { add("Workouts", `Error: ${e instanceof Error ? e.message : String(e)}`, false); return { workouts: [] as Workout[] }; })).workouts;
      const kinds = Object.entries(all.reduce<Record<string, number>>((acc, w) => ({ ...acc, [w.workoutType]: (acc[w.workoutType] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);
      add("Workouts, last 12 weeks", all.length ? `${all.length}: ${kinds.slice(0, 4).map(([k, n]) => `${n} ${k}`).join(", ")}` : "None. Check Health, Sharing, Apps, Not Rude, Workouts", all.length > 0);
      const runs = await readRuns();
      setRunsFound(runs.length);
      const withDistance = runs.filter((r) => r.distanceM > 0).length;
      const withHeart = runs.filter((r) => r.hrThirds).length;
      add("Runs", runs.length ? `${runs.length} found, ${withDistance} with distance, ${withHeart} with heart rate` : "No running workouts", runs.length > 0);
      if (runs[0]) add("Latest run", `${new Date(runs[0].startedAt).toLocaleDateString()} · ${(runs[0].distanceM / 1609.344).toFixed(1)} mi · ${runs[0].source ?? "unknown source"}`, true);
      const saved = await getRunning();
      add("Saved in the app", saved ? `${saved.runs.length} runs${saved.sample ? ", sample runs" : ""}, synced ${new Date(saved.syncedAt).toLocaleString()}` : "Nothing saved yet", !!saved && !saved.sample);
    } catch (reason) {
      add("Stopped", reason instanceof Error ? reason.message : String(reason), false);
    } finally {
      setBusy(false);
    }
  }

  async function saveRealRuns() {
    setBusy(true);
    try {
      const runs = await readRuns();
      const saved = await getRunning();
      const next = { ...(saved ?? { goal: "consistency" as const }), runs: saved && !saved.sample ? mergeRuns(saved.runs, runs) : runs, sample: undefined, syncedAt: new Date().toISOString() };
      await saveRunning(next);
      // A week built from sample runs is rebuilt from the real ones; a real week keeps its plan.
      const plan = !saved || saved.sample ? buildRunningWeek(next.runs, next.goal ?? "consistency") : await getPlan();
      if (plan) {
        if (!saved || saved.sample) await savePlan(plan);
        for (const log of logsFromRuns(plan, next.runs, await listLogs())) await upsertLog(log);
      }
      requestFirstReadEmail();
      setDone(`Saved ${next.runs.length} runs from Apple Health.${!saved || saved.sample ? " Your week is rebuilt from them." : ""}`);
    } catch (reason) {
      setDone(reason instanceof Error ? reason.message : "Couldn’t save the runs.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="health-check" className="flex flex-col gap-3">
      <h2 id="health-check" className="eyebrow">Apple Health check</h2>
      <div className="flex flex-col gap-3 border border-[var(--app-line)] bg-[var(--app-raised)] p-4">
        <p className="text-[15px] text-[var(--app-text-2)]">Reads Apple Health step by step and shows what it finds. Nothing is changed until you choose to use the runs.</p>
        {lines ? (
          <dl className="flex flex-col divide-y divide-[var(--app-line)] border-y border-[var(--app-line)]">
            {lines.map((line) => (
              <div key={line.label} className="flex items-baseline justify-between gap-3 py-2.5 text-sm">
                <dt className="flex-none text-[var(--app-text-2)]">{line.label}</dt>
                <dd className={`text-right ${line.ok ? "text-[var(--app-text)]" : "font-semibold text-[var(--app-pro)]"}`}>{line.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="flex flex-col gap-2">
          <button type="button" disabled={busy} onClick={() => void check()} className="min-h-12 border border-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-text)]">{busy ? "Checking…" : lines ? "Check again" : "Check Apple Health"}</button>
          {runsFound > 0 ? <button type="button" disabled={busy} onClick={() => void saveRealRuns()} className="min-h-12 bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">Use these {runsFound} runs</button> : null}
        </div>
        {done ? <p role="status" className="text-[15px] text-[var(--app-text)]">{done}</p> : null}
      </div>
    </section>
  );
}
