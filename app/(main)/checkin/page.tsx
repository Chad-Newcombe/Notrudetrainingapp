"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { Key } from "@/components/te/Key";
import { getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS } from "@/lib/dates";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { createId } from "@/lib/ids";
import { applyChanges, bodyPartLabel, checkInReply } from "@/lib/running/loop";
import { BODY_PARTS, type Adjustment, type BodyPart, type Feel } from "@/lib/running/types";
import { savePlan } from "@/lib/store";
import { getRunning, saveRunning } from "@/lib/store/running";

const FEELS: { id: Feel; label: string }[] = [
  { id: "good", label: "Felt good" },
  { id: "tired", label: "Tired" },
  { id: "off", label: "I feel off" },
  { id: "busy", label: "Rough week" },
  { id: "sore", label: "Sore or tight" },
  { id: "pain", label: "Sharp or lasting pain" },
];

export default function CheckInPage() {
  return <Suspense><CheckIn /></Suspense>;
}

/** The heart of the app: one tap, always optional. We listen; we don't chase. */
function CheckIn() {
  const params = useSearchParams();
  const { profile, plan, logs, reload } = useNotrudeStore();
  const [feel, setFeel] = useState<Feel | null>((params.get("feel") as Feel | null) ?? null);
  const [part, setPart] = useState<BodyPart | null>(null);
  const [reply, setReply] = useState<{ text: string; pro?: boolean; adjustments: Adjustment[] } | null>(null);
  const [busy, setBusy] = useState(false);
  if (!profile || !plan) return null;
  const coach = getCoach(profile.coachId);
  const session = plan.sessions.find((s) => s.id === params.get("session"));
  const needsPart = feel === "sore";

  async function send(chosen: Feel, bodyPart: BodyPart | null = part) {
    if (!plan || busy) return;
    setBusy(true);
    const record = await getRunning() ?? { runs: [], syncedAt: new Date().toISOString() };
    const answer = checkInReply({ feel: chosen, bodyPart: bodyPart ?? undefined }, plan, logs);
    const applied = applyChanges(plan, answer.adjustments, chosen);
    if (applied.adjustments.length) await savePlan(applied.plan);
    await saveRunning({
      ...record,
      checkins: [...(record.checkins ?? []), { id: createId(), createdAt: new Date().toISOString(), sessionId: session?.id, feel: chosen, bodyPart: bodyPart ?? undefined }],
      adjustments: [...(record.adjustments ?? []), ...applied.adjustments],
    });
    await reload();
    setReply({ text: answer.text, pro: answer.pro, adjustments: applied.adjustments });
    setBusy(false);
  }

  if (reply) return (
    <main className="flex min-h-[calc(100dvh-47px-max(.75rem,env(safe-area-inset-top)))] flex-col gap-5 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
      <section className={`flex flex-col gap-3 te-card p-5 ${reply.pro ? "pro-outline" : "border border-[var(--app-line)]"}`}>
        <div className="flex items-center gap-2"><CoachAvatar coachId={coach.id} size="xs" /><span className="text-sm font-semibold text-[var(--app-text)]">{coach.name}</span></div>
        <p className="text-lg leading-relaxed text-[var(--app-text)]">{reply.text}</p>
      </section>
      {reply.adjustments.map((a) => (
        <Link key={a.id} href={`/adjustment?id=${a.id}`} className="flex flex-col gap-1 te-card p-4">
          <span className="eyebrow">{DAY_LABELS[a.after.dayIndex]} changed</span>
          <span className="text-base text-[var(--app-text)]"><s className="text-[var(--app-muted)]">{a.before.title}</s> → {a.after.title}</span>
          <span className="text-sm font-semibold text-[var(--app-text)] underline underline-offset-4">See why, or undo</span>
        </Link>
      ))}
      <div className="mt-auto"><Key wide href="/today" legend="Back to your week" /></div>
    </main>
  );

  return (
    <main className="flex min-h-[calc(100dvh-47px-max(.75rem,env(safe-area-inset-top)))] flex-col gap-5 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
      <p className="eyebrow">Check-in · optional</p>
      <h1 className="te-title">
        {session ? `How did ${DAY_LABELS[session.dayIndex]}'s run feel?` : "How are you doing?"}
      </h1>
      <div role="group" aria-label="How you feel" className="grid grid-cols-2 gap-2.5">
        {FEELS.map((option) => (
          <Key key={option.id} wide disabled={busy} tone={feel === option.id ? "dark" : "light"} legend={option.label}
            className={`min-h-16 ${option.id === "pain" || option.id === "sore" ? "col-span-2" : ""} ${option.id === "pain" ? "pro-outline" : ""}`}
            onPress={() => { setFeel(option.id); if (option.id !== "sore") void send(option.id, null); }} />
        ))}
      </div>
      {needsPart ? (
        <section aria-labelledby="where" className="flex flex-col gap-3">
          <h2 id="where" className="eyebrow">Where?</h2>
          <div className="flex flex-wrap gap-2">
            {BODY_PARTS.map((p) => (
              <Key key={p} small disabled={busy} tone={part === p ? "dark" : "light"} legend={bodyPartLabel(p)} onPress={() => { setPart(p); void send("sore", p); }} />
            ))}
          </div>
        </section>
      ) : null}
      <p className="mt-auto text-[13px] text-[var(--app-muted)]">Skip it any time. Pain always goes to a coach, physio or doctor, not to us.</p>
    </main>
  );
}
