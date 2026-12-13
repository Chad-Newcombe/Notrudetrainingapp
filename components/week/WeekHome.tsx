"use client";

import { Check, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { RealRunsCard } from "@/components/health/RealRunsCard";
import { kindColor, MilesTrend, RunRing } from "@/components/te/Charts";
import { Seg } from "@/components/te/Display";
import { Key } from "@/components/te/Key";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS, dayIndexInPlanWeek } from "@/lib/dates";
import { syncRuns } from "@/lib/health/sync";
import { applyChanges, runForSession, runLine, sessionDate, signals, weekLoad, type Signal, type WeekLoad } from "@/lib/running/loop";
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
  const maxMiles = Math.max(1, ...plan.sessions.map((s) => milesOf(s.title)));
  const load = record ? weekLoad(record.runs, plan) : null;
  const ink = "text-[var(--te-label)]";
  const ink2 = "text-[color-mix(in_srgb,var(--te-label),transparent_30%)]";
  const fmt = (n: number) => (Math.round(n * 10) / 10).toFixed(1);

  return (
    <main className={`flex min-h-[100dvh] flex-col gap-4 bg-[var(--te-chassis)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] ${ink}`}>
      <header className="te-plate relative flex items-start justify-between gap-4 px-6 py-5">
        <span className="te-screw left-2.5 top-2.5" /><span className="te-screw right-2.5 top-2.5" /><span className="te-screw bottom-2.5 left-2.5" /><span className="te-screw bottom-2.5 right-2.5" />
        <div className="flex flex-col gap-1.5">
          <p className="te-label flex gap-2"><span className="opacity-70">{range}</span>{today != null ? <><span className="opacity-40">·</span><span>{new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span></> : <span className="opacity-70">· Last week</span>}</p>
          <h1 className="text-[34px] font-light leading-none tracking-normal" style={{ fontFamily: "var(--font-jost)", fontWeight: 300, letterSpacing: 0 }}>Your week</h1>
        </div>
        <Key tone="pop" small legend={<Settings size={14} aria-hidden />} sub="Settings" href="/more" ariaLabel="Settings" className="flex-none self-start" />
      </header>

      {/* The display window: the week as an LCD bar graph. Unlit segments always show; done runs light amber. */}
      <section className="te-display flex flex-col gap-4" aria-label="This week">
        <div className="flex items-center justify-between">
          <span className="te-flag uppercase" data-on>Today · {today == null ? "week over" : today_ ? `${today_.kind.replace(/ run$/, "")}${today_.miles ? ` ${today_.miles} mi` : ""}` : "rest day"}</span>
          <span className="te-flag" data-on style={record && !record.sample ? { color: "var(--te-lcd-on)" } : undefined}>{record && !record.sample ? "HEALTH SYNCED" : "SAMPLE DATA"}</span>
        </div>
        <div role="img" aria-label={`${doneRuns.length} of ${plan.sessions.length} runs done`} className="grid grid-cols-7 items-end gap-2">
          {DAY_LABELS.map((label, d) => {
            const session = plan.sessions.find((s) => s.dayIndex === d);
            const miles = session ? milesOf(session.title) : 0;
            const done = session && logged(session.id);
            const missed = session && !done && today != null && d < today;
            const height = session ? Math.max(8, Math.round((miles / maxMiles) * 56)) : 0;
            return (
              <div key={label} className="flex flex-col items-center gap-1.5">
                {/* Miles sit in a row of their own above the track, so they never land on the unlit segments. */}
                <span className="te-flag h-3 leading-3" style={{ color: done ? kindColor(parts(session!.title).kind) : "var(--te-lcd-on)" }}>{miles || ""}</span>
                <span className="te-bar relative h-[56px] w-full bg-[var(--te-lcd-ghost)]">
                  <span className="absolute inset-x-0 bottom-0" style={{ height, background: session ? kindColor(parts(session.title).kind) : "transparent", opacity: done ? 1 : missed ? 0.15 : 0.45 }} />
                </span>
                <span className="te-flag" data-on={d === today || undefined} style={d === today ? undefined : { color: "var(--te-lcd-muted)" }}>{label.slice(0, 1)}</span>
              </div>
            );
          })}
        </div>
        <div className="flex gap-3">{[...new Set([...plan.sessions].sort((a, b) => a.dayIndex - b.dayIndex).map((s) => parts(s.title).kind))].map((k) => <span key={k} className="te-flag uppercase" style={{ color: "var(--te-lcd-on)" }}><span style={{ color: kindColor(k) }}>■</span> {k.replace(/ run$/, "")}</span>)}</div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-3">
            <RunRing done={doneRuns.length} slices={[...plan.sessions].sort((a, b) => a.dayIndex - b.dayIndex).map((s) => ({ kind: parts(s.title).kind, state: logged(s.id) ? "done" : today != null && s.dayIndex < today ? "missed" : "upcoming" }))} />
            <span className="te-flag" data-on>OF {plan.sessions.length}<br />RUNS</span>
          </span>
          <span className="flex items-end gap-2"><Seg text={fmt(ranMiles)} size={36} /><span className="te-flag pb-1" data-on>OF {fmt(plannedMiles)}<br />MI</span></span>
        </div>
        {load ? <LoadBand load={load} /> : null}
      </section>

      {record ? <RealRunsCard record={record} onDone={() => void refresh().then(reload)} /> : null}

      {record && !record.sample && !plan.sessions.some((s) => / mi$/.test(s.title)) ? (
        <section className="te-plate flex flex-col gap-3 p-5">
          <p className="te-label opacity-70">From the old app</p>
          <p className="text-base leading-relaxed">This week was planned before the running coach. Build a running week from your {record.runs.length} runs in Apple Health instead.</p>
          <Key wide legend="Build my running week" onPress={() => void planThisWeek()} />
        </section>
      ) : null}

      {today == null ? (
        <section className="te-plate flex flex-col gap-4 p-5">
          <p className="te-label opacity-70">New week</p>
          <p className="text-[1.25rem] font-light leading-tight" style={{ fontFamily: "var(--font-jost)" }}>Last week is saved. The next one is built from how it went.</p>
          <Key wide tone="signal" legend="Plan this week" onPress={() => void planThisWeek()} />
        </section>
      ) : todaySession || toCheckIn ? (
        <section aria-label="Today" className="te-plate flex flex-col gap-4 p-5">
          <p className="te-label opacity-70">Today · {DAY_LABELS[today]}</p>
          {todaySession && today_ ? (
            <>
              <div className="te-display flex items-end justify-between gap-3">
                <span className="te-flag" data-on>{today_.kind.toUpperCase()}</span>
                {today_.miles ? <span className="flex items-end gap-1.5"><Seg text={today_.miles} size={44} /><span className="te-flag pb-1" data-on>MI</span></span> : null}
              </div>
              <p className={`text-[15px] leading-relaxed ${ink2}`}>{todaySession.rationale}</p>
              {todaySession.steps[0] ? <p className={`te-seam pb-3 text-sm ${ink2}`}>{todaySession.steps.map((step) => step.detail).join(", then ")}</p> : null}
              <Key wide tone={toCheckIn ? "dark" : "signal"} legend="Open today's run" sub="Go" href={`/workout/${todaySession.id}`} />
            </>
          ) : null}
          {toCheckIn ? (
            <Key wide tone="signal" href={`/checkin?session=${toCheckIn.id}`}
              legend={`How did ${toCheckIn.dayIndex === today ? "today's" : `${DAY_LABELS[toCheckIn.dayIndex]}'s`} run feel?`} />
          ) : null}
        </section>
      ) : null}

      {open.map((signal) => (
        <section key={signal.id} role="status" className={`te-plate flex flex-col gap-3.5 p-5 ${signal.level === "pro" ? "pro-outline" : ""}`}>
          <div className="flex items-center gap-2.5">
            <CoachAvatar coachId={coach.id} size="xs" />
            <span className="te-label opacity-70">{coach.name}{signal.level === "pro" ? " · worth a pro's eye" : ""}</span>
          </div>
          <p className="text-[17px] leading-relaxed">{signal.text}</p>
          <div className="flex flex-col gap-2">
            {signal.actions.map((action, i) => (
              <Key key={action.label} wide tone={i === 0 ? "dark" : "light"} legend={action.label} onPress={() => void answer(signal, i)} />
            ))}
          </div>
        </section>
      ))}

      <section aria-labelledby="days" className="flex flex-col gap-1 pt-2">
        <h2 id="days" className="te-label opacity-70">Day by day</h2>
        <ol className="flex flex-col">
          {DAY_LABELS.map((label, dayIndex) => {
            const session = plan.sessions.find((s) => s.dayIndex === dayIndex);
            const run = session && record ? runForSession(plan, session, record.runs) : undefined;
            const done = session && logged(session.id);
            const past = today != null && dayIndex < today;
            const change = session && adjusted(session.id);
            const p = session ? parts(session.title) : null;
            const isToday = dayIndex === today;
            return (
              <li key={label} className={`te-seam grid grid-cols-[2.75rem_1fr_auto] items-baseline gap-x-3 py-4 ${past && !done ? "opacity-60" : ""}`}>
                <span className={`te-label ${isToday ? "underline decoration-[var(--te-signal)] decoration-2 underline-offset-[6px]" : "opacity-70"}`}>{label.slice(0, 3)}</span>
                <span className="flex min-w-0 flex-col gap-1">
                  <span className={`text-base ${session ? "font-semibold" : `font-normal ${ink2}`}`}>{p?.kind ?? "Rest"}</span>
                  {session ? <span className={`text-sm leading-snug ${ink2}`}>{done ? run ? runLine(run) : "Done" : past ? "Not run. That's fine." : session.rationale}</span> : null}
                  {change ? <Link href={`/adjustment?id=${change.id}`} className="self-start text-sm font-semibold underline underline-offset-4">Changed. See why</Link> : null}
                </span>
                {session ? (
                  <span className="num flex items-center gap-1.5 text-[15px] font-bold">
                    {done ? <Check size={16} aria-label="Done" /> : null}{p?.miles ? `${p.miles} mi` : ""}
                  </span>
                ) : <span />}
              </li>
            );
          })}
        </ol>
      </section>

      <div className="grid grid-cols-2 gap-3 pt-2">
        <Key wide tone="light" legend="Check in" href="/checkin" />
        <Key wide tone="light" legend="Your running" href="/progress" />
        <Key wide legend={`Talk to ${coach.name}`} sub="Coach" href="/coach" className="col-span-2" />
      </div>
      <p className={`text-center text-[13px] ${ink2}`}>A running profile, not a medical assessment.</p>
    </main>
  );
}

/** Is this week normal for me: six weeks of miles, a bracket over the usual range, and this week's run and plan. */
function LoadBand({ load }: { load: WeekLoad }) {
  return (
    <div className="flex flex-col gap-1.5 border-t border-[var(--te-lcd-ghost)] pt-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="te-flag" data-on>VS YOUR USUAL</span>
        <span className="te-flag uppercase" style={{ color: "var(--te-lcd-on)" }}>{load.word}</span>
      </div>
      <MilesTrend history={load.history} soFar={load.soFar} planned={load.planned} low={load.low} high={load.high} />
      <p className="te-flag flex flex-wrap items-center gap-x-1.5" style={{ color: "var(--te-lcd-muted)" }}>
        <svg width="14" height="6" aria-hidden><path d="M1 6V1H13V6" fill="none" stroke="var(--te-lcd-on)" strokeWidth="1.5" /></svg>USUAL {load.low}–{load.high} MI
        <span>·</span><span style={{ color: "var(--te-lcd-amber)" }}>■</span>SO FAR {load.soFar}
        <span>·</span><span style={{ color: "var(--te-lcd-on)" }}>□</span>PLAN {load.planned}
      </p>
    </div>
  );
}
