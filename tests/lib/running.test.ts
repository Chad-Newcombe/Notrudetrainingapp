import { describe, expect, it } from "vitest";
import { heartThirds, runSteps } from "@/lib/health/runs";
import { firstRead, formatPace, weeklyMiles } from "@/lib/running/first-read";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import { sampleRuns } from "@/lib/running/sample";

const now = new Date(2026, 10, 25, 9); // a Wednesday
const runs = sampleRuns(now);

describe("first read", () => {
  it("reads eight weeks of runs with solid confidence and the right rhythm", () => {
    const read = firstRead(runs, now);
    expect(read.runsFound).toBe(23);
    expect(read.weeksOfHistory).toBe(8);
    expect(read.heartRateAvailable).toBe(true);
    expect(read.dayCounts).toEqual([0, 8, 0, 7, 0, 0, 8]);
    expect(read.findings.map((f) => [f.id, f.confidence])).toEqual([["frequency", "solid"], ["easyPace", "solid"], ["longRunHeart", "solid"]]);
    expect(read.findings[0]!.text).toBe("You run about 3 times a week, mostly mornings.");
    expect(read.findings[2]!.text).toMatch(/climbs in the last third/);
    expect(read.weeklyMiles.at(-1)).toBeGreaterThan(read.weeklyMiles.at(-3)!);
  });

  it("marks a short history as an early read and says nothing about heart rate without it", () => {
    const few = runs.slice(0, 4).map(({ hrThirds: _, ...run }) => run);
    const read = firstRead(few, now);
    expect(read.findings.every((f) => f.confidence === "early")).toBe(true);
    expect(read.findings.find((f) => f.id === "longRunHeart")).toBeUndefined();
    expect(read.heartRateAvailable).toBe(false);
  });

  it("reaches back further when the last eight weeks are quiet", () => {
    const later = new Date(now.getTime() + 12 * 7 * 86_400_000); // twelve weeks off since the sample history
    const read = firstRead(runs, later);
    expect(read.runsFound).toBe(23);
    expect(read.weeksOfHistory).toBeGreaterThan(8);
    expect(read.findings[1]!.confidence).toBe("solid");
    expect(firstRead(runs.slice(0, 2), later).weeksOfHistory).toBeGreaterThan(8);
  });

  it("handles no runs", () => {
    expect(firstRead([], now)).toMatchObject({ runsFound: 0, findings: [] });
    expect(weeklyMiles([], now, 3)).toEqual([0, 0, 0]);
  });

  it("formats pace and averages heart rate by thirds", () => {
    expect(formatPace(630)).toBe("10:30");
    const start = 0, end = 3000;
    const samples = [0, 900, 1500, 2100, 2900].map((t, i) => ({ startDate: new Date(t).toISOString(), value: [140, 142, 146, 150, 160][i]! }));
    expect(heartThirds(samples, start, end)).toEqual([141, 146, 155]);
    expect(heartThirds(samples.slice(0, 1), start, end)).toBeUndefined();
  });
});

describe("plan engine", () => {
  it("keeps their days, puts the long run on Sunday and never lets hard days touch", () => {
    const plan = buildRunningWeek(runs, "race", now);
    expect(plan.sessions.map((s) => s.dayIndex)).toEqual([1, 3, 6]);
    expect(plan.sessions.find((s) => s.dayIndex === 6)!.title).toMatch(/^Long run/);
    expect(plan.sessions.find((s) => s.dayIndex === 1)!.title).toMatch(/^Tempo run/);
    expect(plan.sessions.every((s) => s.rationale && s.steps.length)).toBe(true);
    const miles = (title: string) => Number(title.match(/([\d.]+) mi/)![1]);
    const long = miles(plan.sessions.find((s) => s.dayIndex === 6)!.title);
    expect(long).toBeGreaterThanOrEqual(7); // their recent long runs are 5 to 9 miles
    expect(plan.sessions.every((s) => miles(s.title) <= long)).toBe(true);
    expect(plan.sessions.flatMap((s) => s.steps.map((step) => step.detail)).join(" ")).not.toMatch(/\b1 miles\b/);
  });

  it("never plans a bigger week than usual, and a comeback week smaller", () => {
    const miles = (goal: Parameters<typeof buildRunningWeek>[1]) =>
      buildRunningWeek(runs, goal, now).sessions.reduce((sum, s) => sum + Number(s.title.match(/([\d.]+) mi/)![1]), 0);
    const usual = [...weeklyMiles(runs, now, 4)].sort((a, b) => a - b)[2]!;
    expect(miles("consistency")).toBeLessThanOrEqual(usual + 1);
    expect(miles("comeback")).toBeLessThan(miles("consistency"));
    expect(buildRunningWeek(runs, "none", now).sessions.some((s) => s.intensity === "hard")).toBe(false);
  });

  it("sizes a week after a break from the weeks they ran, not a default", () => {
    const later = new Date(now.getTime() + 12 * 7 * 86_400_000);
    const plan = buildRunningWeek(runs, "comeback", later);
    const miles = plan.sessions.reduce((sum, s) => sum + Number(s.title.match(/([\d.]+) mi/)![1]), 0);
    expect(plan.sessions).toHaveLength(2); // three runs a week, one fewer on a comeback
    expect(miles).toBeGreaterThan(5);
    expect(miles).toBeLessThan(14); // under their usual ~15-mile week
    expect(plan.sessions.some((s) => s.intensity === "hard")).toBe(false);
  });

  it("builds a gentle starter week with no history", () => {
    const plan = buildRunningWeek([], "consistency", now);
    expect(plan.sessions.map((s) => s.dayIndex)).toEqual([1, 3, 6]);
    expect(plan.sessions[0]!.steps[0]!.detail).toMatch(/easy enough to talk/);
  });
});

it("keeps one entry per workout when a source repeats it", async () => {
  const { uniqueWorkouts } = await import("@/lib/health/runs");
  const w = { workoutType: "running" as const, duration: 1800, startDate: "2026-09-29T07:00:00Z", endDate: "2026-09-29T07:30:00Z" };
  expect(uniqueWorkouts([{ ...w, platformId: "a" }, { ...w, platformId: "a" }, { ...w, platformId: "b" }])).toHaveLength(2);
  expect(uniqueWorkouts([w, { ...w }])).toHaveLength(1);
});

it("counts a run's steps from one source, not iPhone and Watch added together", () => {
  expect(runSteps([
    { value: 3000, sourceId: "watch" }, { value: 2400, sourceId: "watch" },
    { value: 2900, sourceId: "phone" }, { value: 2300, sourceId: "phone" },
  ])).toBe(5400);
  expect(runSteps([])).toBe(0);
});
