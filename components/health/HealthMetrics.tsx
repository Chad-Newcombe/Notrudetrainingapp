"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { HealthConnections } from "@/components/progress/HealthConnections";
import { RealRunsCard } from "@/components/health/RealRunsCard";
import { appleHealthAvailable, readBody } from "@/lib/health/runs";
import { firstRead, formatPace, usableRuns, weekStart } from "@/lib/running/first-read";
import { METERS_PER_MILE, type RunSummary, type RunningRecord } from "@/lib/running/types";
import { getRunning } from "@/lib/store/running";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const pace = (run: RunSummary) => run.durationSec / (run.distanceM / METERS_PER_MILE);

function Section({ title, tag, children, note }: { title: string; tag?: "solid" | "early"; children: ReactNode; note?: string }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-[var(--app-text)]">{title}</h2>
        {tag ? <span className={`tag ${tag === "early" ? "tag-early" : ""}`}>{tag === "solid" ? "Solid" : "Early read"}</span> : null}
      </div>
      <div className="te-card p-4">{children}</div>
      {note ? <p className="text-[15px] leading-relaxed text-[var(--app-text-2)]">{note}</p> : null}
    </section>
  );
}

const Stat = ({ label, value, unit }: { label: string; value?: string | number; unit?: string }) => (
  <div className="flex flex-col gap-1 te-card p-4">
    <span className="eyebrow">{label}</span>
    <span className="num text-[1.75rem] font-bold leading-none text-[var(--app-text)]">{value ?? "–"}{value != null && unit ? <span className="ml-1 text-sm font-medium text-[var(--app-muted)]">{unit}</span> : null}</span>
  </div>
);

/** Your running, laid out like the first read: how much, when, how easy, how the heart holds up. */
export function HealthMetrics() {
  const [record, setRecord] = useState<RunningRecord | null | undefined>(undefined);
  const [body, setBody] = useState<{ restingHr?: number; sleepHours?: number }>({});
  useEffect(() => { void getRunning().then(setRecord); }, []);
  useEffect(() => { if (appleHealthAvailable()) void readBody().then(setBody).catch(() => undefined); }, []);
  if (record === undefined) return null;

  const allRuns = usableRuns(record?.runs ?? []);
  const read = firstRead(allRuns);
  // Everything on this page reads the same last 8 weeks the charts do.
  const since = weekStart(new Date(), 8).getTime();
  const runs = allRuns.filter((r) => Date.parse(r.startedAt) >= since);
  const lastRun = allRuns.reduce<string | undefined>((latest, r) => (!latest || r.startedAt > latest ? r.startedAt : latest), undefined);
  const weeks = read.weeklyMiles;
  const peak = Math.max(...weeks, 1);
  const lastWeek = weeks.at(-1) ?? 0;
  const biggest = weeks.indexOf(Math.max(...weeks));
  const longRuns = runs.filter((r) => r.hrThirds && r.durationSec >= 45 * 60).slice(0, 4);
  const thirds = longRuns.length ? [0, 1, 2].map((i) => Math.round(longRuns.reduce((s, r) => s + r.hrThirds![i]!, 0) / longRuns.length)) : null;
  const cadence = runs.filter((r) => r.cadenceSpm).map((r) => r.cadenceSpm!);
  const solid = read.weeksOfHistory >= 4 && read.runsFound >= 8 ? "solid" : "early";
  // The long-run day: where their runs are longest on average. It gets the orange.
  const avgOn = (d: number) => { const on = runs.filter((r) => (new Date(r.startedAt).getDay() + 6) % 7 === d); return on.length ? on.reduce((sum, r) => sum + r.distanceM, 0) / on.length : 0; };
  const longDay = [0, 1, 2, 3, 4, 5, 6].reduce((best, d) => avgOn(d) > avgOn(best) ? d : best, 0);
  const [lo, hi] = [480, 780]; // the pace scale, 8:00 to 13:00 per mile
  const at = (sec: number) => `${Math.min(100, Math.max(0, ((sec - lo) / (hi - lo)) * 100))}%`;

  return (
    <main className="flex flex-col gap-7 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
      <header className="flex flex-col gap-2">
        <p className="eyebrow">Last {Math.max(read.weeksOfHistory, 1)} {read.weeksOfHistory === 1 ? "week" : "weeks"}{record?.sample ? " · sample runs" : ""}</p>
        <h1 className="te-title">Your running</h1>
        <p className="text-[17px] text-[var(--app-text-2)]">From {runs.length} {record?.sample ? "sample " : ""}{runs.length === 1 ? "run" : "runs"}{record?.sample ? "" : " in Apple Health"}. What we notice, and how sure we are.</p>
      </header>

      {record ? <RealRunsCard record={record} onDone={() => void getRunning().then(setRecord)} /> : null}

      {!runs.length && lastRun ? (
        <p className="te-card p-4 text-base text-[var(--app-text)]">No runs in the last 8 weeks. Your last one was {new Date(lastRun).toLocaleDateString(undefined, { month: "short", day: "numeric" })}. The charts fill in as new runs sync from Apple Health.</p>
      ) : !runs.length ? (
        <p className="te-card p-4 text-base text-[var(--app-text)]">No runs yet. <Link href="/?start=1" className="font-semibold underline underline-offset-4">Connect Apple Health</Link> and they&apos;ll show up here.</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Stat label="Last week" value={lastWeek} unit="mi" />
            <Stat label="Easy pace" value={read.easyPace ? formatPace((read.easyPace[0] + read.easyPace[1]) / 2) : undefined} unit="/mi" />
            <Stat label="Resting HR" value={body.restingHr} unit="bpm" />
            <Stat label="Sleep" value={body.sleepHours} unit="h a night" />
            <Stat label="Cadence" value={cadence.length ? Math.round(cadence.reduce((a, b) => a + b, 0) / cadence.length) : undefined} unit="spm" />
            <Stat label="Runs a week" value={read.weeksOfHistory ? Math.round(read.runsFound / read.weeksOfHistory) : undefined} />
          </div>
          {!appleHealthAvailable() ? <p className="-mt-4 text-[13px] text-[var(--app-muted)]">Resting heart rate and sleep come from Apple Health on iPhone.</p> : null}

          <Section title="How much you run" tag={solid}
            note={biggest === weeks.length - 1 ? `Last week was your biggest at ${lastWeek} miles.` : `Your biggest week was ${weeks[biggest]} miles. Last week was ${lastWeek}.`}>
            <div role="img" aria-label={`Miles per week, oldest first: ${weeks.join(", ")}`} className="flex h-32 items-end gap-1.5">
              {weeks.map((miles, i) => (
                <div key={i} className="flex flex-1 flex-col items-center justify-end gap-1">
                  <span className="num text-[11px] text-[var(--app-muted)]">{miles || ""}</span>
                  <span className="te-bar w-full" style={{ height: `${Math.max(2, (miles / peak) * 96)}px`, background: i === weeks.length - 1 ? "var(--app-accent)" : miles ? "var(--app-text)" : "var(--app-line)" }} />
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[11px] text-[var(--app-muted)]"><span>{weeks.length} weeks ago</span><span>Miles per week</span><span>Last week</span></div>
          </Section>

          <Section title="When you run" tag={solid}>
            <div className="grid grid-cols-7 gap-1.5 text-center">
              {read.dayCounts.map((count, d) => {
                const share = read.weeksOfHistory ? count / read.weeksOfHistory : 0;
                const fill = d === longDay && share >= 0.5 ? "var(--app-accent)" : share >= 0.5 ? "var(--app-text)" : share > 0 ? "var(--app-solid)" : "var(--app-raised-strong)";
                return (
                  <div key={d} className="flex flex-col items-center gap-1">
                    <span className="aspect-square w-full" style={{ background: fill }} />
                    <span className="text-[12px] font-semibold text-[var(--app-text)]">{DAYS[d]}</span>
                    <span className="text-[11px] tabular-nums text-[var(--app-muted)]">{Math.min(count, read.weeksOfHistory)} of {read.weeksOfHistory}</span>
                  </div>
                );
              })}
            </div>
          </Section>

          {read.easyPace ? (
            <Section title="Your easy pace" tag={read.findings.find((f) => f.id === "easyPace")?.confidence}
              note={read.easyPace[1] - read.easyPace[0] <= 45 ? "Most of your easy runs land in a tight window. That consistency is a good sign." : "Your easy pace varies a fair bit. Slower is fine on easy days."}>
              <div className="relative h-6 bg-[var(--app-raised-strong)]">
                <span className="absolute inset-y-0 bg-[var(--app-selected)]" style={{ left: at(read.easyPace[0]), right: `calc(100% - ${at(read.easyPace[1])})` }} />
                <span className="absolute inset-y-[-3px] w-0.5 bg-[var(--app-accent)]" style={{ left: at((read.easyPace[0] + read.easyPace[1]) / 2) }} />
              </div>
              <div className="mt-2 flex justify-between text-[11px] text-[var(--app-muted)]"><span>8:00</span><span className="font-semibold text-[var(--app-text)]">{formatPace(read.easyPace[0])} to {formatPace(read.easyPace[1])} per mile</span><span>13:00</span></div>
            </Section>
          ) : null}

          {thirds ? (
            <Section title="Long runs: heart rate" tag={longRuns.length >= 4 ? "solid" : "early"}
              note={`Across your last ${longRuns.length} long ${longRuns.length === 1 ? "run" : "runs"}, ${thirds[2]! - thirds[0]! >= 5 ? "your heart rate holds steady, then climbs in the last third. Heat, pacing or fatigue can all do this." : "your heart rate holds steady to the finish."}`}>
              <svg viewBox="0 0 300 110" className="w-full" role="img" aria-label={`Heart rate by third: ${thirds.join(", ")} bpm`}>
                <rect x="200" y="0" width="100" height="90" fill="var(--app-accent)" opacity=".1" />
                {(() => {
                  const min = Math.min(...thirds) - 6, max = Math.max(...thirds) + 6;
                  const y = (v: number) => 85 - ((v - min) / (max - min)) * 75;
                  const pts = thirds.map((v, i) => [50 + i * 100, y(v)] as const);
                  return (<>
                    <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="var(--app-text)" strokeWidth="2" />
                    <circle cx={pts[2]![0]} cy={pts[2]![1]} r="4" fill="var(--app-accent)" />
                    {pts.map(([x, py], i) => <text key={i} x={x} y={py - 8} textAnchor="middle" fontSize="11" fill="var(--app-text)">{thirds[i]}</text>)}
                  </>);
                })()}
                {["First third", "Middle", "Last third"].map((label, i) => <text key={label} x={50 + i * 100} y="104" textAnchor="middle" fontSize="10" fill="var(--app-muted)">{label}</text>)}
              </svg>
            </Section>
          ) : null}

          <Section title="Recent runs">
            <ol className="-my-1 flex flex-col divide-y divide-[var(--app-line)]">
              {runs.slice(0, 8).map((run) => (
                <li key={run.id} className="flex items-baseline justify-between gap-3 py-2.5 text-[15px]">
                  <span className="text-[var(--app-text)]">{new Date(run.startedAt).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</span>
                  <span className="tabular-nums text-[var(--app-text-2)]">{(run.distanceM / METERS_PER_MILE).toFixed(1)} mi · {formatPace(pace(run))}/mi{run.hrThirds ? ` · ${Math.round((run.hrThirds[0] + run.hrThirds[1] + run.hrThirds[2]) / 3)} bpm` : ""}</span>
                </li>
              ))}
            </ol>
          </Section>
        </>
      )}

      <div><HealthConnections /></div>
      <p className="text-center text-[13px] text-[var(--app-muted)]">A running profile, not a medical assessment.</p>
    </main>
  );
}
