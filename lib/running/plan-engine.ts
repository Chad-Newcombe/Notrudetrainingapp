import { createId } from "@/lib/ids";
import { weekStartIso } from "@/lib/dates";
import type { PlanSession, TrainingPlan } from "@/lib/types";
import { firstRead, formatPace, usableRuns, weeklyMiles } from "./first-read";
import type { RunSummary, RunningGoal } from "./types";

const GOAL_TEXT: Record<RunningGoal, string> = {
  race: "Training for a race",
  consistency: "Running more consistently",
  comeback: "Coming back from a break",
  none: "Just running",
};
export const goalText = (goal: RunningGoal) => GOAL_TEXT[goal];

export type RunKind = "easy" | "long" | "tempo";
type Kind = RunKind;
const PURPOSE: Record<Kind, string> = {
  easy: "Builds your base without adding fatigue.",
  long: "Your longest run of the week. Teaches your body to keep going.",
  tempo: "Comfortably hard. Raises the pace you can hold.",
};
const TITLE: Record<Kind, string> = { easy: "Easy run", long: "Long run", tempo: "Tempo run" };
/** The kind and miles of a run session, read from its title ("Easy run · 3 mi"); null for anything that isn't a run. */
export function runOf(session: Pick<PlanSession, "title">): { kind: RunKind; miles: number } | null {
  const m = session.title.match(/^(Easy|Long|Tempo) run · ([\d.]+) mi$/);
  return m ? { kind: m[1]!.toLowerCase() as RunKind, miles: Number(m[2]) } : null;
}
const round = (miles: number) => Math.max(1, Math.round(miles * 2) / 2);
const milesText = (miles: number) => `${miles} ${miles === 1 ? "mile" : "miles"}`;

/**
 * A week of runs from their own history, so the first plan looks like the running they already do:
 * same number of runs, same days, about the same distance. No model is involved, so every number can be explained.
 */
export function buildRunningWeek(allRuns: RunSummary[], goal: RunningGoal, now = new Date()): TrainingPlan {
  const runs = usableRuns(allRuns);
  const read = firstRead(runs, now);
  // Their usual week comes from the last 4 weeks, or from every week they ran in when the read reached further back.
  const lookback = read.weeksOfHistory > 8 ? read.weeksOfHistory : 4;
  const recent = weeklyMiles(runs, now, lookback).filter((miles) => miles > 0);
  const usual = recent.length ? [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)]! : 9;
  // Over a longer look back, runs per week they ran, so weeks off don't shrink the week they're used to.
  const perWeek = lookback > 4 && recent.length ? Math.round(read.runsFound / recent.length) : read.weeksOfHistory ? Math.round(read.runsFound / read.weeksOfHistory) : 3;
  const count = Math.min(5, Math.max(2, goal === "comeback" ? perWeek - 1 : perWeek));
  // A comeback starts lower; nobody's first week is bigger than their usual.
  const total = goal === "comeback" ? usual * 0.8 : usual;

  // The days they already run, busiest first; without history, Tue, Thu, Sun.
  const days = read.dayCounts.some(Boolean)
    ? read.dayCounts.map((n, d) => [n, d] as const).filter(([n]) => n > 0).sort((a, b) => b[0] - a[0]).map(([, d]) => d)
    : [1, 3, 6];
  for (const d of [6, 1, 3, 5, 2, 4, 0]) if (days.length < count && !days.includes(d)) days.push(d);
  const chosen = days.slice(0, count).sort((a, b) => a - b);

  // The long run goes on the weekend day they use, else their last run day.
  const longDay = chosen.find((d) => d === 6) ?? chosen.find((d) => d === 5) ?? chosen.at(-1)!;
  // One tempo for race and consistency goals once there are three weeks of history, never next to the long run.
  const tempoDay = count >= 3 && read.weeksOfHistory >= 3 && (goal === "race" || goal === "consistency")
    ? chosen.find((d) => d !== longDay && Math.abs(d - longDay) > 1 && Math.abs(d - longDay) < 6)
    : undefined;

  // The long run follows their own long runs over the same weeks (each week's longest), within 30 to 50% of the week.
  const weekLongs = Array.from({ length: lookback }, (_, w) => w).map((w) => {
    const to = new Date(now); to.setHours(0, 0, 0, 0); to.setDate(to.getDate() - ((to.getDay() + 6) % 7) - 7 * w);
    const from = to.getTime() - 7 * 86_400_000;
    return Math.max(0, ...runs.filter((run) => { const t = Date.parse(run.startedAt); return t >= from && t < to.getTime(); }).map((run) => run.distanceM / 1609.344));
  }).filter(Boolean).sort((a, b) => a - b);
  const usualLong = weekLongs.length ? weekLongs[Math.floor(weekLongs.length / 2)]! : 0;
  const longMiles = Math.min(total * 0.5, Math.max(count >= 3 ? total * 0.3 : total * 0.5, goal === "comeback" ? usualLong * 0.8 : usualLong));
  const tempoMiles = tempoDay === undefined ? 0 : Math.min(Math.max(total * 0.2, 3), 5); // 1 mile each side of at least a mile at tempo
  const easyCount = count - 1 - (tempoDay === undefined ? 0 : 1);
  // An easy run is never longer than three quarters of the long run; any leftover just makes a smaller week.
  const easyMiles = easyCount ? Math.min(longMiles * 0.75, (total - longMiles - tempoMiles) / easyCount) : 0;
  const sessions: PlanSession[] = chosen.map((dayIndex) => {
    const kind: Kind = dayIndex === longDay ? "long" : dayIndex === tempoDay ? "tempo" : "easy";
    return runSession(kind, kind === "long" ? longMiles : kind === "tempo" ? tempoMiles : easyMiles, dayIndex, read.easyPace);
  });

  return { id: createId(), weekStartIso: weekStartIso(now), sessions, generatedFromGoal: goalText(goal) };
}

/** One run: the title carries kind and miles (the week reads miles from it), the steps carry the pace. */
export function runSession(kind: RunKind, rawMiles: number, dayIndex: number, easy?: [number, number], id = createId()): PlanSession {
  const miles = round(rawMiles);
  const paceText = (k: Kind) => !easy ? (k === "tempo" ? "comfortably hard, a few words at a time" : "easy enough to talk")
    : k === "tempo" ? `about ${formatPace(Math.max(300, easy[0] - 60))} per mile, comfortably hard` : `${formatPace(easy[0])} to ${formatPace(easy[1])} per mile, easy enough to talk`;
  const minutes = Math.round((miles * (easy ? (easy[0] + easy[1]) / 2 : 660)) / 60);
  const steps = kind === "tempo"
    ? [
        { name: "Easy warm-up", detail: "1 mile easy", durationMin: 11 },
        { name: "Tempo", detail: `${milesText(round(miles - 2))} at ${paceText("tempo")}`, durationMin: Math.max(8, minutes - 22) },
        { name: "Easy cool-down", detail: "1 mile easy", durationMin: 11 },
      ]
    : [{ name: TITLE[kind], detail: `${milesText(miles)} at ${paceText(kind)}`, durationMin: minutes }];
  return { id, dayIndex, title: `${TITLE[kind]} · ${miles} mi`, rationale: PURPOSE[kind], steps, intensity: kind === "tempo" ? "hard" : kind === "long" ? "moderate" : "easy" };
}
