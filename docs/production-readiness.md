# Production readiness

What stands between Not Rude and real users, checked against the code on Dec 1, 2026. P0 blocks real users or App Store review, P1 should land before a wider launch, P2 can follow.

## P0: before real users

| # | Gap | Why it matters | Fix |
|---|---|---|---|
| 1 | **AI routes are open to anyone.** `/api/coach`, `/api/plan`, `/api/intake`, `/api/coach/insight`, `/api/reflect` and `/api/compose-message` take requests with no sign-in and no rate limit. | Anyone who finds the URL can spend the Anthropic balance. It ran dry on Nov 30. | Require a signed-in session (or a signed app token for guests), add a per-user daily cap, and log spend per user. |
| 2 | **No account deletion.** "Delete my data" links to the account page, which has no delete. | App Store guideline 5.1.1(v) requires in-app account deletion. Review will reject without it. | A Delete account button that removes the user, their records and their Strava tokens, with a confirm step. |
| 3 | **Production deploys from a branch.** notrude.vercel.app runs `reframe/phase-1-data-spec`; `main` is ~30 commits behind. | A redeploy from main would roll everything back. | Merge PR #6, deploy production only from `main`, previews for branches. |
| 4 | **No CI on pull requests.** Tests and lint only run inside the TestFlight build. | Broken changes reach production unnoticed. | A GitHub Actions check on every PR: lint, typecheck, tests, build. |
| 5 | **No error reporting.** Errors live in Vercel logs for about 30 minutes on the Hobby plan. | The out-of-credits failure was found by hand, a day late. | Sentry (free tier) for web and the iOS web view, plus an alert when the coach API fails. |
| 6 | **Anthropic billing has no floor.** | A zero balance turns every coach off. | Turn on auto-reload and a spend alert in the Anthropic Console. |
| 7 | **HealthKit wording and privacy policy.** The usage string still says workouts, steps, sleep, resting heart rate and weight; there's no privacy policy URL. | Health apps need a privacy policy and accurate App Privacy labels to pass review. | Update the usage string to the running read list, publish a privacy policy page, fill in App Privacy in App Store Connect. |

## P1: before a wider launch

| # | Gap | Fix |
|---|---|---|
| 8 | **Email isn't switched on.** | Resend account, a verified sending domain, `RESEND_API_KEY`, `EMAIL_FROM` and `CRON_SECRET` in Vercel. Add a postal address to the footer (CAN-SPAM). |
| 9 | **One record holds everything about a runner's running.** The phone and the email job both write it, last write wins. | Move email bookkeeping (`firstReadSentAt`, `emailed`) into its own record so the phone can't overwrite it. |
| 10 | **Guests can't get email and lose data on a new phone.** | Make Save your read create the account (email magic link or Continue with Apple), and import guest data on sign-in automatically. |
| 11 | **Sync only while the app is open.** | A native HealthKit observer query with background delivery, so new runs arrive and notes can go out without opening the app. Needs a TestFlight build. |
| 12 | **Coach voices aren't applied to rule replies.** Check-in and signal copy is the same for every coach. | Rewrite each fixed line in the six voices (written once, reviewed, no model call). |
| 13 | **Dead code from the old app.** Bento home, quiz, intake, strength plan route, coach notes and insight routes. | Remove it so it can't be reached or billed. |

## P2: after launch

| # | Gap | Fix |
|---|---|---|
| 14 | No end-to-end test of onboarding and the week. | A Playwright smoke test on preview deploys. |
| 15 | No product metric. The plan's one metric is: of people who connect Apple Health, how many still open their week two weeks later. | Count connects and week opens per user, privately. |
| 16 | Hot-run rule needs weather. | A forecast API and coarse location, opt-in. |
| 17 | Coach plan upload (relay persona). | PDF upload and parsing into planned runs, never overruled. |
| 18 | Quarterly in-depth review email. | After 13 weeks of runs. |

## Fixed Dec 1

- Runs were counted twice: the plugin maps treadmill runs to `running`, and the app asked for both types.
- Nothing synced when no running record was saved yet (accounts from before the reframe).
- Sync only ran on opening the week; it now also runs when the app comes back to the front.
- A week planned in the old app now offers one tap to build a running week from real runs.
