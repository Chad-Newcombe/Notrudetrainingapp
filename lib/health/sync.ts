import { appleHealthAvailable, mergeRuns, readRuns } from "@/lib/health/runs";
import { logsFromRuns } from "@/lib/running/loop";
import type { RunningRecord } from "@/lib/running/types";
import { listLogs, upsertLog } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";
import type { TrainingPlan } from "@/lib/types";

const KEY = "notrude-runs-synced";
const EVERY = 15 * 60_000;

/**
 * Brings new runs from Apple Health into the saved record and ticks off planned runs they match.
 * The first time there's nothing saved it reads 12 weeks; after that, the last two. Sample data is left
 * for the Sample runs card to replace. Returns the saved record when anything changed.
 */
export async function syncRuns(plan: TrainingPlan | null, { force = false } = {}): Promise<RunningRecord | null> {
  if (!appleHealthAvailable()) return null;
  if (!force) {
    try {
      if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < EVERY) return null;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch { /* sync anyway */ }
  }
  const saved = await getRunning();
  if (saved?.sample) return null;
  const fresh = await readRuns(undefined, new Date(), saved ? 30 : 60, saved ? 14 : 84);
  if (!fresh.length && saved) return null;
  const next: RunningRecord = saved
    ? { ...saved, runs: mergeRuns(saved.runs, fresh), syncedAt: new Date().toISOString() }
    : { runs: fresh, goal: "consistency", syncedAt: new Date().toISOString() };
  await saveRunning(next);
  if (plan) for (const log of logsFromRuns(plan, next.runs, await listLogs())) await upsertLog(log);
  return next;
}
