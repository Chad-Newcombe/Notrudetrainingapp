"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { DAY_LABELS } from "@/lib/dates";
import { createId } from "@/lib/ids";
import { onboardingRedirect } from "@/lib/navigation/onboarding";
import { runForSession, runLine } from "@/lib/running/loop";
import type { RunSummary } from "@/lib/running/types";
import { getPlan, getProfile, listLogs, upsertLog } from "@/lib/store";
import { getRunning } from "@/lib/store/running";
import type { PlanSession, TrainingPlan, WorkoutLog } from "@/lib/types";

/** One planned run: what it is, what it's for, and the parts of it. Run it or don't; no guilt either way. */
export default function RunPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const router = useRouter();
  const [state, setState] = useState<{ plan: TrainingPlan; session: PlanSession | null; log?: WorkoutLog; run?: RunSummary } | null>(null);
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

  async function record(status: WorkoutLog["status"]) {
    if (saving || !session) return;
    setSaving(true);
    await upsertLog({ id: createId(), sessionId: session.id, status, completedAt: new Date().toISOString(), actualMinutes: status === "completed" ? minutes || undefined : undefined });
    router.push(status === "completed" ? `/checkin?session=${session.id}` : "/today");
  }

  return (
    <main className="flex min-h-[100dvh] flex-col gap-6 bg-[var(--app-canvas)] px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))]">
      <Link href="/today" aria-label="Back to your week" className="flex size-11 items-center justify-center border border-[var(--app-line)] bg-[var(--app-raised)] text-[var(--app-text)]"><ChevronLeft size={22} aria-hidden /></Link>

      <header className="flex flex-col gap-3">
        <p className="eyebrow">{DAY_LABELS[session.dayIndex]} · {kind}</p>
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[4.5rem] font-semibold leading-[0.85] tracking-[-0.045em] tabular-nums text-[var(--app-text)]">{miles?.replace(/ mi$/, "") ?? minutes}</span>
          <span className="text-lg font-semibold text-[var(--app-muted)]">{miles ? "miles" : "min"}</span>
          {miles && minutes ? <span className="ml-auto text-[15px] tabular-nums text-[var(--app-text-2)]">about {minutes} min</span> : null}
        </div>
        <p className="text-[17px] leading-relaxed text-[var(--app-text-2)]">{session.rationale}</p>
      </header>

      <section aria-labelledby="parts" className="flex flex-col gap-2">
        <h2 id="parts" className="eyebrow">{session.steps.length > 1 ? "The run" : "How to run it"}</h2>
        <ol className="flex flex-col border-t border-[var(--app-line)]">
          {session.steps.map((step, i) => (
            <li key={i} className="grid grid-cols-[1.75rem_1fr_auto] items-baseline gap-x-3 border-b border-[var(--app-line)] py-4">
              <span className="text-sm font-semibold tabular-nums text-[var(--app-muted)]">{i + 1}</span>
              <span className="flex flex-col gap-1">
                <span className="text-base font-semibold text-[var(--app-text)]">{step.name}</span>
                <span className="text-sm leading-snug text-[var(--app-text-2)]">{step.detail}</span>
              </span>
              <span className="text-sm tabular-nums text-[var(--app-muted)]">{step.durationMin ? `${step.durationMin} min` : ""}</span>
            </li>
          ))}
        </ol>
      </section>

      {done ? (
        <section className="flex flex-col gap-1 border border-[var(--app-line)] bg-[var(--app-raised)] p-4">
          <p className="eyebrow">Done</p>
          <p className="text-base text-[var(--app-text)]">{run ? runLine(run) : "Logged."}</p>
        </section>
      ) : log?.status === "skipped" ? (
        <p className="text-[15px] text-[var(--app-text-2)]">Skipped. The rest of the week stays as it is.</p>
      ) : null}

      <div className="mt-auto flex flex-col gap-3">
        {done ? (
          <Link href={`/checkin?session=${session.id}`} className="flex min-h-12 items-center justify-center bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">How did it feel?</Link>
        ) : (
          <>
            <button type="button" disabled={saving} onClick={() => void record("completed")} className="min-h-12 bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">I ran it</button>
            {log?.status !== "skipped" ? <button type="button" disabled={saving} onClick={() => void record("skipped")} className="py-2 text-[15px] text-[var(--app-text-2)]">Skip this run</button> : null}
          </>
        )}
        {!done ? <p className="text-center text-[13px] text-[var(--app-muted)]">Runs from Apple Health mark themselves done.</p> : null}
      </div>
    </main>
  );
}
