"use client";

import { Check } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { RealRunsCard } from "@/components/health/RealRunsCard";
import { MilesTrend } from "@/components/te/Charts";
import { Key } from "@/components/te/Key";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS } from "@/lib/dates";
import { syncRuns } from "@/lib/health/sync";
import { createId } from "@/lib/ids";
import { applyChanges, beforePlan, runForSession, runLine, sessionDate, signals, weekLoad, type Signal, type WeekLoad } from "@/lib/running/loop";
import { buildRunningWeek, runOf } from "@/lib/running/plan-engine";
import type { RunningRecord } from "@/lib/running/types";
import { sessionMinutes, WEEK, weekAction, weekView } from "@/lib/running/week-view";
import { deleteLog, savePlan, upsertLog } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";
import type { TrainingPlan, UserProfile, WorkoutLog } from "@/lib/types";
import { InstrumentPlate } from "./InstrumentPlate";
import { WeekInstrument } from "./WeekInstrument";

type Props = { profile: UserProfile; plan: TrainingPlan; logs: WorkoutLog[]; reload: () => Promise<void> };

export function WeekHome({ profile, plan, logs, reload }: Props) {
  const router = useRouter();
  const coach = getCoach(profile.coachId);
  const [record, setRecord] = useState<RunningRecord | null>();
  const [failed, setFailed] = useState(false);
  const [at, setAt] = useState<number | null>(null); // null follows today
  const [undoId, setUndoId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  const refresh = useCallback(async () => {
    try { setRecord(await getRunning()); setFailed(false); } catch { setFailed(true); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);

  // New runs from Apple Health fill in the week on their own, on open and whenever the app comes back.
  useEffect(() => {
    const sync = () => void syncRuns(plan).then(async (next) => { if (next) { setRecord(next); await reload(); } }).catch(() => undefined);
    const onShow = () => { if (document.visibilityState === "visible") sync(); };
    sync();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [plan, reload]);

  // After logging, the key offers undo for a moment, then asks how it felt. Undo stays in Today below.
  const [offerUndo, setOfferUndo] = useState(false);
  useEffect(() => {
    if (!offerUndo) return;
    const timer = setTimeout(() => setOfferUndo(false), 5000);
    return () => clearTimeout(timer);
  }, [offerUndo]);

  const day = new Date().toDateString(); // a week left open overnight moves on to the new day
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const view = useMemo(() => weekView(plan, logs, record ?? null), [plan, logs, record, day]);
  const { today } = view;
  const shown = at ?? today ?? WEEK;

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

  /** One change at a time; if saving fails the glass says so and nothing on screen pretends it worked. */
  async function save(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setNotice("");
    try { await work(); } catch { setNotice("That didn’t save. Try again."); } finally { setBusy(false); }
  }
  const planThisWeek = () => save(async () => {
    if (!record) return;
    await savePlan(buildRunningWeek(record.runs, record.goal ?? "consistency"));
    await reload();
    setAt(null);
  });
  const logToday = (sessionId: string) => save(async () => {
    const session = plan.sessions.find((s) => s.id === sessionId)!, id = createId();
    await upsertLog({ id, sessionId, status: "completed", completedAt: new Date().toISOString(), actualMinutes: sessionMinutes(session) || undefined });
    setUndoId(id); setOfferUndo(true);
    await reload();
  });
  const undoLog = () => save(async () => {
    if (undoId) await deleteLog(undoId);
    setUndoId(null); setOfferUndo(false);
    await reload();
  });

  const open = record ? signals(record, plan, logs) : [];
  const logged = (id: string) => logs.find((log) => log.sessionId === id && log.status !== "skipped");
  const adjusted = (id: string) => record?.adjustments?.find((a) => a.sessionId === id && a.status === "applied");
  const todaySession = today == null ? undefined : plan.sessions.find((s) => s.dayIndex === today);
  // Ask about the most recent run that hasn't had a check-in yet, from the last two days.
  const toCheckIn = [...plan.sessions].sort((a, b) => b.dayIndex - a.dayIndex).find((s) => logged(s.id) && !record?.checkins?.some((c) => c.sessionId === s.id)
    && Date.now() - sessionDate(plan, s).getTime() < 2 * 86_400_000);
  const load = record ? weekLoad(record.runs, plan, logs) : null;
  const action = weekAction(view, shown, plan, logs, toCheckIn, offerUndo);
  const line = notice || (open.length && (shown === today || shown === WEEK) ? `${coach.name} noticed something. It’s just below.` : view.readings[shown]!.line);

  function act() {
    if (action.do === "plan") void planThisWeek();
    else if (action.do === "back") setAt(null);
    else if (action.do === "undo") void undoLog();
    else if (action.do === "ran") void logToday(action.sessionId!);
    else router.push(action.do === "feel" ? `/checkin?session=${action.sessionId}` : action.do === "run" ? `/workout/${action.sessionId}` : "/checkin");
  }

  if (failed) return (
    <main className="week-home flex min-h-[100dvh] flex-col justify-center px-4 text-[var(--te-label)]">
      <section role="alert" className="te-plate flex flex-col gap-3 p-5">
        <p className="text-base leading-relaxed">Your runs didn’t load. They’re still saved.</p>
        <Key wide tone="signal" legend="Try again" onPress={() => void refresh()} />
      </section>
    </main>
  );
  if (record === undefined) return <InstrumentPlate />;

  const ink2 = "text-[color-mix(in_srgb,var(--te-label),transparent_30%)]";
  return (
    <main className="week-home min-h-[100dvh] pb-[max(2rem,env(safe-area-inset-bottom))] text-[var(--te-label)]">
      <h1 className="sr-only">Your week</h1>
      <WeekInstrument view={view} at={shown} coach={coach} action={action} line={line} busy={busy} onSelect={(next) => { setNotice(""); setAt(next === today ? null : next); }} onAction={act} />

      <div className="mx-auto flex max-w-[460px] flex-col gap-4 px-3">
        {open.map((signal) => (
          <section key={signal.id} role="status" className={`te-plate flex flex-col gap-3.5 p-5 ${signal.level === "pro" ? "pro-outline" : ""}`}>
            <div className="flex items-center gap-2.5">
              <CoachAvatar coachId={coach.id} size="xs" />
              <span className="te-label opacity-70">{coach.name}{signal.level === "pro" ? " · worth a pro's eye" : ""}</span>
            </div>
            <p className="text-[17px] leading-relaxed">{signal.text}</p>
            <div className="flex flex-col gap-2">
              {signal.actions.map((choice, i) => (
                <Key key={choice.label} wide tone={i === 0 ? "dark" : "light"} disabled={busy} legend={choice.label} onPress={() => void save(() => answer(signal, i))} />
              ))}
            </div>
          </section>
        ))}

        {todaySession ? (
          <section aria-label="Today" className="te-plate flex flex-col gap-3 p-5">
            <p className="te-label opacity-70">Today&apos;s run</p>
            <p className="text-[17px] leading-relaxed">{todaySession.steps.map((step) => step.detail).join(", then ") || todaySession.rationale}</p>
            <Key wide legend="Run details" sub="Open" href={`/workout/${todaySession.id}`} />
            {undoId ? <Key wide tone="light" disabled={busy} legend="Undo “I ran it”" onPress={() => void undoLog()} /> : null}
          </section>
        ) : null}

        {record ? <RealRunsCard record={record} onDone={() => void refresh().then(reload)} /> : null}

        {record && !record.sample && !plan.sessions.some((s) => runOf(s)) ? (
          <section className="te-plate flex flex-col gap-3 p-5">
            <p className="te-label opacity-70">From the old app</p>
            <p className="text-base leading-relaxed">This week was planned before the running coach. Build a running week from your {record.runs.length} runs in Apple Health instead.</p>
            <Key wide legend="Build my running week" disabled={busy} onPress={() => void planThisWeek()} />
          </section>
        ) : null}

        {load ? <LoadBand load={load} /> : null}

        <section aria-labelledby="days" className="te-plate flex flex-col px-5 pt-5">
          <h2 id="days" className="te-label opacity-70">Day by day</h2>
          <ol className="flex flex-col">
            {DAY_LABELS.map((label, dayIndex) => {
              const session = plan.sessions.find((s) => s.dayIndex === dayIndex);
              const run = session && record ? runForSession(plan, session, record.runs) : undefined;
              const done = session && logged(session.id);
              const skipped = session && !done && logs.some((log) => log.sessionId === session.id);
              const past = today == null || dayIndex < today;
              const change = session && adjusted(session.id);
              const parsed = session ? runOf(session) : null;
              return (
                <li key={label} className={`grid grid-cols-[2.75rem_1fr_auto] items-baseline gap-x-3 py-4 ${dayIndex < 6 ? "te-seam" : ""} ${past && !done ? "opacity-60" : ""}`}>
                  <span className={`te-label ${dayIndex === today ? "underline decoration-[var(--te-signal)] decoration-2 underline-offset-[6px]" : "opacity-70"}`}>{label.slice(0, 3)}</span>
                  <span className="flex min-w-0 flex-col gap-1">
                    <span className={`text-base ${session ? "font-semibold" : `font-normal ${ink2}`}`}>{session?.title.split(" · ")[0] ?? "Rest"}</span>
                    {session ? <span className={`text-sm leading-snug ${ink2}`}>{done ? run ? runLine(run) : "Logged by hand" : skipped ? "Skipped" : past ? beforePlan(plan, session) ? "Your week was planned after this day" : "Not run. That's fine." : session.rationale}</span> : null}
                    {change ? <Link href={`/adjustment?id=${change.id}`} className="self-start text-sm font-semibold underline underline-offset-4">Changed. See why</Link> : null}
                  </span>
                  {session ? (
                    <span className="num flex items-center gap-1.5 text-[15px] font-bold">
                      {done ? <Check size={16} aria-label="Done" /> : null}{parsed ? `${parsed.miles} mi` : ""}
                    </span>
                  ) : <span />}
                </li>
              );
            })}
          </ol>
        </section>

        <div className="grid grid-cols-2 gap-3">
          <Key wide tone="light" legend="Check in" href="/checkin" />
          <Key wide tone="light" legend="Your running" href="/progress" />
        </div>
        <p className={`text-center text-[13px] ${ink2}`}>A running profile, not a medical assessment.</p>
      </div>
    </main>
  );
}

/** Is this week normal for me: six weeks of miles, a bracket over the usual range, and this week's run and plan. */
function LoadBand({ load }: { load: WeekLoad }) {
  return (
    <section aria-label="This week against your usual" className="te-display flex flex-col gap-1.5">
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
    </section>
  );
}
