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
