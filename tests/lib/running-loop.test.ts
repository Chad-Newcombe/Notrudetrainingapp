import { describe, expect, it } from "vitest";
import { applyChanges, checkInReply, logsFromRuns, sessionDate, signals, undoAdjustment, weekLoad, weekMiles } from "@/lib/running/loop";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import { sampleRuns } from "@/lib/running/sample";
import { METERS_PER_MILE, type RunSummary, type RunningRecord } from "@/lib/running/types";

const monday = new Date(2026, 10, 23, 8); // Mon Nov 23
const history = sampleRuns(monday);
const plan = buildRunningWeek(history, "race", monday); // Tue tempo, Thu easy, Sun long
const at = (dayOffset: number, hour = 7) => new Date(monday.getTime() + dayOffset * 86_400_000 + (hour - 8) * 3_600_000);
const run = (when: Date, miles: number): RunSummary => ({ id: `r-${when.toISOString()}`, startedAt: when.toISOString(), kind: "outdoor", durationSec: Math.round(miles * 630), distanceM: Math.round(miles * METERS_PER_MILE) });
const record = (runs: RunSummary[], extra: Partial<RunningRecord> = {}): RunningRecord => ({ runs, syncedAt: monday.toISOString(), ...extra });

describe("running loop", () => {
  it("marks a planned run done from the run Apple Health saw that day", () => {
    const tue = plan.sessions.find((s) => s.dayIndex === 1)!;
    expect(sessionDate(plan, tue).getDate()).toBe(24);
    const logs = logsFromRuns(plan, [run(at(1), 3.1)], []);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ sessionId: tue.id, status: "completed", actualMinutes: 33 });
    expect(logsFromRuns(plan, [run(at(1), 3.1)], logs)).toHaveLength(0);
  });

  it("flags a 40% spike and offers to trim the long run, never lengthen it", () => {
    const big = [...history, run(at(0), 7), run(at(1), 8), run(at(2), 8)];
    const spike = signals(record(big), plan, [], at(3)).find((s) => s.id.startsWith("spike"));
    expect(spike?.text).toMatch(/above your usual this week/);
    const change = spike!.actions[0]!.adjust!();
    const before = Number(change.session.title.match(/([\d.]+) mi/)![1]);
    const after = Number(change.after.title.match(/([\d.]+) mi/)![1]);
    expect(after).toBeLessThan(before);
    expect(signals(record(big, { dismissed: [spike!.id] }), plan, [], at(3)).some((s) => s.id === spike!.id)).toBe(false);
  });

  it("sends a body part mentioned twice to a pro until it's been looked at", () => {
    const checkins = [{ id: "a", createdAt: at(-6).toISOString(), feel: "sore" as const, bodyPart: "calf" as const }, { id: "b", createdAt: at(0).toISOString(), feel: "sore" as const, bodyPart: "calf" as const }];
    const pro = signals(record(history, { checkins }), plan, [], at(0)).find((s) => s.level === "pro");
    expect(pro?.text).toBe("Your calf has come up twice this month. Worth having it looked at before Tuesday's tempo run.");
    expect(signals(record(history, { checkins, clearedAt: at(0, 9).toISOString() }), plan, [], at(0)).some((s) => s.level === "pro")).toBe(false);
  });

  it("says nothing more than 'noted' after two missed runs", () => {
    const missed = signals(record(history), plan, [], at(4, 12)).find((s) => s.id.startsWith("missed"));
    expect(missed).toMatchObject({ level: "note", text: "Noted. The plan's still here when you're ready." });
  });

  it("never calls a run missed when it fell before the week was planned", () => {
    const joined = { ...plan, createdAt: at(4).toISOString() }; // planned on Friday, after Tuesday's and Thursday's runs
    expect(signals(record(history), joined, [], at(5)).some((s) => s.id.startsWith("missed"))).toBe(false);
  });

  it("counts a run logged by hand at its planned miles, and a recorded one only once", () => {
    const tue = plan.sessions.find((s) => s.dayIndex === 1)!;
    const planned = Number(tue.title.match(/([\d.]+) mi/)![1]);
    const byHand = [{ id: "h", sessionId: tue.id, status: "completed" as const, completedAt: at(1).toISOString() }];
    expect(weekMiles(plan, byHand, history)).toBe(planned);
    expect(weekMiles(plan, byHand, [...history, run(at(1), 4)])).toBe(4);
    expect(weekMiles(plan, [{ ...byHand[0]!, status: "skipped" as const }], history)).toBe(0);
  });

  it("swaps the next hard run for an easy one when sore, and pauses hard runs on pain", () => {
    const sore = checkInReply({ feel: "sore", bodyPart: "calf" }, plan, [], monday);
    expect(sore.text).toBe("I swapped your tempo run for an easy run because your calf is tight. You're still on track.");
    expect(sore.adjustments[0]!.after.intensity).toBe("easy");
    const pain = checkInReply({ feel: "pain" }, plan, [], monday);
    expect(pain.pro).toBe(true);
    expect(pain.adjustments.every((a) => a.after.intensity === "easy")).toBe(true);
    expect(pain.adjustments.map((a) => a.session.dayIndex)).toEqual([1, 6]);
    expect(checkInReply({ feel: "busy" }, plan, [], monday)).toEqual({ text: "Heard. Weeks like that count too.", adjustments: [] });
  });

  it("undoes a change exactly, but not after the run is done", () => {
    const sore = checkInReply({ feel: "sore" }, plan, [], monday);
    const applied = applyChanges(plan, sore.adjustments, "sore", monday);
    const adjustment = applied.adjustments[0]!;
    expect(applied.plan.sessions.find((s) => s.id === adjustment.sessionId)!.intensity).toBe("easy");
    expect(undoAdjustment(applied.plan, adjustment, [])).toEqual(plan);
    expect(undoAdjustment(applied.plan, adjustment, [{ id: "l", sessionId: adjustment.sessionId, status: "completed", completedAt: "x" }])).toBeNull();
  });
});

describe("weekLoad", () => {
  const now = new Date("2026-12-03T12:00:00"); // a Thursday
  const plan = { weekStartIso: "2026-11-30T00:00:00", sessions: [{ id: "a", dayIndex: 5, title: "Long run · 6 mi" }, { id: "b", dayIndex: 1, title: "Easy run · 4 mi" }] } as unknown as Parameters<typeof weekLoad>[1];
  const run = (day: string, miles: number) => ({ id: day, startedAt: `${day}T08:00:00`, kind: "outdoor" as const, durationSec: miles * 600, distanceM: miles * 1609.344 });
  const history = [run("2026-11-03", 8), run("2026-11-10", 10), run("2026-11-17", 12), run("2026-11-24", 9)];

  it("needs three weeks of running to compare with", () => {
    expect(weekLoad(history.slice(0, 2), plan, [], now)).toBeNull();
  });
  it("puts this week in words against the usual range", () => {
    expect(weekLoad(history, plan, [], now)).toMatchObject({ low: 8, high: 12, planned: 10, soFar: 0, word: "On track for your usual" });
    expect(weekLoad(history, plan, [], now)!.history).toHaveLength(6);
    expect(weekLoad([...history, run("2026-12-01", 9)], plan, [], now)!.word).toBe("In your range");
    expect(weekLoad([...history, run("2026-12-01", 14)], plan, [], now)!.word).toBe("Above your usual");
  });
});
