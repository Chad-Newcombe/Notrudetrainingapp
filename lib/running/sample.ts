import { METERS_PER_MILE, type RunSummary } from "./types";

const DAY = 86_400_000;

/**
 * Eight weeks of believable runs (Tue and Thu easy, a Sunday long run), for the browser and for
 * trying the app without Apple Health. Always saved with `sample: true` and labeled on screen.
 */
export function sampleRuns(now = new Date()): RunSummary[] {
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const longMiles = [6, 7, 6, 7, 8, 5, 8, 9];
  const runs: RunSummary[] = [];
  longMiles.forEach((long, i) => {
    const week = monday.getTime() - (8 - i) * 7 * DAY;
    const day = (offset: number, hour: number) => new Date(week + offset * DAY + hour * 3_600_000);
    const add = (date: Date, miles: number, pace: number, hr?: [number, number, number]) => runs.push({
      id: `sample-${date.toISOString()}`, startedAt: date.toISOString(), kind: "outdoor",
      durationSec: Math.round(miles * pace), distanceM: Math.round(miles * METERS_PER_MILE), hrThirds: hr, cadenceSpm: 164, source: "Sample",
    });
    add(day(1, 6.5), 3 + (i % 2), 630 + (i % 3) * 10, [142, 145, 147]);
    if (i !== 5) add(day(3, 6.5), 3 + (i % 3 === 0 ? 1 : 0), 625 + (i % 2) * 15, [143, 146, 148]);
    add(day(6, 7), long, 650, [144, 148, 158]);
  });
  return runs.reverse();
}
