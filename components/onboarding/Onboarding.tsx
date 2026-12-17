"use client";


import { requestFirstReadEmail } from "@/lib/email/client";
import { Capacitor } from "@capacitor/core";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { forgetAccount, useAccount } from "@/components/account/AccountProvider";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { Button } from "@/components/ui/Button";
import { Seg } from "@/components/te/Display";
import { ProgressDots } from "@/components/ui/ProgressDots";
import { nativeSignInBody } from "@/lib/account/native-sign-in";
import { COACH_PRESETS, getCoach } from "@/lib/coaches/presets";
import { DAY_LABELS, raceCountdown } from "@/lib/dates";
import { appleHealthAvailable, readRuns } from "@/lib/health/runs";
import { firstRead, formatPace } from "@/lib/running/first-read";
import { buildRunningWeek, goalText } from "@/lib/running/plan-engine";
import { sampleRuns } from "@/lib/running/sample";
import type { FirstRead, RunSummary, RunningGoal } from "@/lib/running/types";
import { saveProfile, savePlan } from "@/lib/store";
import { saveRunning } from "@/lib/store/running";
import type { CoachId, TrainingPlan, UserProfile } from "@/lib/types";

type Step = "welcome" | "connect" | "reading" | "noRuns" | "read" | "goal" | "save" | "plan";
const PROGRESS: Partial<Record<Step, number>> = { welcome: 0, connect: 1, reading: 2, noRuns: 2, read: 3, goal: 4, save: 5 };
const GOALS: { id: RunningGoal; label: string }[] = [
  { id: "race", label: "A race" },
  { id: "consistency", label: "Running more consistently" },
  { id: "comeback", label: "Coming back from a break" },
  { id: "none", label: "Just running, no goal" },
];
// Survives the reload after creating an account or Continue with Apple, so the runner lands back on their plan.
const RESUME_KEY = "notrude-onboarding";

function Screen({ step, eyebrow, title, intro, children, footer, center = false }: { step: Step; eyebrow?: string; title: string; intro?: string; children?: ReactNode; footer: ReactNode; center?: boolean }) {
  const progress = PROGRESS[step];
  return (
    <main className="flex min-h-[100dvh] flex-col bg-[var(--app-canvas)] px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(1.25rem,env(safe-area-inset-top))]">
      {progress !== undefined ? <ProgressDots total={6} current={progress} /> : null}
      <div className={`mt-10 flex flex-1 flex-col gap-5 ${center ? "justify-center pb-16" : ""}`}>
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1 className={`${center ? "text-[2.75rem]" : "text-[2.125rem]"} font-semibold leading-[1.03] tracking-[-0.035em] text-[var(--app-text)]`}>{title}</h1>
        {intro ? <p className="text-[17px] leading-relaxed text-[var(--app-text-2)]">{intro}</p> : null}
        {children}
      </div>
      <div className="mt-8 flex flex-col items-stretch gap-3">{footer}</div>
    </main>
  );
}

const TextLink = ({ children, onClick, href }: { children: ReactNode; onClick?: () => void; href?: string }) => href
  ? <a href={href} className="py-2 text-center text-[15px] text-[var(--app-text-2)]">{children}</a>
  : <button type="button" onClick={onClick} className="py-2 text-center text-[15px] text-[var(--app-text-2)]">{children}</button>;

/** The first read as one display: miles per week, how often and when they run, and their easy pace. */
function ReadPanel({ read }: { read: FirstRead }) {
  const weeks = read.weeklyMiles;
  const peak = Math.max(1, ...weeks);
  const perWeek = read.weeksOfHistory ? Math.max(1, Math.round(read.runsFound / read.weeksOfHistory)) : 0;
  return (
    <section className="te-display flex flex-col gap-4" aria-label="Your first read">
      <div className="flex items-center justify-between">
        <span className="te-flag" data-on>{read.runsFound} RUNS</span>
        <span className="te-flag" style={{ color: "var(--te-lcd-on)" }}>LAST {read.weeksOfHistory} {read.weeksOfHistory === 1 ? "WEEK" : "WEEKS"}</span>
      </div>
      <div>
        <div role="img" aria-label={`Miles per week, last ${weeks.length} weeks, oldest first: ${weeks.join(", ")}`} className="grid h-[72px] items-end gap-1.5" style={{ gridTemplateColumns: `repeat(${weeks.length}, 1fr)` }}>
          {weeks.map((miles, i) => (
            <div key={i} className="flex h-full flex-col items-center justify-end gap-1">
              <span className="te-flag h-3 leading-3" style={{ color: "var(--te-lcd-on)" }}>{miles ? Math.round(miles) : ""}</span>
              <span className="te-bar relative w-full flex-1 bg-[var(--te-lcd-ghost)]">
                <span className="absolute inset-x-0 bottom-0" style={{ height: `${(miles / peak) * 100}%`, background: i === weeks.length - 1 ? "var(--te-lcd-amber)" : "var(--te-blue)" }} />
              </span>
            </div>
          ))}
        </div>
        <div className="mt-1.5 flex justify-between"><span className="te-flag" style={{ color: "var(--te-lcd-muted)" }}>{weeks.length} WKS AGO</span><span className="te-flag" data-on>MILES / WEEK</span><span className="te-flag" style={{ color: "var(--te-lcd-muted)" }}>LAST WK</span></div>
      </div>
      <div className="flex items-end justify-between gap-4 border-t border-[var(--te-lcd-ghost)] pt-3">
        <span className="flex items-end gap-2"><Seg text={String(perWeek)} size={36} /><span className="te-flag pb-1" data-on>RUNS<br />/ WEEK</span></span>
        {read.easyMedian ? <span className="flex items-end gap-2"><Seg text={formatPace(read.easyMedian)} size={36} /><span className="te-flag pb-1" data-on>EASY<br />/ MI</span></span> : null}
      </div>
      <div role="img" aria-label={`Runs by weekday, Monday first: ${read.dayCounts.join(", ")}`} className="grid grid-cols-7 gap-1.5">
        {read.dayCounts.map((count, d) => {
          const share = read.weeksOfHistory ? count / read.weeksOfHistory : 0;
          return (
            <span key={d} className="flex flex-col items-center gap-1">
              <span className="h-3 w-full" style={{ background: count ? "var(--te-blue)" : "var(--te-lcd-ghost)", opacity: count ? Math.max(0.35, Math.min(1, share * 1.6)) : 1 }} />
              <span className="te-flag" style={{ color: count ? "var(--te-lcd-on)" : "var(--te-lcd-muted)" }}>{DAY_LABELS[d]!.slice(0, 1)}</span>
            </span>
          );
        })}
      </div>
    </section>
  );
}

const Tag = ({ solid }: { solid: boolean }) => <span className={`tag ${solid ? "" : "tag-early"}`}>{solid ? "Solid" : "Early read"}</span>;

export function Onboarding() {
  const router = useRouter();
  const { user } = useAccount();
  const [step, setStep] = useState<Step>("welcome");
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [sample, setSample] = useState(false);
  const [found, setFound] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [why, setWhy] = useState(false);
  const [goal, setGoal] = useState<RunningGoal | null>(null);
  const [race, setRace] = useState({ date: "", distance: "" });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [coachId, setCoachId] = useState<CoachId>("river");
  const [plan, setPlan] = useState<TrainingPlan | null>(null);
  const [busy, setBusy] = useState(false);
  const native = appleHealthAvailable();
  const read = firstRead(runs);

  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(RESUME_KEY) ?? "null") as { runs: RunSummary[]; goal: RunningGoal; sample: boolean; email?: string; race?: { date: string; distance: string } } | null;
      if (!saved) return;
      sessionStorage.removeItem(RESUME_KEY);
      setRuns(saved.runs); setGoal(saved.goal); setSample(saved.sample); setEmail(saved.email ?? ""); if (saved.race) setRace(saved.race);
      setPlan(buildRunningWeek(saved.runs, saved.goal));
      setStep("plan");
    } catch { /* nothing to resume */ }
  }, []);

  async function connect(useSample = false) {
    setError("");
    setStep("reading");
    setFound(null);
    try {
      // Dev only: a tester's real export, put in localStorage by hand, stands in for the sample runs.
      const testRuns = process.env.NODE_ENV !== "production" ? localStorage.getItem("notrude-test-runs") : null;
      const next = useSample ? (testRuns ? JSON.parse(testRuns) as RunSummary[] : sampleRuns()) : await readRuns(setFound);
      setRuns(next); setSample(useSample && !testRuns); setFound(next.length);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Couldn’t read Apple Health.");
      setStep("connect");
    }
  }

  function buildWeek() {
    if (!goal) return;
    setPlan(buildRunningWeek(runs, goal));
    setStep(user ? "plan" : "save");
  }

  // Signs in or creates the account, then reloads so the account store takes over and onboarding resumes at the plan.
  async function authThenResume(path: string, body: () => Promise<unknown>, failure: (status: number) => string) {
    setBusy(true); setError("");
    try {
      sessionStorage.setItem(RESUME_KEY, JSON.stringify({ runs, goal, sample, email, race }));
      const response = await fetch(`/api/auth/${path}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(await body()) });
      if (!response.ok) throw new Error(failure(response.status));
      forgetAccount();
      window.location.assign("/");
    } catch (reason) {
      sessionStorage.removeItem(RESUME_KEY);
      if (!(reason instanceof Error && /cancel/i.test(reason.message))) setError(reason instanceof Error ? reason.message : "Couldn’t save your account. Try again.");
      setBusy(false);
    }
  }

  const signInWithApple = () => authThenResume("sign-in/social", () => nativeSignInBody("apple"), () => "Couldn’t sign in with Apple. Try again.");
  const createAccount = () => authThenResume("sign-up/email", async () => ({ email, password, name: email.split("@")[0] }),
    (status) => status === 429 ? "Too many attempts. Try again in a minute." : "Couldn’t create the account. If you already have one, sign in from the welcome screen.");

  async function start() {
    if (!plan || !goal) return;
    setBusy(true);
    const coach = getCoach(coachId);
    const profile: UserProfile = {
      goalText: goal === "race" && race.date ? `${goalText(goal)}: ${race.distance || "race"} on ${race.date}` : goalText(goal),
      tone: coach.defaultTone, cadence: coach.defaultCadence, motivation: coach.defaultMotivation,
      channels: email ? ["in_app", "email_outline"] : ["in_app"], trackWeight: false, coachId, createdAt: new Date().toISOString(),
    };
    await saveRunning({ runs, goal, race: goal === "race" && race.date ? race : undefined, email: email || undefined, syncedAt: new Date().toISOString(), sample: sample || undefined });
    await savePlan(plan);
    await saveProfile(profile);
    if (user) requestFirstReadEmail();
    router.replace("/today");
  }

  if (step === "welcome") return (
    <Screen step={step} center title="The coach that listens." intro="We watch how you run before we ask you anything. Then we speak up only when it matters."
      footer={<><Button className="w-full" onClick={() => setStep("connect")}>Get started</Button><TextLink href="/account">I already have an account</TextLink></>}>
      <div aria-hidden className="order-first flex gap-1.5">{["--app-selected", "--app-solid", "--app-selected", "--app-accent", "--app-solid", "--app-selected", "--app-text"].map((token, i) => <span key={i} className="size-6" style={{ background: `var(${token})` }} />)}</div>
    </Screen>
  );

  if (step === "connect") return (
    <Screen step={step} title="Connect your watch" intro="We read your runs from Apple Health. Apple Watch, Garmin and most running watches sync there."
      footer={native
        ? <><Button className="w-full" onClick={() => void connect()}>Connect Apple Health</Button><TextLink onClick={() => setWhy(!why)}>Why Apple Health?</TextLink></>
        : <><Button className="w-full" onClick={() => void connect(true)}>Try it with sample runs</Button><TextLink onClick={() => setWhy(!why)}>Why Apple Health?</TextLink></>}>
      <div className="bg-[var(--app-solid)] p-4 text-[15px] text-[#161514]">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em]">What we read</p>
        <ul className="mt-2 space-y-1"><li>Runs: distance, time, pace and cadence</li><li>Heart rate, resting heart rate and HRV</li><li>VO2 max, sleep, steps and weight</li></ul>
      </div>
      <div className="bg-[var(--app-selected)] p-4 text-[15px] text-[#161514]">
        <p className="text-[0.7rem] font-semibold uppercase tracking-[0.08em]">What we never do</p>
        <p className="mt-2">Sell your data or use it for ads. You can delete everything any time.</p>
      </div>
      <p className="text-[15px] text-[var(--app-text-2)]">Coach chats are answered by Anthropic’s AI, using your training details. <a href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">How we handle your data</a></p>
      {why ? <p className="text-[15px] text-[var(--app-text-2)]">Apple Health is where your watch already sends your runs, so there&apos;s nothing new to set up. We only read; we never write to it.</p> : null}
      {!native ? <p className="text-[15px] text-[var(--app-muted)]">{Capacitor.isNativePlatform()
        ? "This version of the app can't reach Apple Health. Update from TestFlight to use your own runs, or look around with sample runs for now."
        : "Apple Health is only on iPhone. Here you can see how it works with eight weeks of sample runs."}</p> : null}
      {error ? <p role="alert" className="text-[15px] text-[var(--app-pro)]">{error}</p> : null}
    </Screen>
  );

  if (step === "reading") {
    const done = found !== null && runs.length === found;
    const rows: [string, string][] = [["Runs found", found === null ? "…" : String(found)], ["Weeks of history", done ? String(read.weeksOfHistory) : "…"], ["Heart rate", done ? (read.heartRateAvailable ? "Available" : "Not shared") : "…"]];
    return (
      <Screen step={step} title="Reading your last few weeks" intro="No questions yet. We're watching first."
        footer={<Button className="w-full" disabled={!done} onClick={() => setStep(runs.length ? "read" : "noRuns")}>See your first read</Button>}>
        <dl className="border-t border-[var(--app-line)]">
          {rows.map(([label, value]) => <div key={label} className="flex justify-between border-b border-[var(--app-line)] py-3.5 text-[15px]"><dt className="text-[var(--app-text-2)]">{label}</dt><dd className="font-semibold tabular-nums text-[var(--app-text)]">{value}</dd></div>)}
          <div className="flex items-center justify-between border-b border-[var(--app-line)] py-3.5 text-[15px]"><dt className="text-[var(--app-muted)]">{done ? "Patterns found" : "Looking for patterns"}</dt><dd aria-hidden className="h-1 w-12 bg-[var(--app-line)]"><span className={`block h-full bg-[var(--app-accent)] ${done ? "w-full" : "w-1/2 animate-pulse"}`} /></dd></div>
        </dl>
        {sample ? <p className="text-[13px] text-[var(--app-muted)]">Sample runs, not yours.</p> : null}
      </Screen>
    );
  }

  if (step === "noRuns") return (
    <Screen step={step} title="Go for a run." intro="We don't see any runs yet. Head out whenever you're ready, any distance, any pace. We'll be here when you get back."
      footer={<><Button className="w-full" onClick={() => setStep("goal")}>Got it</Button><TextLink onClick={() => void connect()}>Check again after my run</TextLink></>}>
      <span aria-hidden className="order-first mt-auto size-9 bg-[var(--app-accent)]" />
    </Screen>
  );

  if (step === "read") return (
    <Screen step={step} title="Here’s what we noticed" footer={<Button className="w-full" onClick={() => setStep("goal")}>Continue</Button>}>
      <ReadPanel read={read} />
      <ul className="flex flex-col">
        {read.findings.map((finding) => (
          <li key={finding.id} className="flex flex-col items-start gap-1.5 border-b border-[var(--app-line)] py-3.5 first:pt-0">
            <p className="text-base text-[var(--app-text)]">{finding.text}</p>
            {finding.detail ? <p className="text-sm text-[var(--app-muted)]">{finding.detail}</p> : null}
            <Tag solid={finding.confidence === "solid"} />
          </li>
        ))}
      </ul>
      <p className="text-[13px] text-[var(--app-muted)]">A running profile, not a medical assessment.{sample ? " These are sample runs." : ""}</p>
    </Screen>
  );

  if (step === "goal") return (
    <Screen step={step} eyebrow="One question" title="What are you working toward?"
      footer={<Button className="w-full" disabled={!goal} onClick={buildWeek}>Build my week</Button>}>
      <div role="radiogroup" aria-label="Your goal" className="flex flex-col gap-2.5">
        {GOALS.map((option) => (
          <button key={option.id} type="button" role="radio" aria-checked={goal === option.id} onClick={() => setGoal(option.id)}
            className={`border px-4 py-4 text-left text-base ${goal === option.id ? "border-[var(--app-text)] bg-[var(--app-selected)] font-semibold text-[#161514]" : "border-[var(--app-line)] bg-[var(--app-raised)] text-[var(--app-text)]"}`}>
            {option.label}
          </button>
        ))}
      </div>
      {goal === "race" ? (
        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex flex-col gap-1 text-sm text-[var(--app-text-2)]">Race day<input type="date" value={race.date} onChange={(e) => setRace({ ...race, date: e.target.value })} className="tactile-input px-3 py-3 text-base text-[var(--app-text)]" /></label>
          <label className="flex flex-col gap-1 text-sm text-[var(--app-text-2)]">Distance<select value={race.distance} onChange={(e) => setRace({ ...race, distance: e.target.value })} className="tactile-input px-3 py-3 text-base text-[var(--app-text)]"><option value="">Pick one</option>{["5K", "10K", "Half marathon", "Marathon", "HYROX", "Relay", "Other"].map((d) => <option key={d}>{d}</option>)}</select></label>
        </div>
      ) : null}
      <p className="text-sm text-[var(--app-muted)]">You can change this any time.</p>
    </Screen>
  );

  if (step === "save") return (
    <Screen step={step} title="Save your read" intro="Now that you've seen what we noticed, keep it. Make an account and your read and plan follow you to any device."
      footer={<>
        <Button className="w-full" disabled={busy || !/^\S+@\S+\.\S+$/.test(email) || password.length < 10} onClick={() => void createAccount()}>{busy ? "One moment…" : "Save my read"}</Button>
        {Capacitor.isNativePlatform() ? <Button variant="ghost" className="w-full" disabled={busy} onClick={() => void signInWithApple()}>Continue with Apple</Button> : null}
        <TextLink onClick={() => { setEmail(""); setStep("plan"); }}>Skip for now, keep it on this device</TextLink>
      </>}>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--app-text)]">Email
        <input type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value.trim())} placeholder="you@example.com" className="tactile-input px-4 py-3.5 text-base font-normal" />
      </label>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--app-text)]">Password
        <input type="password" autoComplete="new-password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="10 or more characters" className="tactile-input px-4 py-3.5 text-base font-normal" />
      </label>
      <p className="text-[13px] text-[var(--app-muted)]">No newsletter. We email only when something in your training needs it. <a href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">Privacy policy</a></p>
      {error ? <p role="alert" className="text-[15px] text-[var(--app-pro)]">{error}</p> : null}
    </Screen>
  );

  // Review your plan
  const coach = getCoach(coachId);
  const raceLine = goal === "race" && race.date ? `${race.distance || "Race"} · ${raceCountdown(race.date)}` : null;
  return (
    <Screen step={step} eyebrow={raceLine ?? "Your first week"} title="Here’s your week."
      intro={read.weeksOfHistory ? `Built from your last ${read.weeksOfHistory} ${read.weeksOfHistory === 1 ? "week" : "weeks"}. Same days you already run, and no bigger than your usual week.` : "A gentle first week. It changes once we've seen you run."}
      footer={<Button className="w-full" disabled={busy} onClick={() => void start()}>{busy ? "One moment…" : "Start my week"}</Button>}>
      <ol className="flex flex-col gap-2.5">
        {plan?.sessions.map((session) => (
          <li key={session.id} className="grid grid-cols-[3rem_1fr] gap-x-3 te-card p-4">
            <span className="eyebrow">{DAY_LABELS[session.dayIndex]?.slice(0, 3)}</span>
            <span className="flex flex-col gap-1"><span className="text-base font-semibold text-[var(--app-text)]">{session.title}</span><span className="text-sm text-[var(--app-text-2)]">{session.rationale}</span><span className="text-sm text-[var(--app-muted)]">{session.steps.map((s) => s.detail).join(", then ")}</span></span>
          </li>
        ))}
      </ol>
      <section aria-labelledby="voice-heading" className="flex flex-col gap-3">
        <h2 id="voice-heading" className="eyebrow">Your coach&apos;s voice</h2>
        <div role="radiogroup" aria-label="Coach voice" className="grid grid-cols-3 gap-2">
          {COACH_PRESETS.map((option) => (
            <button key={option.id} type="button" role="radio" aria-checked={coachId === option.id} onClick={() => setCoachId(option.id)}
              className={`flex flex-col items-center gap-1.5 border px-2 py-3 text-sm font-semibold ${coachId === option.id ? "border-[var(--app-text)] bg-[var(--app-selected)] text-[#161514]" : "border-[var(--app-line)] bg-[var(--app-raised)] text-[var(--app-text)]"}`}>
              <CoachAvatar coachId={option.id} size="sm" />{option.name}
            </button>
          ))}
        </div>
        <p className="text-sm text-[var(--app-muted)]">{coach.vibe}. Same coach, same rules; only the wording changes. You can switch any time.</p>
      </section>
    </Screen>
  );
}
