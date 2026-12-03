"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { RunReceipt } from "@/components/run/RunReceipt";
import { Seg } from "@/components/te/Display";
import { Key } from "@/components/te/Key";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS } from "@/lib/dates";
import { createId } from "@/lib/ids";
import { onboardingRedirect } from "@/lib/navigation/onboarding";
import { runForSession } from "@/lib/running/loop";
import { METERS_PER_MILE, type RunSummary } from "@/lib/running/types";
import { getPlan, getProfile, listLogs, upsertLog } from "@/lib/store";
import { getRunning } from "@/lib/store/running";
import type { PlanSession, TrainingPlan, WorkoutLog } from "@/lib/types";

/** One planned run: what it is, what it's for, and the parts of it. Run it or don't; no guilt either way. */
export default function RunPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [state, setState] = useState<{ plan: TrainingPlan; session: PlanSession | null; log?: WorkoutLog; run?: RunSummary; runs: RunSummary[]; coachName: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      const [profile, plan, logs, record] = await Promise.all([getProfile(), getPlan(), listLogs(), getRunning()]);
      const dest = onboardingRedirect(profile, plan);
      if (dest || !plan) return router.replace(dest ?? "/");
      const session = plan.sessions.find((s) => s.id === sessionId) ?? null;
      setState({
        plan, session,
        log: logs.findLast((log) => log.sessionId === sessionId),
        run: session && record ? runForSession(plan, session, record.runs) : undefined,
        runs: record?.runs ?? [], coachName: getCoach(profile?.coachId).name,
      });
    })();
  }, [sessionId, router]);

  if (!state) return <main className="min-h-[100dvh] bg-[var(--app-canvas)]" />;
  const { session, log, run } = state;
  if (!session) return (
    <main className="flex min-h-[100dvh] flex-col gap-4 bg-[var(--app-canvas)] px-5 pt-[max(1.5rem,env(safe-area-inset-top))]">
      <p className="text-[17px] text-[var(--app-text)]">This run isn&apos;t in your week anymore.</p>
      <Link href="/today" className="font-semibold text-[var(--app-text)] underline underline-offset-4">Back to your week</Link>
    </main>
  );

  const [kind, miles] = session.title.split(" · ");
  const minutes = session.steps.reduce((sum, step) => sum + (step.durationMin ?? 0), 0);
  const done = log && log.status !== "skipped";
  const weekFrom = new Date(state.plan.weekStartIso).getTime();
  const weekMiles = Math.round(state.runs.filter((r) => Date.parse(r.startedAt) >= weekFrom).reduce((sum, r) => sum + r.distanceM / METERS_PER_MILE, 0) * 10) / 10;
  const weekPlanned = state.plan.sessions.reduce((sum, s) => sum + Number(s.title.match(/([\d.]+) mi/)?.[1] ?? 0), 0);
  const runNumber = run ? state.runs.filter((r) => r.startedAt <= run.startedAt).length : 0;
  const drift = run?.hrThirds ? run.hrThirds[2] - run.hrThirds[0] : null;
  const note = `${session.rationale}${drift == null ? "" : Math.abs(drift) <= 5 ? " Your heart rate held steady start to finish." : drift > 0 ? ` Your heart rate rose ${drift} bpm from the first third to the last.` : ""}`;

  async function record(status: WorkoutLog["status"]) {
    if (saving || !session) return;
    setSaving(true);
    await upsertLog({ id: createId(), sessionId: session.id, status, completedAt: new Date().toISOString(), actualMinutes: status === "completed" ? minutes || undefined : undefined });
    router.push(status === "completed" ? `/checkin?session=${session.id}` : "/today");
  }

  return (
    <main className="flex min-h-[100dvh] flex-col gap-5 bg-[var(--te-chassis)] px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] text-[var(--te-label)]">
      <Key tone="light" href="/today" ariaLabel="Back to your week" legend={<ChevronLeft size={18} aria-hidden />} sub="Week" className="w-[60px]" />

      <header className="flex flex-col gap-3">
        <div className="te-display flex flex-col gap-3">
          <div className="flex justify-between gap-3">
            <span className="te-flag uppercase" data-on>{DAY_LABELS[session.dayIndex]} · {kind}</span>
            {miles && minutes ? <span className="te-flag" data-on style={{ color: "var(--te-lcd-on)" }}>ABOUT {minutes} MIN</span> : null}
          </div>
          <div className="flex items-end justify-end gap-2">
            <Seg text={String(miles?.replace(/ mi$/, "") ?? minutes)} size={64} />
            <span className="te-flag pb-1.5" data-on>{miles ? "MI" : "MIN"}</span>
          </div>
        </div>
        <p className="text-[17px] leading-relaxed opacity-80">{session.rationale}</p>
      </header>

      <section aria-labelledby="parts" className="flex flex-col gap-2">
        <h2 id="parts" className="te-label opacity-70">{session.steps.length > 1 ? "The run" : "How to run it"}</h2>
        <ol className="flex flex-col">
          {session.steps.map((step, i) => (
            <li key={i} className="te-seam grid grid-cols-[1.75rem_1fr_auto] items-baseline gap-x-3 py-4">
              <span className="num text-sm font-bold opacity-60">{String(i + 1).padStart(2, "0")}</span>
              <span className="flex flex-col gap-1">
                <span className="text-base font-semibold">{step.name}</span>
                <span className="text-sm leading-snug opacity-75">{step.detail}</span>
              </span>
              <span className="num text-sm opacity-70">{step.durationMin ? `${step.durationMin} min` : ""}</span>
            </li>
          ))}
        </ol>
      </section>

      {done && run ? (
        <RunReceipt run={run} kind={kind ?? session.title} number={runNumber} weekMiles={weekMiles} weekPlanned={weekPlanned} note={note} coachName={state.coachName} />
      ) : done ? (
        <section className="te-plate flex flex-col gap-1 p-4">
          <p className="te-label opacity-70">Done</p>
          <p className="text-base">Logged.</p>
        </section>
      ) : log?.status === "skipped" ? (
        <p className="text-[15px] opacity-75">Skipped. The rest of the week stays as it is.</p>
      ) : null}

      <div className="mt-auto flex flex-col gap-3">
        {done ? (
          <Key wide tone="signal" href={`/checkin?session=${session.id}`} legend="How did it feel?" />
        ) : (
          <>
            <Key wide tone="signal" disabled={saving} onPress={() => void record("completed")} legend="I ran it" sub="Log" />
            {log?.status !== "skipped" ? <Key wide tone="light" disabled={saving} onPress={() => void record("skipped")} legend="Skip this run" /> : null}
          </>
        )}
        {!done ? <p className="text-center text-[13px] opacity-70">Runs from Apple Health mark themselves done.</p> : null}
      </div>
    </main>
  );
}
