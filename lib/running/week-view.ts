import { DAY_LABELS, dayIndexInPlanWeek } from "@/lib/dates";
import type { PlanSession, TrainingPlan, WorkoutLog } from "@/lib/types";
import { formatPace } from "./first-read";
import { beforePlan, runForSession, weekLoad, weekMiles } from "./loop";
import { runOf, type RunKind } from "./plan-engine";
import { METERS_PER_MILE, type RunSummary, type RunningRecord } from "./types";

/** The dial's stops: Monday to Sunday, then the whole week. */
export const WEEK = 7;

export type Kind = RunKind | "other";
export type Meter = { letter: string; kind: Kind | null; planned: number; ran: number; faded: boolean };
/** Everything the glass shows for one stop. The figure is "REST" or a number; stats are [value, unit]. */
export type Reading = { title: string; today: boolean; flag: string; kind: Kind | null; figure: string; unit: string; stats: [string, string][]; next?: { day: string; amount: string; kind: Kind }; line: string };
export type WeekView = { today: number | null; meters: Meter[]; readings: Reading[]; sample: boolean };

const one = (n: number) => (n >= 100 ? String(Math.round(n)) : n.toFixed(1));
const short = (n: number) => String(Math.round(n * 10) / 10);
export const sessionMinutes = (s: PlanSession) => s.steps.reduce((sum, step) => sum + (step.durationMin ?? 0), 0);

/** "at 10:00 to 10:40 per mile" reads as 10:20: the middle of the range, the pace the minutes are worked out from. */
function plannedPace(session: PlanSession): string | null {
  const main = [...session.steps].sort((a, b) => Number(/per mile/.test(b.detail)) - Number(/per mile/.test(a.detail)))[0];
  const m = main?.detail.match(/(\d+):(\d\d)(?: to (\d+):(\d\d))? per mile/);
  if (!m) return null;
  const from = Number(m[1]) * 60 + Number(m[2]);
  return formatPace(m[3] ? (from + Number(m[3]) * 60 + Number(m[4])) / 2 : from);
}

/** The week as the instrument shows it. Facts from the plan and the runs only; the coach speaks in chat. */
export function weekView(plan: TrainingPlan, logs: WorkoutLog[], record: RunningRecord | null, now = new Date()): WeekView {
  const runs: RunSummary[] = record?.runs ?? [];
  const today = dayIndexInPlanWeek(plan.weekStartIso, now);
  const days = DAY_LABELS.map((label, d) => {
    const session = plan.sessions.find((s) => s.dayIndex === d);
    if (!session) return { label, session: null, kind: null, miles: 0, ran: 0, state: "rest" as const, run: undefined, log: undefined };
    const own = logs.filter((l) => l.sessionId === session.id);
    const log = own.findLast((l) => l.status !== "skipped");
    const run = log ? runForSession(plan, session, runs) : undefined;
    const parsed = runOf(session);
    const miles = parsed?.miles ?? 0;
    const past = today === null || d < today;
    const state = log ? "done" as const : own.length ? "skipped" as const : !past ? "ahead" as const : beforePlan(plan, session) ? "before" as const : "missed" as const;
    return { label, session, kind: parsed?.kind ?? "other" as Kind, miles, ran: log ? (run ? run.distanceM / METERS_PER_MILE : miles) : 0, state, run, log };
  });
  // A workout with no distance (weeks from the old app) still gets a bar, sized by its minutes.
  const size = (d: (typeof days)[number]) => d.miles || (d.session ? Math.max(1, sessionMinutes(d.session) / 10) : 0);

  const readings: Reading[] = days.map((d, i) => {
    const base = { title: d.label.toUpperCase(), today: i === today, kind: d.kind };
    if (!d.session) {
      const n = days.findIndex((x, j) => j > i && x.state === "ahead");
      const next = n < 0 ? undefined : { day: days[n]!.label.slice(0, 3).toUpperCase(), amount: days[n]!.miles ? `${short(days[n]!.miles)} MI` : `${sessionMinutes(days[n]!.session!)} MIN`, kind: days[n]!.kind! };
      return { ...base, flag: "", figure: "REST", unit: "", stats: [], next, line: "Nothing planned." };
    }
    const minutes = d.run ? Math.round(d.run.durationSec / 60) : d.log?.actualMinutes ?? sessionMinutes(d.session);
    const pace = d.run ? formatPace(d.run.durationSec / (d.run.distanceM / METERS_PER_MILE)) : d.log ? null : plannedPace(d.session);
    const miles = d.run ? d.ran : d.miles;
    const flag = { done: "DONE", skipped: "SKIPPED", missed: "NOT RUN", before: "", ahead: d.kind === "other" ? "WORKOUT" : d.kind!.toUpperCase() }[d.state];
    const line = d.state === "done" ? (d.run ? (record?.sample ? "Done." : "Done. Counted from Apple Health.") : "Logged by hand.")
      : d.state === "skipped" ? "Skipped. The rest of the week stays as it is."
      : d.state === "missed" ? "Not run. That’s fine."
      : d.state === "before" ? "Your week was planned after this day."
      : d.session.rationale;
    return { ...base, flag, figure: miles ? one(miles) : String(minutes), unit: miles ? "MILES" : "MINUTES",
      stats: [...(miles && minutes ? [[String(minutes), "MIN"] as [string, string]] : []), ...(miles && pace ? [[pace, "/MI"] as [string, string]] : [])], line };
  });

  const planned = days.reduce((sum, d) => sum + d.miles, 0);
  const toGo = days.reduce((sum, d) => sum + (d.state === "ahead" ? d.miles : 0), 0);
  const done = days.filter((d) => d.state === "done").length;
  const count = days.filter((d) => d.session).length;
  const load = record ? weekLoad(record.runs, plan, logs, now) : null;
  const tally = `${done} OF ${count} RUNS`;
  readings.push({
    title: today === null ? "LAST WEEK" : "THIS WEEK", today: false, kind: null, flag: planned ? tally : "",
    figure: planned ? one(weekMiles(plan, logs, runs)) : String(done), unit: planned ? "MILES" : "DONE",
    stats: planned ? [[short(planned), "PLAN"], ...(today === null ? [] : [[short(toGo), "TO GO"] as [string, string]])] : [[String(count), "PLAN"]],
    line: today === null ? "Saved. Next week is built from how this one went." : load ? `${load.word}.` : `${done} of ${count} done.`,
  });
  return {
    today, readings, sample: Boolean(record?.sample),
    meters: days.map((d) => ({ letter: d.label[0]!, kind: d.kind, planned: size(d), ran: d.state === "done" ? d.ran || size(d) : 0, faded: d.state === "missed" || d.state === "skipped" || d.state === "before" })),
  };
}

export type WeekAction = { do: "plan" | "back" | "undo" | "ran" | "feel" | "run" | "checkin"; label: string; hint?: string; sessionId?: string };

/** What the one orange key does right now. `undoable` is the log they just made by hand. */
export function weekAction(view: WeekView, at: number, plan: TrainingPlan, logs: WorkoutLog[], toCheckIn: PlanSession | undefined, undoable: boolean): WeekAction {
  if (view.today === null) return { do: "plan", label: "PLAN THIS WEEK" };
  if (at !== view.today) return { do: "back", label: "BACK TO TODAY" };
  if (undoable) return { do: "undo", label: "LOGGED", hint: "UNDO" };
  const session = plan.sessions.find((s) => s.dayIndex === view.today);
  const done = session && logs.some((l) => l.sessionId === session.id && l.status !== "skipped");
  if (session && !done) {
    const run = runOf(session);
    return { do: "ran", label: run ? "I RAN IT" : "I DID IT", hint: run ? `${run.miles} MI` : `${sessionMinutes(session)} MIN`, sessionId: session.id };
  }
  if (toCheckIn) return { do: "feel", label: toCheckIn.id === session?.id ? "HOW DID IT FEEL?" : `HOW WAS ${DAY_LABELS[toCheckIn.dayIndex]!.toUpperCase()}?`, sessionId: toCheckIn.id };
  return session ? { do: "run", label: "SEE YOUR RUN", sessionId: session.id } : { do: "checkin", label: "CHECK IN" };
}
