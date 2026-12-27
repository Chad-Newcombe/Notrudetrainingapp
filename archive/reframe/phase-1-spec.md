# Reframe phase 1: data list and API spec

Source: the Notion page "Not Rude Training: reframe build plan" (Nov 29). This is phase 1 of 4. Nothing here is built yet; phase 2 starts after Will signs off on this spec and the open questions at the end.

## How the iOS app is built today

- **Shell:** Capacitor 8 (Swift Package Manager). The iPhone app is a native shell whose web view loads the hosted Next.js app at `NOTRUDE_APP_URL` (`capacitor.config.ts`). A deploy to notrude.vercel.app updates the app with no new build; a new TestFlight build is needed only for native changes (plugins, entitlements, Info.plist).
- **Web app:** Next.js 15 / React 19 on Vercel. Accounts are better-auth on Supabase Postgres, with Apple and Google sign-in done natively in the app (`@capgo/capacitor-social-login`).
- **Storage:** one table, `coaching_record (user_id, collection, record_key, payload JSON)`, plus the auth tables. Collections are whitelisted in `lib/account/records.ts`.
- **Builds:** `testflight-N` tags run `.github/workflows/ios.yml` on GitHub Actions. Build 6 is the latest on TestFlight.
- **Not on main:** production runs branch `codex/coach-data-foundations`, which is 19 commits ahead of `main`. This branch starts from it.

**Decided (Nov 29):** keep the Capacitor shell. It already gets native HealthKit, native sign-in and App Store distribution.

## Can HealthKit be added as is?

Yes. It's mostly done:

- `@capgo/capacitor-health@8.13.0` is installed. The app has the HealthKit entitlement and both usage strings, and since build 6 it reads workouts, steps, sleep, resting heart rate and weight (`lib/health/apple.ts`).
- Everything the reframe needs is in the plugin:
  - **Runs:** `queryWorkouts({ workoutType: "running" | "runningTreadmill" })` returns duration, total distance, start and end, source watch, and lap events. Its `anchor` lets each sync read only new runs.
  - **Heart rate during a run:** `readSamples({ dataType: "heartRate" })` over each run's time window. That gives average HR and HR in the first third, last third and finish.
  - **Cadence:** there's no cadence type. It comes from `steps` over the run window divided by minutes, and only when the watch writes steps, which is what "where shared" means.
  - **Sleep and resting HR:** already read, used by the short-sleep rule.
  - **Long history:** `requestAuthorization` takes `requestHistoryAccess`, so the first read can see more than recent weeks.
- **Change needed:** the read list grows from five types to six by adding `heartRate`. Weight is dropped, because a running profile doesn't need it. This needs one TestFlight build, because iOS asks again for new types.

## Where the work happens

The phone reads HealthKit and sends **run summaries**, not raw samples: one row per run with derived numbers. The server keeps those, works out the first read, runs the rules engine, builds the plan and sends email. That keeps raw health data on the phone, keeps one source of truth for rules and email, and lets rules run when the app is closed (the weekly email).

## Data models

All of these live as new collections in the existing `coaching_record` table, so the live database needs no schema change. *shortcut: JSON rows scanned per user; move runs to their own table if one user's history passes a few thousand runs.*

```ts
type RunSummary = {          // collection "runs", key = HealthKit workout UUID
  id: string;
  startedAt: string;         // ISO with offset
  localDate: string;         // YYYY-MM-DD in the runner's time zone
  kind: "outdoor" | "treadmill";
  durationSec: number;
  distanceM: number;
  paceSecPerKm: number;
  avgHr?: number;
  hrThirds?: [number, number, number];   // first, middle and last third of the run
  finishHr?: number;                     // last 5 minutes
  cadenceSpm?: number;
  source: string;            // "Apple Watch", "Garmin Connect", ...
};

type DailyHealth = {         // collection "daily", key = localDate
  localDate: string;
  sleepMin?: number;
  restingHr?: number;
};

type Runner = {              // meta "runner"
  goal: "race" | "consistency" | "comeback" | "none";
  race?: { name?: string; date: string; distance: "5k" | "10k" | "half" | "marathon" | "hyrox" | "relay" | "other" };
  hasCoach: boolean;         // true: we never overrule the plan, only point back to the coach
  persona: "habitual" | "relay" | "hybrid";  // derived; drives reply wording
  units: "mi" | "km";
  timeZone: string;          // IANA, from the phone
  syncAnchor?: string;       // HealthKit anchor for incremental sync
};

type Finding = {
  id: "frequency" | "easyPace" | "longRunDrift" | string;
  title: string;             // "You run about 3 times a week, mostly mornings"
  detail: string;
  confidence: "solid" | "early";
};
type FirstRead = {           // meta "first-read"
  generatedAt: string;
  runsFound: number;
  weeksOfHistory: number;
  heartRateAvailable: boolean;
  findings: Finding[];
};

type SessionKind = "easy" | "long" | "tempo" | "intervals" | "strides" | "rest" | "cross";
type PlannedRun = {
  id: string;
  date: string;              // localDate
  kind: SessionKind;
  purpose: string;           // what the run is for, shown on Week view: "Builds the engine without the fatigue"
  target: { distanceM?: number; durationSec?: number; effort: "easy" | "steady" | "hard"; paceRange?: [number, number] };
  status: "planned" | "done" | "skipped" | "adjusted";
  runId?: string;            // matched RunSummary
  source: "engine" | "coach";
};
type Plan = {                // meta "plan"; old weeks kept in meta "plan-history"
  weekStart: string;         // Monday
  runs: PlannedRun[];
  rationale: string;
};

type CheckIn = {             // collection "checkins", key = id
  id: string;
  createdAt: string;
  runId?: string;            // tied to a run, or a free check-in on a day
  date: string;
  feel: "good" | "tired" | "off" | "sore" | "pain" | "lifeBusy";
  bodyPart?: "foot" | "ankle" | "shin" | "calf" | "knee" | "hamstring" | "quad" | "hip" | "back" | "other";
  sharp?: boolean;           // sharp or lasting pain: goes to a pro
  note?: string;             // optional, 280 characters
};

type Adjustment = {          // collection "adjustments", key = id
  id: string;
  createdAt: string;
  ruleId: string;            // what triggered it
  plannedRunId: string;
  action: "keep" | "swap" | "shorten" | "rest";
  before: PlannedRun;
  after: PlannedRun;
  status: "proposed" | "applied" | "declined" | "undone";
  explanation: string;       // "I swapped your tempo for an easy 5K because your calf is tight..."
};

type Signal = {              // collection "signals": every rule that fired, so it fires once
  id: string;                // ruleId + window, e.g. "spike:2026-11-23"
  ruleId: RuleId;
  firedAt: string;
  level: "note" | "watch" | "pro";  // "pro" = red outline
  message: string;
  actions?: { label: string; adjustment?: Adjustment["action"] }[];
  adjustmentId?: string;
};

type EmailPrefs = {          // meta "email"
  address: string;
  notes: boolean;            // only when something matters
  weekly: boolean;           // weekly catch-up
  quarterly: boolean;        // in-depth review
};
```

**Decided (Nov 29): the six coaches stay as tones.** The reframe is one quiet coach, and River, Jax, Sol, Nova, Knox and Riff are the voices it can speak in. Every voice follows the personality rules (attentive, calm, direct, warm, humble) and the guardrails; a voice changes wording, never what the coach does. Rules-engine replies are written once in plain copy, then put in the chosen voice. Each coach keeps its orb as its mark; the app's colors no longer change per coach. Coach conversations and relationships stay as they are.

## Data each screen needs

### Onboarding (progress bar "x of 6")

| Screen | Shows | Needs | Writes |
|---|---|---|---|
| 1. Welcome | Static copy | Whether they're signed in (skip to Week if so) | — |
| 2. Connect your watch | What we read, what we never do | HealthKit available on this device | HealthKit authorization |
| 3. Reading your history | Live counts: runs found, weeks of history, heart rate available | Counts update as the phone reads HealthKit | `POST /api/runs/sync` in batches |
| 3b. No runs yet | "Go for a run." | `runsFound === 0` after sync | Reminder flag |
| 4. First read | Three findings with Solid or Early read tags, disclaimer | `GET /api/first-read` | — |
| 5. One question | Goal choices | — | `PUT /api/runner` (goal; race date and distance if "A race"; "I have a coach") |
| 6. Save your read | Email or Continue with Apple | Auth state | Account, `PUT /api/email` (address, defaults on) |

### The loop

| Screen | Shows | Needs | Writes |
|---|---|---|---|
| Pick a goal | Same as One question, editable later; plan upload is later | `GET /api/runner` | `PUT /api/runner` |
| Review your plan | The week's runs, each with its purpose and target; why this shape | `POST /api/plan/build` then the plan | Accept: plan saved. "Change something" goes to Pick a goal |
| Week view (home) | Seven days: planned run, purpose, done or skipped, matched run numbers; any open signal | `GET /api/week?start=` | — |
| Today | Only when the day changes: today's run, day-of note if any, check-in prompt for yesterday's run | `GET /api/today` | — |
| Check-in | One tap feel, optional body part, optional note | The run or day it's for | `POST /api/checkins` → the reply, maybe an adjustment |
| Adjustment explained | What changed, why, "still on track" line, Undo | `GET /api/adjustments/:id` | `POST /api/adjustments/:id` (apply, decline, undo) |
| Email settings | Address, three toggles, delete my data | `GET /api/email` | `PUT /api/email`, `DELETE /api/account/data` |

### Email

| Email | When | Needs |
|---|---|---|
| First read deep dive | Right after Save your read | First read, weekly miles bars, days run, easy pace range, long-run HR start, last third, finish |
| Note | Only when a rule fires at level watch or pro, or there's a day-of note | The signal or note, one button: Open your week |
| Weekly catch-up | Sunday evening in the runner's time zone | Last week's planned vs done, what changed since last week, what it means for this week, verdict |
| Quarterly review | Later (after phase 4) | 13 weeks of runs and check-ins |

## API spec

All routes need a signed-in user, read and write only that user's rows, and validate bodies with zod. Times are ISO, dates are the runner's `localDate`.

| Method and path | Body | Returns |
|---|---|---|
| `POST /api/runs/sync` | `{ runs: RunSummary[] (≤200), daily: DailyHealth[], anchor?, timeZone }` | `{ added, runsFound, weeksOfHistory, heartRateAvailable, firstReadReady }`. Runs the rules engine after saving. |
| `GET /api/first-read` | — | `FirstRead`, built the first time it's asked for after a sync |
| `GET /api/runner` / `PUT /api/runner` | `Partial<Runner>` | `Runner` |
| `POST /api/plan/build` | `{ weekStart }` | `Plan` from the engine. Refuses to replace a coach plan. |
| `GET /api/week?start=YYYY-MM-DD` | — | `{ plan, runs: RunSummary[], signals: Signal[] (open), checkins: CheckIn[] }` |
| `GET /api/today` | — | `{ date, plannedRun?, note?, checkInFor?: PlannedRun }` |
| `POST /api/checkins` | `Omit<CheckIn, "id" \| "createdAt">` | `{ checkIn, reply: string, adjustment?: Adjustment, pro?: true }` |
| `GET /api/adjustments/:id` | — | `Adjustment` |
| `POST /api/adjustments/:id` | `{ action: "apply" \| "decline" \| "undo" }` | `{ adjustment, plan }`. Undo restores `before` exactly. |
| `GET /api/email` / `PUT /api/email` | `Partial<EmailPrefs>` | `EmailPrefs` |
| `DELETE /api/account/data` | — | Deletes every row and the account |
| `GET /api/cron/daily` | Vercel Cron, secret header | Day-of notes and pro-level notes for runners whose morning it is |
| `GET /api/cron/weekly` | Vercel Cron, secret header | Weekly catch-up for runners whose Sunday evening it is |

## Rules engine (v1 thresholds)

"Usual" = median weekly distance over the four weeks before this one. With fewer than three weeks of history, findings are Early read and the spike rule stays quiet.

| Rule | Fires when | Level | Default action offered |
|---|---|---|---|
| `backAfterBreak` | 7+ days with no run, then runs on 5 days in a row | watch | Ask about tenderness; offer the next run as easy |
| `spike` | This week's distance ≥ 1.4 × usual | watch | Habitual: shorten the long run by about 20%. Hybrid: make it easy. Has a coach: quiet if the coach planned it, otherwise "worth a word with your coach". |
| `shortSleep` | 3 of the last 4 nights under 6 h, within 10 days of the race | note | None ("Worth knowing.") |
| `hotLongRun` | Forecast high ≥ 85°F on a long-run day | note | Start early or run by effort (needs weather; open question 4) |
| `sameBodyPart` | The same body part in 2 check-ins within 30 days | pro | Pause hard sessions until they say it's been looked at |
| `sharpPain` | A check-in with `sharp: true` or feel `pain` | pro | Pause hard sessions; point to a coach, physio or doctor |
| `missed` | 2 planned runs skipped in a row | — | No change. "The plan's still here when you're ready." |

Check-in replies with no rule (`off`, `lifeBusy`, `good`) are short acknowledgments from fixed copy in the personality rules. Being heard is the whole response.

## Safe limits

An adjustment is allowed only if all of these hold. Anything else goes to "Beyond safe limits": pause and point to a pro.

1. It only lowers load: keep, swap a hard run for an easy one, shorten (by at most 50%) or rest. Nothing is ever lengthened or made harder.
2. It touches only runs in the next 7 days.
3. On a coach plan it is never applied; we only suggest talking to the coach.
4. One adjustment per run, and every one can be undone until the run is done.
5. After a pro-level signal, hard sessions stay paused until the runner says they've been checked.

These are a proposal. Jesse's MVP Guardrails doc hasn't been read yet and wins where it differs.

## Plan engine v1

Rule-based, not model-written, so every number can be explained.

- Runs per week = their recent median, at most one more.
- Weekly distance starts at their usual and grows no more than 10% a week, with every fourth week easier.
- One long run (25 to 30% of the week), at most one quality run (tempo or intervals) for race and consistency goals, and none for comeback.
- Hard days never back to back. Rest days fall where their history shows they don't run.
- Each run gets a one-line purpose from fixed copy.

## Look and feel (from Jesse's onboarding design)

- Background #F2EFEA, text #161514, secondary text #3B3834 and #5E5A55, dividers #DDD7CF, white cards.
- One accent, orange #E5532D, for progress and the check-in. Lavender #D9D1F2 for Early read and selected options, blue-gray #D3DCE4 for Solid. A red outline marks anything that goes to a pro.
- Space Grotesk 600 headlines with tight letter spacing; Inter for body.
- Square corners, flat cards, no shadows. Full-width black primary button with off-white text; outlined or text-link secondary.
- 4px progress bar with "x of 6" on every onboarding screen; small uppercase eyebrow labels.
- First read email: findings each with a Solid or Early read tag, miles-per-week bars with last week in orange, a day-of-week strip, the easy pace range on a scale, long-run heart rate with the last third shaded, then a verdict and one button, Open your week.

## Open questions for Will (before phase 2)

1. **Email provider.** None is set up. Resend's free tier (3,000 emails a month) fits. It needs an account and a sending domain, which you set up.
2. **Weather for the hot-run rule.** It needs a forecast API and the runner's rough location (another permission). Proposed: leave this rule for after v1.
3. **Units.** Default to miles, switchable in Email settings?
4. **Jesse's MVP Guardrails doc.** Paste it into the Notion page, or say it adds nothing, so the safe limits above can be final.
5. **Strength and HYROX days.** The hybrid persona's stations count toward the week. v1 reads them as Apple Health strength and HIIT workouts by minutes; confirm that's enough.

Answered Nov 29: keep the Capacitor shell; keep the six coaches as tones.
