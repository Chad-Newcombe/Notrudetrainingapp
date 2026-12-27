# Not Rude Training

Follow the app-workflow skill for every session and every screen.

## What this is
A running coach for people with a watch: it reads their runs from Apple Health, builds a week around what they already do, and speaks up only when it matters.

- Stack: Next.js 15, React 19, Tailwind 4, better-auth on Neon Postgres, Claude for the coach, Vercel, Capacitor 8 iOS shell that loads the live site
- Run: `npm run dev` (Node 24)
- Test: `npm test`, `npx tsc --noEmit`, `npm run lint`
- Live at: https://notrude.vercel.app, TestFlight (tag `testflight-10`)
- Deploy: `vercel deploy --prod --yes` from `main`, only when asked. Native changes need a new `testflight-N` tag.

## Core flow
Open app > connect Apple Health > first read > pick a goal > save or skip > your week > run it > check in

## Where it's at
**Works** (checked Dec 27, 2026 as a new guest in a browser, with sample runs):
- Onboarding from start to first week, then logging a run and a check-in
- Your week as the 3D instrument: every day, week view, log and undo, check-in, week over, failed save, no-3D fallback, light and dark; smooth on Chad's iPhone
- Plan, progress, settings, inbox and privacy pages open
- Coach chat with built-in demo replies, including moving a run; past days are refused and a plan rewrite keeps earlier days and logged runs
- Live app moved to Neon (project "Not Rude Training", empty start): tables built, sign-up and a saved run confirmed by Chad
- Live coach refuses signed-out requests; 409 tests, types and lint pass

**Not checked this time:** Apple Health and sign-in on a real iPhone, a live Claude reply, undoing a change

**Broken or unfinished:**
- If last week's plan is still open, the coach can still edit it as if it were this week
- No error alerts (no Sentry), so failures are found by hand
- Email is off: Vercel has no `RESEND_API_KEY`, `EMAIL_FROM` or `CRON_SECRET`

## Next
**Redesign the next screen to match Your week.** Design first, Chad approves, then build. Your week is live and smooth on an iPhone (Dec 27, 2026).
Done when: the next screen's design is approved.

## Parked
Do not start these.
- Flutter (decide after the redesign is approved)
- Sync runs while the app is closed
- Move email bookkeeping out of the running record; the phone and email job can overwrite each other
- Remove old screens: `BentoHome`, `components/quiz`, `lib/coach/notes.ts`

## Design
- Direction: instrument faceplate. Tokens and `te-` styles in `app/globals.css`, parts in `components/te/`. Your week is drawn in `components/week/instrument.ts` (three.js, pinned to 0.160.0 to match the design); what it says comes from `lib/running/week-view.ts`
- Grown-up, never toy-like. One orange key per screen. Light mode gets a light display.
- Benchmark apps: (to confirm) Runna, Strava, Oura

## Gotchas
- This folder (`notrude-reframe`, on `main`) is the app. `Notrudetrainingapp` is an old branch from November; don't build there.
- `/api/coach` and its siblings spend real Anthropic credit when a key is set. Locally there is no key, so replies are demos.
- Coaches speak through the model. Don't add fixed coach lines.
- The streak counts planned runs in a row. Rest days never break it. Past plans are kept.
- Never put a tester's health data in the repo or on the live site.
- To test as a new user without losing local data, open `127.0.0.1` instead of `localhost`.
- `README.md` still describes some old screens. Trust this file first.
