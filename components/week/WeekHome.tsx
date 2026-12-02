"use client";

import { Check, Ellipsis } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { RealRunsCard } from "@/components/health/RealRunsCard";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS, dayIndexInPlanWeek } from "@/lib/dates";
import { syncRuns } from "@/lib/health/sync";
import { applyChanges, runForSession, runLine, sessionDate, signals, type Signal } from "@/lib/running/loop";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import type { RunningRecord } from "@/lib/running/types";
import { savePlan } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";
import type { TrainingPlan, UserProfile, WorkoutLog } from "@/lib/types";


type Props = { profile: UserProfile; plan: TrainingPlan; logs: WorkoutLog[]; reload: () => Promise<void> };

export function WeekHome({ profile, plan, logs, reload }: Props) {
  const router = useRouter();
  const coach = getCoach(profile.coachId);
  const [record, setRecord] = useState<RunningRecord | null>(null);
  const today = dayIndexInPlanWeek(plan.weekStartIso);

  const refresh = useCallback(async () => setRecord(await getRunning()), []);
  useEffect(() => { void refresh(); }, [refresh]);

  // New runs from Apple Health fill in the week on their own, on open and whenever the app comes back.
  useEffect(() => {
    const sync = () => void syncRuns(plan).then(async (next) => { if (next) { setRecord(next); await reload(); } }).catch(() => undefined);
    const onShow = () => { if (document.visibilityState === "visible") sync(); };
    sync();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [plan, reload]);

  async function answer(signal: Signal, index: number) {
    if (!record) return;
    const action = signal.actions[index]!;
    if (action.label === "A bit tender") return router.push("/checkin?feel=sore");
    const next: RunningRecord = signal.id.startsWith("bodyPart")
      ? { ...record, clearedAt: new Date().toISOString() }
      : { ...record, dismissed: [...(record.dismissed ?? []), signal.id] };
    if (action.adjust) {
      const applied = applyChanges(plan, [action.adjust()], signal.id.split(":")[0]!);
      await savePlan(applied.plan);
      await saveRunning({ ...next, adjustments: [...(record.adjustments ?? []), ...applied.adjustments] });
      return router.push(`/adjustment?id=${applied.adjustments[0]!.id}`);
    }
    await saveRunning(next);
    setRecord(next);
  }

  async function planThisWeek() {
    if (!record) return;
    await savePlan(buildRunningWeek(record.runs, record.goal ?? "consistency"));
    await reload();
  }

  const open = record ? signals(record, plan, logs) : [];
  const logged = (id: string) => logs.find((log) => log.sessionId === id && log.status !== "skipped");
  const adjusted = (id: string) => record?.adjustments?.find((a) => a.sessionId === id && a.status === "applied");
  const todaySession = today == null ? undefined : plan.sessions.find((s) => s.dayIndex === today);
  // Ask about the most recent run that hasn't had a check-in yet, from the last two days.
  const toCheckIn = [...plan.sessions].sort((a, b) => b.dayIndex - a.dayIndex).find((s) => logged(s.id) && !record?.checkins?.some((c) => c.sessionId === s.id)
    && Date.now() - sessionDate(plan, s).getTime() < 2 * 86_400_000);
  const start = new Date(plan.weekStartIso);
  const end = new Date(start); end.setDate(end.getDate() + 6);
  const range = `${start.toLocaleDateString(undefined, { month: "short", day: "numeric" })} to ${end.toLocaleDateString(undefined, { month: "short", day: "numeric" })}`;
  // "Long run · 4.5 mi" reads better split: the kind leads, the distance sits on the right.
  const parts = (title: string) => { const [kind, miles] = title.split(" · "); return { kind: kind ?? title, miles: miles?.replace(/ mi$/, "") }; };
  const milesOf = (title: string) => Number(parts(title).miles ?? 0);
  const plannedMiles = plan.sessions.reduce((sum, s) => sum + milesOf(s.title), 0);
  const doneRuns = plan.sessions.filter((s) => logged(s.id));
  const ranMiles = record ? plan.sessions.reduce((sum, s) => { const run = logged(s.id) ? runForSession(plan, s, record.runs) : undefined; return sum + (run ? run.distanceM / 1609.344 : 0); }, 0) : 0;
  const today_ = todaySession ? parts(todaySession.title) : null;

  return (
    <main className="flex min-h-[100dvh] flex-col gap-6 bg-[var(--app-canvas)] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1.5rem,env(safe-area-inset-top))]">
      <header className="flex flex-col gap-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">{today == null ? "Last week" : range}</p>
            <h1 className="mt-2 text-[2.375rem] font-semibold leading-none tracking-[-0.035em] text-[var(--app-text)]">Your week</h1>
          </div>
          <Link href="/more" aria-label="More" className="flex size-11 items-center justify-center border border-[var(--app-line)] bg-[var(--app-raised)] text-[var(--app-text)]"><Ellipsis size={20} aria-hidden /></Link>
        </div>
        {/* The week at a glance: one square a day, orange once it's run. */}
        <div className="flex flex-col gap-2.5">
          <div role="img" aria-label={`${doneRuns.length} of ${plan.sessions.length} runs done`} className="grid grid-cols-7 gap-1.5">
            {DAY_LABELS.map((label, d) => {
              const session = plan.sessions.find((s) => s.dayIndex === d);
              const fill = !session ? "var(--app-raised-strong)" : logged(session.id) ? "var(--app-accent)" : today != null && d < today ? "color-mix(in srgb, var(--app-muted), transparent 55%)" : "var(--app-text)";
              return (
                <div key={label} className="flex flex-col items-center gap-1.5">
                  <span className="h-2 w-full" style={{ background: fill, boxShadow: d === today ? "0 0 0 1.5px var(--app-canvas), 0 0 0 3px var(--app-text)" : undefined }} />
                  <span className={`text-[11px] font-semibold ${d === today ? "text-[var(--app-text)]" : "text-[var(--app-muted)]"}`}>{label.slice(0, 1)}</span>
                </div>
              );
            })}
          </div>
          <p className="text-[15px] tabular-nums text-[var(--app-text-2)]">
            <span className="font-semibold text-[var(--app-text)]">{doneRuns.length} of {plan.sessions.length}</span> runs · <span className="font-semibold text-[var(--app-text)]">{Math.round(ranMiles * 10) / 10}</span> of {Math.round(plannedMiles * 10) / 10} miles
          </p>
        </div>
      </header>

      {record ? <RealRunsCard record={record} onDone={() => void refresh().then(reload)} /> : null}

      {record && !record.sample && !plan.sessions.some((s) => / mi$/.test(s.title)) ? (
        <section className="flex flex-col gap-3 border border-[var(--app-text)] bg-[var(--app-raised)] p-5">
          <p className="eyebrow">From the old app</p>
          <p className="text-base leading-relaxed text-[var(--app-text)]">This week was planned before the running coach. Build a running week from your {record.runs.length} runs in Apple Health instead.</p>
          <button type="button" onClick={() => void planThisWeek()} className="min-h-12 bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">Build my running week</button>
        </section>
      ) : null}

      {today == null ? (
        <section className="flex flex-col gap-4 bg-[var(--app-text)] p-5 text-[var(--app-canvas)]">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] opacity-60">New week</p>
          <p className="font-display text-[1.375rem] leading-tight">Last week is saved. The next one is built from how it went.</p>
          <button type="button" onClick={() => void planThisWeek()} className="min-h-12 bg-[var(--app-canvas)] px-5 text-[15px] font-semibold text-[var(--app-text)]">Plan this week</button>
        </section>
      ) : todaySession || toCheckIn ? (
        <section aria-label="Today" className="flex flex-col gap-4 bg-[var(--app-text)] p-5 text-[var(--app-canvas)]">
          <p className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] opacity-60">Today · {DAY_LABELS[today]}</p>
          {todaySession && today_ ? (
            <Link href={`/workout/${todaySession.id}`} className="flex flex-col gap-2">
              <span className="flex items-baseline gap-2">
                {today_.miles ? <span className="font-display text-[3.5rem] leading-[0.9] tracking-[-0.04em] tabular-nums">{today_.miles}</span> : null}
                {today_.miles ? <span className="text-base font-semibold opacity-70">mi</span> : null}
                <span className="ml-auto self-start text-[15px] font-semibold">{today_.kind}</span>
              </span>
              <span className="text-[15px] leading-relaxed opacity-75">{todaySession.rationale}</span>
              {todaySession.steps[0] ? <span className="border-t border-[color-mix(in_srgb,var(--app-canvas),transparent_80%)] pt-3 text-sm opacity-75">{todaySession.steps.map((step) => step.detail).join(", then ")}</span> : null}
            </Link>
          ) : null}
          {toCheckIn ? (
            <Link href={`/checkin?session=${toCheckIn.id}`} className="flex min-h-12 items-center justify-center bg-[var(--app-accent)] px-5 text-[15px] font-semibold text-white">
              How did {toCheckIn.dayIndex === today ? "today's" : `${DAY_LABELS[toCheckIn.dayIndex]}'s`} run feel?
            </Link>
          ) : null}
        </section>
      ) : null}

      {open.map((signal) => (
        <section key={signal.id} role="status" className={`flex flex-col gap-3.5 bg-[var(--app-raised)] p-5 ${signal.level === "pro" ? "pro-outline" : "border border-[var(--app-line)]"}`}>
          <div className="flex items-center gap-2.5">
            <CoachAvatar coachId={coach.id} size="xs" />
            <span className="text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--app-muted)]">{coach.name}{signal.level === "pro" ? " · worth a pro's eye" : ""}</span>
          </div>
          <p className="text-[17px] leading-relaxed text-[var(--app-text)]">{signal.text}</p>
          <div className="flex flex-wrap gap-2">
            {signal.actions.map((action, i) => (
              <button key={action.label} type="button" onClick={() => void answer(signal, i)}
                className={`min-h-11 px-4 text-[15px] font-semibold ${i === 0 ? "bg-[var(--app-text)] text-[var(--app-canvas)]" : "border border-[var(--app-text)] text-[var(--app-text)]"}`}>{action.label}</button>
            ))}
          </div>
        </section>
      ))}

      <section aria-labelledby="days" className="flex flex-col gap-2">
        <h2 id="days" className="eyebrow">Day by day</h2>
        <ol className="flex flex-col border-t border-[var(--app-line)]">
          {DAY_LABELS.map((label, dayIndex) => {
            const session = plan.sessions.find((s) => s.dayIndex === dayIndex);
            const run = session && record ? runForSession(plan, session, record.runs) : undefined;
            const done = session && logged(session.id);
            const past = today != null && dayIndex < today;
            const change = session && adjusted(session.id);
            const p = session ? parts(session.title) : null;
            const isToday = dayIndex === today;
            return (
              <li key={label} className={`grid grid-cols-[2.75rem_1fr_auto] items-baseline gap-x-3 border-b border-[var(--app-line)] py-4 ${past && !done ? "opacity-60" : ""}`}>
                <span className={`text-[0.72rem] font-semibold uppercase tracking-[0.08em] ${isToday ? "text-[var(--app-text)] underline decoration-[var(--app-accent)] decoration-2 underline-offset-[6px]" : "text-[var(--app-muted)]"}`}>{label.slice(0, 3)}</span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className={`text-base font-semibold ${session ? "text-[var(--app-text)]" : "text-[var(--app-muted)] font-normal"}`}>{p?.kind ?? "Rest"}</span>
                  {session ? <span className="text-sm leading-snug text-[var(--app-text-2)]">{done ? run ? runLine(run) : "Done" : past ? "Not run. That's fine." : session.rationale}</span> : null}
                  {change ? <Link href={`/adjustment?id=${change.id}`} className="self-start text-sm font-semibold text-[var(--app-text)] underline underline-offset-4">Changed. See why</Link> : null}
                </span>
                {session ? (
                  <span className={`flex items-center gap-1.5 text-[15px] font-semibold tabular-nums ${done ? "text-[var(--app-accent)]" : "text-[var(--app-text)]"}`}>
                    {done ? <Check size={16} aria-label="Done" /> : null}{p?.miles ? `${p.miles} mi` : ""}
                  </span>
                ) : <span />}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2.5">
          <Link href="/checkin" className="flex min-h-12 items-center justify-center border border-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-text)]">Check in</Link>
          <Link href="/progress" className="flex min-h-12 items-center justify-center border border-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-text)]">Your running</Link>
        </div>
        <Link href="/coach" className="flex items-center justify-center gap-2 py-2 text-[15px] text-[var(--app-text-2)]"><CoachAvatar coachId={coach.id} size="xs" />Talk to {coach.name}</Link>
      </div>
      <p className="text-center text-[13px] text-[var(--app-muted)]">A running profile, not a medical assessment.</p>
    </main>
  );
}
