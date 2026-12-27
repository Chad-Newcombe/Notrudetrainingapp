import "fake-indexeddb/auto";
import { beforeEach, expect, it } from "vitest";
import { clearAll, deleteLog, getPlan, listLogs, savePlan, upsertLog } from "@/lib/store";
import type { TrainingPlan } from "@/lib/types";

const week = (id: string, weekStartIso: string): TrainingPlan => ({ id, weekStartIso, sessions: [], generatedFromGoal: "Run" });
beforeEach(() => clearAll());

it("dates a new week once and keeps that date through edits", async () => {
  await savePlan(week("a", "2026-12-21T08:00:00.000Z"));
  const made = (await getPlan())!.createdAt;
  expect(Date.parse(made!)).not.toBeNaN();
  await new Promise((r) => setTimeout(r, 5));
  await savePlan(week("b", "2026-12-21T08:00:00.000Z"));
  expect(await getPlan()).toMatchObject({ id: "b", createdAt: made });
  await savePlan(week("c", "2026-12-28T08:00:00.000Z"));
  expect((await getPlan())!.createdAt).not.toBe(made);
});

it("takes back one log and leaves the others", async () => {
  for (const id of ["x", "y"]) await upsertLog({ id, sessionId: id, status: "completed", completedAt: new Date().toISOString() });
  await deleteLog("x");
  expect((await listLogs()).map((log) => log.id)).toEqual(["y"]);
});
