import { METERS_PER_MILE, type Finding, type FirstRead, type RunSummary } from "./types";

const DAY = 86_400_000;
const paceOf = (run: RunSummary) => run.durationSec / (run.distanceM / METERS_PER_MILE); // seconds per mile
const mondayIndex = (date: Date) => (date.getDay() + 6) % 7;
const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]!;
const median = (values: number[]) => values.length ? quantile([...values].sort((a, b) => a - b), 0.5) : 0;

/** "10:30" for 630 seconds. */
export const formatPace = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;

/** Runs with a real distance, so treadmill runs without one and walks logged as runs don't skew pace. */
export const usableRuns = (runs: RunSummary[]) => runs.filter((run) => run.distanceM >= 800 && run.durationSec >= 300 && paceOf(run) > 240 && paceOf(run) < 1200);

/** Start of the week (Monday, local midnight) `weeksAgo` full weeks before the current one. */
export function weekStart(now: Date, weeksAgo: number) {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - mondayIndex(start) - 7 * weeksAgo);
  return start;
}

/** Miles in each of the last `weeks` full weeks, oldest first. */
export function weeklyMiles(runs: RunSummary[], now: Date, weeks = 8): number[] {
  return Array.from({ length: weeks }, (_, i) => {
    const from = weekStart(now, weeks - i).getTime();
    const to = from + 7 * DAY;
    const meters = runs.filter((run) => { const t = Date.parse(run.startedAt); return t >= from && t < to; }).reduce((sum, run) => sum + run.distanceM, 0);
    return Math.round((meters / METERS_PER_MILE) * 10) / 10;
  });
}

/** What the first look at someone's runs says, and how sure we are about each part. */
export function firstRead(allRuns: RunSummary[], now = new Date()): FirstRead {
  const usable = usableRuns(allRuns);
  const since = (weeks: number) => usable.filter((run) => Date.parse(run.startedAt) >= weekStart(now, weeks).getTime());
  // The last 8 weeks, or the last 26 when the recent weeks hold too few runs to read (a quiet patch, a break).
  const window = since(8).length >= 8 ? 8 : 26;
  const runs = since(window);
  const oldest = runs.reduce((min, run) => Math.min(min, Date.parse(run.startedAt)), now.getTime());
  const weeksOfHistory = runs.length ? Math.min(window, Math.max(1, Math.ceil((now.getTime() - oldest) / (7 * DAY)))) : 0;
  const dayCounts = Array.from({ length: 7 }, (_, d) => runs.filter((run) => mondayIndex(new Date(run.startedAt)) === d).length);
  const heartRuns = runs.filter((run) => run.hrThirds);
  const findings: Finding[] = [];
  if (!runs.length) return { runsFound: 0, weeksOfHistory: 0, heartRateAvailable: false, findings, weeklyMiles: weeklyMiles([], now), dayCounts };

  const solidHistory = weeksOfHistory >= 4 && runs.length >= 8;
  const perWeek = Math.max(1, Math.round(runs.length / weeksOfHistory));
  const hours = runs.map((run) => new Date(run.startedAt).getHours());
  const slots = { mornings: hours.filter((h) => h < 11).length, "around midday": hours.filter((h) => h >= 11 && h < 15).length, evenings: hours.filter((h) => h >= 15).length };
  const [slot, count] = Object.entries(slots).sort((a, b) => b[1] - a[1])[0]!;
  findings.push({
    id: "frequency",
    text: `You run about ${perWeek} ${perWeek === 1 ? "time" : "times"} a week${count / runs.length >= 0.6 ? `, mostly ${slot}` : ""}.`,
    confidence: solidHistory ? "solid" : "early",
  });

  // Easy runs are the slower 60%; their middle half is the easy pace range.
  const paces = runs.map(paceOf).sort((a, b) => b - a);
  const easy = paces.slice(0, Math.max(1, Math.ceil(paces.length * 0.6))).sort((a, b) => a - b);
  const easyPace: [number, number] = [quantile(easy, 0.25), quantile(easy, 0.75)];
  findings.push({
    id: "easyPace",
    text: `Your easy pace sits around ${formatPace(median(easy))} per mile.`,
    detail: easyPace[1] - easyPace[0] >= 15 ? `Most easy runs land between ${formatPace(easyPace[0])} and ${formatPace(easyPace[1])}.` : undefined,
    confidence: easy.length >= 6 ? "solid" : "early",
  });

  // Long runs: at least 45 minutes and in their longest quarter.
  const longCut = Math.max(45 * 60, quantile(runs.map((run) => run.durationSec).sort((a, b) => a - b), 0.75));
  const longHeart = heartRuns.filter((run) => run.durationSec >= longCut);
  if (longHeart.length) {
    const drift = longHeart.filter((run) => run.hrThirds![2] - run.hrThirds![0] >= 5).length / longHeart.length;
    findings.push(drift >= 0.5
      ? { id: "longRunHeart", text: "On longer runs, your heart rate climbs in the last third.", detail: longHeart.length < 4 ? "We'll know more after a few more runs." : "Heat, pacing or fatigue can all do this.", confidence: longHeart.length >= 4 ? "solid" : "early" }
      : { id: "longRunHeart", text: "On longer runs, your heart rate holds steady to the finish.", detail: longHeart.length < 4 ? "We'll know more after a few more runs." : undefined, confidence: longHeart.length >= 4 ? "solid" : "early" });
  }

  return { runsFound: runs.length, weeksOfHistory, heartRateAvailable: heartRuns.length > 0, findings, weeklyMiles: weeklyMiles(runs, now), dayCounts, easyPace, easyMedian: median(easy) };
}
