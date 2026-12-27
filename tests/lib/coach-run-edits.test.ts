import { describe, expect, it } from "vitest";
import { applyPlanEdits, summarizePlanEdits, type PlanEdit } from "@/lib/coach/plan-edit";
import { runSession } from "@/lib/running/plan-engine";
import type { TrainingPlan } from "@/lib/types";

const pace: [number, number] = [600, 660]; // 10:00 to 11:00 a mile
const plan = (): TrainingPlan => ({
  id: "p", weekStartIso: "2026-11-30", generatedFromGoal: "Running more consistently",
  sessions: [runSession("tempo", 3, 1, pace, "tue"), runSession("easy", 2, 3, pace, "thu"), runSession("long", 5, 6, pace, "sun")],
});
const THURSDAY = 3;

describe("coach edits to runs", () => {
  it("makes today's easy run longer and faster as miles and a tempo, not minutes", () => {
    const edits: PlanEdit[] = [{ op: "set", day: "thursday", miles: 3, runKind: "tempo" }];
    const text = "I want my run today to be longer and faster paced. Today's run";
    const before = plan();
    const after = applyPlanEdits(before, edits, [], text, THURSDAY, [], { easyPace: pace, usualMiles: 10 })!;
    const thursday = after.sessions.find((s) => s.dayIndex === THURSDAY)!;
    expect(thursday.title).toBe("Tempo run · 3 mi");
    expect(thursday.id).toBe("thu");
    expect(thursday.steps.map((s) => s.detail).join(" ")).toContain("9:00 per mile");
    expect(summarizePlanEdits(before, after, edits)[0]).toMatch(/^Changed Thursday from Easy run · 2 mi to Tempo run · 3 mi: 1 mile easy, then 1 mile at about 9:00 per mile/);
  });

  it("turns minutes on a run into miles at their easy pace", () => {
    const after = applyPlanEdits(plan(), [{ op: "set", day: "thursday", minutes: 33 }], [], "make thursday 33 minutes", THURSDAY, [], { easyPace: pace })!;
    expect(after.sessions.find((s) => s.id === "thu")!.title).toBe("Easy run · 3 mi");
  });

  it("makes one easy run harder by turning it into a tempo", () => {
    const after = applyPlanEdits(plan(), [{ op: "harder", day: "thursday" }], [], "make thursday harder", THURSDAY)!;
    expect(after.sessions.find((s) => s.id === "thu")!.title).toBe("Tempo run · 2 mi");
  });

  it("trims a request that would jump the week past a safe increase, and says so", () => {
    const notes: string[] = [];
    const after = applyPlanEdits(plan(), [{ op: "set", day: "sunday", miles: 13 }], [], "make sunday 13 miles", THURSDAY, notes, { easyPace: pace, usualMiles: 10 })!;
    expect(after.sessions.find((s) => s.id === "sun")!.title).toBe("Long run · 8 mi");
    expect(notes[0]).toContain("18 miles against your usual 10");
  });
});

describe("days that have already passed", () => {
  const on = (after: TrainingPlan | null, id: string) => after?.sessions.find((s) => s.id === id)?.dayIndex;

  it("leaves the plan alone and says why when asked to move a run to a past day", () => {
    const before = plan();
    const notes: string[] = [];
    const edits: PlanEdit[] = [{ op: "move", day: "sunday", toDay: "monday" }];
    const after = applyPlanEdits(before, edits, [], "move Sunday to Monday", THURSDAY, notes);
    expect(after).toBe(before);
    expect(summarizePlanEdits(before, after!, edits, notes)).toEqual(["Monday this week has already passed, so nothing changed there. Pick today or a later day this week."]);
  });

  it("still moves a run to today", () => {
    expect(on(applyPlanEdits(plan(), [{ op: "move", day: "sunday", toDay: "friday" }], [], "move Sunday to Friday", 4), "sun")).toBe(4);
  });

  it("moves a missed run onto a busy day without sending that day's run into the past", () => {
    const after = applyPlanEdits(plan(), [{ op: "move", day: "tuesday", toDay: "thursday" }], [], "move Tuesday to Thursday", THURSDAY);
    expect([on(after, "tue"), on(after, "thu"), on(after, "sun")]).toEqual([3, 4, 6]);
  });

  it("changes nothing when a missed run has no free day to push the other run to", () => {
    const before = plan();
    const notes: string[] = [];
    expect(applyPlanEdits(before, [{ op: "move", day: "tuesday", toDay: "sunday" }], [], "move Tuesday to Sunday", 6, notes)).toBe(before);
    expect(notes[0]).toContain("no free day left");
  });

  it("never adds a run to a past day", () => {
    const before = plan();
    const add = (toDay: PlanEdit["toDay"], text: string, today: number) => applyPlanEdits(before, [{ op: "add", newActivity: "run", runKind: "easy", toDay }], [], text, today);
    expect(add("wednesday", "add a run on Wednesday", THURSDAY)).toBe(before);
    expect(add(null, "add a run", 6)).toBe(before); // Sunday is taken and nothing is left after it
    expect(add("sunday", "add a run on Sunday", THURSDAY)!.sessions.map((s) => s.dayIndex)).toEqual([1, 3, 5, 6]);
  });
});
