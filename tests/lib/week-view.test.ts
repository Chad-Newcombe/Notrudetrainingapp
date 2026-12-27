import { describe, expect, it } from "vitest";
import { sampleRuns } from "@/lib/running/sample";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import { WEEK, weekAction, weekView } from "@/lib/running/week-view";
import { METERS_PER_MILE } from "@/lib/running/types";
import type { WorkoutLog } from "@/lib/types";

const monday = new Date(2026, 10, 23, 8);
const history = sampleRuns(monday);
const plan = { ...buildRunningWeek(history, "race", monday), createdAt: monday.toISOString() }; // Tue tempo, Thu easy, Sun long
const on = (d: number, hour = 9) => new Date(2026, 10, 23 + d, hour);
const record = { runs: history, syncedAt: monday.toISOString() };
const byDay = (d: number) => plan.sessions.find((s) => s.dayIndex === d)!;
const log = (d: number, extra: Partial<WorkoutLog> = {}): WorkoutLog => ({ id: `l${d}`, sessionId: byDay(d).id, status: "completed", completedAt: on(d).toISOString(), ...extra });
const miles = (d: number) => Number(byDay(d).title.match(/([\d.]+) mi/)![1]);

describe("weekView", () => {
  it("shows today's run with its miles, minutes, middle pace and purpose", () => {
    const view = weekView(plan, [], record, on(3));
    const thu = view.readings[3]!;
    expect(view.today).toBe(3);
    expect(thu).toMatchObject({ title: "THURSDAY", today: true, flag: "EASY", unit: "MILES", figure: miles(3).toFixed(1), line: byDay(3).rationale });
    expect(thu.stats.map(([, unit]) => unit)).toEqual(["MIN", "/MI"]);
  });

  it("points a rest day at the next run, and at nothing when none is left", () => {
    const view = weekView(plan, [], record, on(4));
    expect(view.readings[4]).toMatchObject({ figure: "REST", next: { day: "SUN", kind: "long" } });
    expect(weekView(plan, [log(6)], record, on(4)).readings[4]!.next).toBeUndefined();
  });

  it("adds up runs logged by hand and counts only what is still ahead as to go", () => {
    const week = weekView(plan, [log(3)], record, on(3, 20)).readings[WEEK]!;
    expect(week.figure).toBe(miles(3).toFixed(1));
    expect(week.flag).toBe("1 OF 3 RUNS");
    expect(week.stats).toContainEqual([String(miles(6)), "TO GO"]); // Tuesday was missed, so it isn't ahead
  });

  it("shows the real distance and pace of a recorded run", () => {
    const run = { id: "r", startedAt: on(1, 7).toISOString(), kind: "outdoor" as const, durationSec: 2400, distanceM: 4 * METERS_PER_MILE };
    expect(weekView(plan, [log(1)], { ...record, runs: [...history, run] }, on(2)).readings[1]).toMatchObject({ flag: "DONE", figure: "4.0", stats: [["40", "MIN"], ["10:00", "/MI"]], line: "Done. Counted from Apple Health." });
  });

  it("never says a day before the plan was not run", () => {
    const late = weekView({ ...plan, createdAt: on(3).toISOString() }, [], record, on(4));
    expect(late.readings[1]).toMatchObject({ flag: "", line: "Your week was planned after this day." });
    expect(late.readings[3]).toMatchObject({ flag: "NOT RUN" });
  });

  it("reads old weeks without miles in minutes", () => {
    const old = { ...plan, sessions: [{ ...byDay(3), title: "Strength", steps: [{ name: "Lift", detail: "d", durationMin: 40 }] }] };
    const view = weekView(old, [], null, on(3));
    expect(view.readings[3]).toMatchObject({ figure: "40", unit: "MINUTES", flag: "WORKOUT", stats: [] });
    expect(view.readings[WEEK]).toMatchObject({ figure: "0", unit: "DONE" });
  });
});

describe("weekAction", () => {
  const act = (day: number, at: number, logs: WorkoutLog[], checkIn?: number, undoable = false) => {
    const now = on(day);
    return weekAction(weekView(plan, logs, record, now), at, plan, logs, checkIn === undefined ? undefined : byDay(checkIn), undoable);
  };
  it("gives the orange key one job at a time", () => {
    expect(act(3, 3, [])).toMatchObject({ do: "ran", hint: `${miles(3)} MI` });
    expect(act(3, 5, [])).toMatchObject({ do: "back" });
    expect(act(3, WEEK, [])).toMatchObject({ do: "back" });
    expect(act(3, 3, [log(3)], 3, true)).toMatchObject({ do: "undo" });
    expect(act(3, 3, [log(3)], 3)).toMatchObject({ do: "feel", label: "HOW DID IT FEEL?" });
    expect(act(4, 4, [log(3)], 3)).toMatchObject({ do: "feel", label: "HOW WAS THURSDAY?" });
    expect(act(3, 3, [log(3)])).toMatchObject({ do: "run" });
    expect(act(4, 4, [])).toMatchObject({ do: "checkin" });
    expect(act(9, WEEK, [])).toMatchObject({ do: "plan" });
    expect(act(3, 3, [log(3, { status: "skipped" })])).toMatchObject({ do: "ran" });
  });
});
