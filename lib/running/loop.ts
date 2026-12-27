import { DAY_LABELS } from "@/lib/dates";
import { createId } from "@/lib/ids";
import type { PlanSession, TrainingPlan, WorkoutLog } from "@/lib/types";
import { firstRead, formatPace, usableRuns, weeklyMiles } from "./first-read";
import { METERS_PER_MILE, type Adjustment, type BodyPart, type CheckIn, type Feel, type RunSummary, type RunningGoal, type RunningRecord } from "./types";

const DAY = 86_400_000;
const midnight = (date: Date) => { const d = new Date(date); d.setHours(0, 0, 0, 0); return d; };
const sameDay = (a: Date, b: Date) => midnight(a).getTime() === midnight(b).getTime();
const milesOf = (session: PlanSession) => Number(session.title.match(/([\d.]+) mi/)?.[1] ?? 0);
const dayName = (session: PlanSession) => DAY_LABELS[session.dayIndex] ?? "";

/** The calendar day a planned run falls on. */
export function sessionDate(plan: TrainingPlan, session: PlanSession): Date {
  const date = new Date(plan.weekStartIso);
  date.setDate(date.getDate() + session.dayIndex);
  return date;
}

/** The run done on a session's day, if any (the longest, when there were two). */
export function runForSession(plan: TrainingPlan, session: PlanSession, runs: RunSummary[]): RunSummary | undefined {
  const day = sessionDate(plan, session);
  return runs.filter((run) => sameDay(new Date(run.startedAt), day)).sort((a, b) => b.distanceM - a.distanceM)[0];
}

/** A run on a day before the week was planned: nobody asked for it, so it can't be missed. */
export const beforePlan = (plan: TrainingPlan, session: PlanSession) =>
  Boolean(plan.createdAt) && sessionDate(plan, session) < midnight(new Date(plan.createdAt!));

/** Miles run this plan week: recorded runs, plus the planned distance of runs logged by hand that nothing recorded. */
export function weekMiles(plan: TrainingPlan, logs: WorkoutLog[], allRuns: RunSummary[]): number {
  const runs = usableRuns(allRuns);
  const from = new Date(plan.weekStartIso);
  const to = new Date(from); to.setDate(to.getDate() + 7);
  const recorded = runs.filter((r) => { const t = Date.parse(r.startedAt); return t >= from.getTime() && t < to.getTime(); }).reduce((sum, r) => sum + r.distanceM / METERS_PER_MILE, 0);
  const byHand = plan.sessions.filter((s) => logs.some((log) => log.sessionId === s.id && log.status === "completed") && !runForSession(plan, s, runs)).reduce((sum, s) => sum + milesOf(s), 0);
  return Math.round((recorded + byHand) * 10) / 10;
}

/** Logs for planned runs that Apple Health shows were run, so nobody has to tick anything off. */
export function logsFromRuns(plan: TrainingPlan, runs: RunSummary[], logs: WorkoutLog[]): WorkoutLog[] {
  return plan.sessions.flatMap((session) => {
    const run = runForSession(plan, session, runs);
    if (!run || logs.some((log) => log.sessionId === session.id)) return [];
    return [{ id: `run-${run.id}`, sessionId: session.id, status: "completed" as const, completedAt: run.startedAt, actualMinutes: Math.round(run.durationSec / 60), notes: runLine(run) }];
  });
}

/** "4.2 mi · 10:31 per mile" */
export const runLine = (run: RunSummary) => `${(run.distanceM / METERS_PER_MILE).toFixed(1)} mi · ${formatPace(run.durationSec / (run.distanceM / METERS_PER_MILE))} per mile`;

export type Signal = {
  id: string;
  level: "note" | "watch" | "pro";
  text: string;
  actions: { label: string; adjust?: () => { session: PlanSession; after: PlanSession; explanation: string } }[];
};

/** Upcoming sessions, today included, that haven't been run. */
function upcoming(plan: TrainingPlan, logs: WorkoutLog[], now: Date) {
  return plan.sessions.filter((s) => sessionDate(plan, s) >= midnight(now) && !logs.some((log) => log.sessionId === s.id)).sort((a, b) => a.dayIndex - b.dayIndex);
}

/** Shorten a run, keeping its pace guidance. Never lengthens. */
export function shortened(session: PlanSession, miles: number): PlanSession {
  const now = milesOf(session);
  const next = Math.min(now, Math.max(1, Math.round(miles * 2) / 2));
  const ratio = now ? next / now : 1;
  return {
    ...session,
    title: session.title.replace(/[\d.]+ mi/, `${next} mi`),
    steps: session.steps.map((step) => ({ ...step, detail: step.detail.replace(/^[\d.]+ miles?/, `${next} ${next === 1 ? "mile" : "miles"}`), durationMin: step.durationMin ? Math.round(step.durationMin * ratio) : undefined })),
  };
}

/** Swap a hard run for an easy one of about the same length. */
export function madeEasy(session: PlanSession, miles = milesOf(session)): PlanSession {
  const m = Math.max(1, Math.round(miles * 2) / 2);
  const minutes = session.steps.reduce((sum, s) => sum + (s.durationMin ?? 0), 0);
  return {
    ...session,
    title: `Easy run · ${m} mi`,
    rationale: "Easy on purpose. Your body gets the miles without the strain.",
    intensity: "easy",
    steps: [{ name: "Easy run", detail: `${m} ${m === 1 ? "mile" : "miles"}, easy enough to talk`, durationMin: minutes || undefined }],
  };
}

/** Patterns we notice on our own, newest data first. Each one fires once until it's answered. */
export function signals(record: RunningRecord, plan: TrainingPlan, logs: WorkoutLog[], now = new Date()): Signal[] {
  const runs = usableRuns(record.runs);
  const out: Signal[] = [];
  const dismissed = new Set(record.dismissed ?? []);
  const week = plan.weekStartIso.slice(0, 10);
  const next = upcoming(plan, logs, now);

  // Same body part twice in 30 days goes to a pro, and stays until they say it's been looked at.
  const recent = (record.checkins ?? []).filter((c) => c.bodyPart && Date.parse(c.createdAt) > now.getTime() - 30 * DAY && (!record.clearedAt || c.createdAt > record.clearedAt));
  const repeated = Object.entries(recent.reduce<Record<string, number>>((acc, c) => ({ ...acc, [c.bodyPart!]: (acc[c.bodyPart!] ?? 0) + 1 }), {})).find(([, n]) => n >= 2)?.[0];
  if (repeated) {
    const hard = next.find((s) => s.intensity === "hard");
    out.push({ id: `bodyPart:${repeated}`, level: "pro", text: `Your ${repeated} has come up twice this month. Worth having it looked at${hard ? ` before ${dayName(hard)}'s ${hard.title.split(" · ")[0]!.toLowerCase()}` : ""}.`, actions: [{ label: "I've had it looked at" }] });
  }

  // Mileage spike: this week so far against their usual (the median of the four weeks before).
  const usual = weeklyMiles(runs, now, 4).filter(Boolean).sort((a, b) => a - b);
  const thisWeek = runs.filter((r) => Date.parse(r.startedAt) >= new Date(plan.weekStartIso).getTime()).reduce((sum, r) => sum + r.distanceM / METERS_PER_MILE, 0);
  const median = usual.length >= 3 ? usual[Math.floor(usual.length / 2)]! : 0;
  const long = next.find((s) => s.title.startsWith("Long run"));
  if (median && thisWeek >= median * 1.4 && !dismissed.has(`spike:${week}`)) {
    const pct = Math.round((thisWeek / median - 1) * 100 / 5) * 5;
    const trimmed = long ? Math.max(1, Math.round(milesOf(long) * 0.8 * 2) / 2) : 0;
    out.push({
      id: `spike:${week}`, level: "watch",
      text: `I've noticed you ran ${pct}% above your usual this week. That kind of spike is a common pattern before injuries.${long ? ` If you're open to it, I'd trim ${dayName(long)} to ${trimmed} miles instead of ${milesOf(long)}.` : ""}`,
      actions: long ? [
        { label: `Trim to ${trimmed}`, adjust: () => ({ session: long, after: shortened(long, trimmed), explanation: `I trimmed ${dayName(long)}'s long run to ${trimmed} miles because this week is already ${pct}% above your usual. The miles you've run still count.` }) },
        { label: `Keep ${milesOf(long)}` },
      ] : [{ label: "Got it" }],
    });
  }

  // Back after a break: runs on each of the last five days, after a week or more without one.
  const ranOn = (daysAgo: number) => runs.some((r) => sameDay(new Date(r.startedAt), new Date(now.getTime() - daysAgo * DAY)));
  const streak = [0, 1, 2, 3, 4].every(ranOn) || [1, 2, 3, 4, 5].every(ranOn);
  const before = streak && !runs.some((r) => { const t = Date.parse(r.startedAt); return t < midnight(new Date(now.getTime() - 5 * DAY)).getTime() && t > now.getTime() - 13 * DAY; });
  if (before && !dismissed.has(`break:${week}`)) {
    out.push({ id: `break:${week}`, level: "watch", text: "Five days in a row after a break is a big jump, and a common injury trigger. Any tenderness in your legs?", actions: [{ label: "Legs feel fine" }, { label: "A bit tender" }] });
  }

  // Missed two planned runs in a row: say so once, change nothing.
  const missed = plan.sessions.filter((s) => sessionDate(plan, s) < midnight(now) && !beforePlan(plan, s) && !logs.some((log) => log.sessionId === s.id)).sort((a, b) => b.dayIndex - a.dayIndex);
  if (missed.length >= 2 && !dismissed.has(`missed:${week}`)) out.push({ id: `missed:${week}`, level: "note", text: "Noted. The plan's still here when you're ready.", actions: [{ label: "Thanks" }] });

  return out;
}

export type Reply = { text: string; adjustments: { session: PlanSession; after: PlanSession; explanation: string }[]; pro?: boolean };

/**
 * What we say after a check-in, and the change we make, if any. Being heard is often the whole response;
 * a change happens only when something needs to, and only ever lowers load.
 */
export function checkInReply(checkIn: Pick<CheckIn, "feel" | "bodyPart">, plan: TrainingPlan, logs: WorkoutLog[], now = new Date()): Reply {
  const next = upcoming(plan, logs, now).filter((s) => sessionDate(plan, s) > midnight(now));
  const nextHard = next.find((s) => s.intensity === "hard");
  const part = checkIn.bodyPart;
  const replies: Record<Feel, () => Reply> = {
    good: () => ({ text: "Noted. Nothing to change.", adjustments: [] }),
    busy: () => ({ text: "Heard. Weeks like that count too.", adjustments: [] }),
    off: () => ({ text: "Thanks for telling me. Go easy on yourself today.", adjustments: [] }),
    tired: () => ({ text: nextHard ? `Heard. If you still feel this way by ${dayName(nextHard)}, run it easy instead. That's a fine trade.` : "Heard. Sleep counts as training too.", adjustments: [] }),
    sore: () => nextHard
      ? { text: `I swapped your ${nextHard.title.split(" · ")[0]!.toLowerCase()} for an easy run because your ${part ?? "legs"} ${part ? "is" : "are"} tight. You're still on track.`, adjustments: [{ session: nextHard, after: madeEasy(nextHard), explanation: `I swapped ${dayName(nextHard)}'s ${nextHard.title.split(" · ")[0]!.toLowerCase()} for an easy run of the same length because your ${part ?? "legs"} ${part ? "is" : "are"} tight. Hard work on a tight ${part ?? "body"} is how small things become injuries. You're still on track.` }] }
      : { text: `Noted. Keep the next run easy and see how your ${part ?? "legs"} ${part ? "feels" : "feel"}.`, adjustments: [] },
    pain: () => ({
      text: "That sounds like more than soreness. I've paused hard sessions. Please check with a coach, physio or doctor first.",
      pro: true,
      adjustments: next.filter((s) => s.intensity !== "easy").map((s) => ({ session: s, after: madeEasy(s, Math.min(milesOf(s), 3)), explanation: `I paused ${dayName(s)}'s ${s.title.split(" · ")[0]!.toLowerCase()} and made it a short easy run, because of the pain you told me about. Please check with a coach, physio or doctor before running hard again.` })),
    }),
  };
  return replies[checkIn.feel]();
}

/** Applies changes to the plan and returns the new plan and the adjustments to keep, so each can be undone. */
export function applyChanges(plan: TrainingPlan, changes: Reply["adjustments"], rule: string, now = new Date()): { plan: TrainingPlan; adjustments: Adjustment[] } {
  const adjustments = changes.map(({ session, after, explanation }): Adjustment => ({ id: createId(), createdAt: now.toISOString(), sessionId: session.id, rule, before: session, after, explanation, status: "applied" }));
  return { plan: { ...plan, sessions: plan.sessions.map((s) => adjustments.find((a) => a.sessionId === s.id)?.after ?? s) }, adjustments };
}

/** Puts a session back exactly as it was, unless it has already been run. */
export function undoAdjustment(plan: TrainingPlan, adjustment: Adjustment, logs: WorkoutLog[]): TrainingPlan | null {
  if (adjustment.status !== "applied" || logs.some((log) => log.sessionId === adjustment.sessionId)) return null;
  return { ...plan, sessions: plan.sessions.map((s) => s.id === adjustment.sessionId ? adjustment.before : s) };
}

export const bodyPartLabel = (part: BodyPart) => part[0]!.toUpperCase() + part.slice(1);

/** history: the last 6 full weeks of miles, oldest first; the usual range comes from the last 4. */
export type WeekLoad = { soFar: number; planned: number; low: number; high: number; usual: number; word: string; history: number[] };

/**
 * This week against the runner's usual: the range of their last four weeks with running, in words
 * rather than a percentage. Null until there are three such weeks to compare with.
 */
export function weekLoad(runs: RunSummary[], plan: TrainingPlan, logs: WorkoutLog[], now = new Date()): WeekLoad | null {
  const history = weeklyMiles(usableRuns(runs), now, 6);
  const weeks = history.slice(-4).filter(Boolean).sort((a, b) => a - b);
  if (weeks.length < 3) return null;
  const soFar = weekMiles(plan, logs, runs);
  const planned = plan.sessions.reduce((sum, s) => sum + milesOf(s), 0);
  const low = weeks[0]!, high = weeks.at(-1)!, usual = weeks[Math.floor(weeks.length / 2)]!;
  const word = soFar > high * 1.1 ? "Above your usual" : soFar >= low ? "In your range" : planned >= low && planned <= high * 1.1 ? "On track for your usual" : "Lighter than usual";
  return { soFar, planned, low, high, usual, word, history };
}

/** What the coach needs to know about someone's running to change a run sensibly. Sent from the phone, which holds the runs. */
export type RunContext = { goal?: RunningGoal; easyPace?: [number, number]; usualMiles?: number; weeks?: number[] };

export function runContext(record: RunningRecord, now = new Date()): RunContext {
  const runs = usableRuns(record.runs);
  const weeks = weeklyMiles(runs, now, 6);
  const recent = weeks.slice(-4).filter(Boolean).sort((a, b) => a - b);
  return { goal: record.goal, easyPace: firstRead(runs, now).easyPace, usualMiles: recent.length >= 2 ? recent[Math.floor(recent.length / 2)] : undefined, weeks };
}
