import { Health, type Workout } from "@capgo/capacitor-health";
import { appleHealthAvailable } from "@/lib/health/apple";
import type { RunSummary } from "@/lib/running/types";

const DAY = 86_400_000;
// Runs plus what a coach needs around them. Read only; nothing is written to Health.
const READ = ["workouts", "heartRate", "steps", "distance", "sleep", "restingHeartRate"] as const;

export { appleHealthAvailable };

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Average heart rate in each third of the run, from the samples inside it. */
export function heartThirds(samples: { startDate: string; value: number }[], start: number, end: number): [number, number, number] | undefined {
  const third = (end - start) / 3;
  const parts = [0, 1, 2].map((i) => samples.filter((s) => { const t = Date.parse(s.startDate); return t >= start + i * third && t < start + (i + 1) * third; }).map((s) => s.value));
  return parts.every((part) => part.length) ? parts.map((part) => Math.round(mean(part))) as [number, number, number] : undefined;
}

async function summarize(workout: Workout): Promise<RunSummary> {
  const start = Date.parse(workout.startDate);
  const end = Date.parse(workout.endDate);
  const [heart, steps] = await Promise.all([
    Health.readSamples({ dataType: "heartRate", startDate: workout.startDate, endDate: workout.endDate, limit: 2000 }).catch(() => ({ samples: [] })),
    Health.readSamples({ dataType: "steps", startDate: workout.startDate, endDate: workout.endDate, limit: 500 }).catch(() => ({ samples: [] })),
  ]);
  const totalSteps = steps.samples.reduce((sum, s) => sum + s.value, 0);
  return {
    id: workout.platformId ?? `${workout.startDate}-${workout.duration}`,
    startedAt: workout.startDate,
    kind: workout.workoutType === "runningTreadmill" ? "treadmill" : "outdoor",
    durationSec: Math.round(workout.duration),
    distanceM: Math.round(workout.totalDistance ?? 0),
    hrThirds: heartThirds(heart.samples, start, end),
    cadenceSpm: totalSteps > 0 ? Math.round(totalSteps / (workout.duration / 60)) : undefined,
    source: workout.sourceName,
  };
}

/** Asks iOS for read access, then summarizes up to `limit` runs from the last `days` days, newest first. */
export async function readRuns(onProgress?: (found: number) => void, now = new Date(), limit = 60, days = 84): Promise<RunSummary[]> {
  const { available, reason } = await Health.isAvailable();
  if (!available) throw new Error(reason || "Apple Health isn’t available on this device.");
  await Health.requestAuthorization({ read: [...READ], requestHistoryAccess: true });
  const range = { startDate: new Date(now.getTime() - days * DAY).toISOString(), endDate: now.toISOString(), limit: 200 };
  const lists = await Promise.all((["running", "runningTreadmill"] as const).map((workoutType) =>
    Health.queryWorkouts({ ...range, workoutType }).then((result) => result.workouts, () => [] as Workout[])));
  const workouts = lists.flat().sort((a, b) => b.startDate.localeCompare(a.startDate)).slice(0, limit);
  onProgress?.(workouts.length);
  const runs: RunSummary[] = [];
  // A few at a time, so a long history doesn't open hundreds of HealthKit queries at once.
  for (let i = 0; i < workouts.length; i += 6) runs.push(...await Promise.all(workouts.slice(i, i + 6).map(summarize)));
  return runs;
}

/** New runs from the last two weeks merged into what's saved, newest first, keeping at most 300. */
export function mergeRuns(saved: RunSummary[], fresh: RunSummary[]): RunSummary[] {
  const byId = new Map(saved.map((run) => [run.id, run]));
  for (const run of fresh) byId.set(run.id, run);
  return [...byId.values()].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 300);
}

/** Resting heart rate (last 14 days) and sleep (last 7 nights) for the Health screen, averaged. */
export async function readBody(now = new Date()): Promise<{ restingHr?: number; sleepHours?: number }> {
  const since = (days: number) => new Date(now.getTime() - days * DAY).toISOString();
  const [heart, sleep] = await Promise.all([
    Health.readSamples({ dataType: "restingHeartRate", startDate: since(14), endDate: now.toISOString(), limit: 30 }).catch(() => ({ samples: [] })),
    Health.readSamples({ dataType: "sleep", startDate: since(7), endDate: now.toISOString(), limit: 500 }).catch(() => ({ samples: [] })),
  ]);
  // Each night is grouped by the day it ends; time in bed and awake don't count as sleep.
  const nights = new Map<string, number>();
  for (const s of sleep.samples) {
    if (s.sleepState === "inBed" || s.sleepState === "awake") continue;
    const night = s.endDate.slice(0, 10);
    nights.set(night, (nights.get(night) ?? 0) + Date.parse(s.endDate) - Date.parse(s.startDate));
  }
  return {
    restingHr: heart.samples.length ? Math.round(mean(heart.samples.map((s) => s.value))) : undefined,
    sleepHours: nights.size ? Math.round((mean([...nights.values()]) / 3_600_000) * 10) / 10 : undefined,
  };
}
