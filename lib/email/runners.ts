import "server-only";
import type { AccountDb } from "@/lib/account/server";
import { parseRecord } from "@/lib/account/records";
import type { RunningRecord } from "@/lib/running/types";
import type { TrainingPlan, WorkoutLog } from "@/lib/types";

export type Runner = { userId: string; email: string; record: RunningRecord; plan: TrainingPlan | null; logs: WorkoutLog[] };

const valid = <T>(collection: "meta" | "logs", key: string, payload: string) => parseRecord({ collection, key, value: JSON.parse(payload) })?.value as T | undefined;

/** Everyone signed in with real runs saved, with what an email needs. Sample runs and guests never get email. */
export async function listRunners(db: AccountDb, userId?: string): Promise<Runner[]> {
  const { rows } = await db.query(
    `SELECT r.user_id, u.email, r.record_key, r.payload FROM coaching_record r JOIN "user" u ON u.id = r.user_id
     WHERE r.collection = 'meta' AND r.record_key IN ('running', 'plan') ${userId ? "AND r.user_id = $1" : ""}`, userId ? [userId] : []);
  const byUser = new Map<string, Partial<Runner>>();
  for (const row of rows) {
    const entry: Partial<Runner> = byUser.get(row.user_id) ?? { userId: row.user_id, email: row.email };
    if (row.record_key === "running") entry.record = valid<RunningRecord>("meta", "running", row.payload);
    else entry.plan = valid<TrainingPlan>("meta", "plan", row.payload) ?? null;
    byUser.set(row.user_id, entry);
  }
  const runners = [...byUser.values()].filter((r): r is Runner => Boolean(r.record && !r.record.sample && r.record.runs.length && r.email));
  for (const runner of runners) {
    runner.plan ??= null;
    const logs = await db.query(`SELECT record_key, payload FROM coaching_record WHERE user_id = $1 AND collection = 'logs'`, [runner.userId]);
    runner.logs = logs.rows.map((row) => valid<WorkoutLog>("logs", row.record_key, row.payload)).filter((l): l is WorkoutLog => Boolean(l));
  }
  return runners;
}

/** Saves the running record back after an email, keeping whatever else the phone wrote meanwhile. */
export async function markRunning(db: AccountDb, userId: string, patch: (current: RunningRecord) => RunningRecord) {
  const { rows } = await db.query(`SELECT payload FROM coaching_record WHERE user_id = $1 AND collection = 'meta' AND record_key = 'running'`, [userId]);
  if (!rows[0]) return;
  const next = patch(JSON.parse(rows[0].payload) as RunningRecord);
  await db.query(`UPDATE coaching_record SET payload = $2 WHERE user_id = $1 AND collection = 'meta' AND record_key = 'running'`, [userId, JSON.stringify(next)]);
}
