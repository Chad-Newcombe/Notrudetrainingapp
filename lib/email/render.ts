import { DAY_LABELS } from "@/lib/dates";
import { firstRead, formatPace, usableRuns, weeklyMiles } from "@/lib/running/first-read";
import { runForSession, signals, type Signal } from "@/lib/running/loop";
import { METERS_PER_MILE, type RunningRecord } from "@/lib/running/types";
import type { TrainingPlan, WorkoutLog } from "@/lib/types";

export type Email = { subject: string; html: string; text: string };

// Email clients don't load web fonts or CSS variables, so the faceplate palette and type are literal here.
const C = { bg: "#D9D7D2", card: "#E8E6E1", skirt: "#BDBAB4", ink: "#1E1E1F", ink2: "#3A3936", muted: "#55524D", line: "#BDBAB4", accent: "#FF5A1F", early: "#D9D1F2", solid: "#C9D6E6", pro: "#C8372D", display: "#1D1D1F", lcd: "#FF8A3D" };
const FONT = "-apple-system, 'Helvetica Neue', Helvetica, Arial, sans-serif";
// Jost in the app; mail falls back to the nearest geometric face on the reader's device.
const LABEL = "'Jost', 'Futura', 'Avenir Next', -apple-system, Helvetica, Arial, sans-serif";
const MONO = "'SF Mono', Menlo, Consolas, 'Courier New', monospace";
const eyebrow = (s: string, color = C.muted) => `<span style="font:500 11px ${LABEL};letter-spacing:1.5px;text-transform:uppercase;color:${color}">${esc(s)}</span>`;
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

const tag = (solid: boolean) => `<span style="display:inline-block;padding:3px 7px;border-radius:4px;font:600 11px ${FONT};color:${C.ink};background:${solid ? C.solid : C.early}">${solid ? "Solid" : "Early read"}</span>`;
const section = (title: string, solid: boolean | null, body: string, note?: string) => `
<tr><td style="padding:24px 0 8px"><table width="100%" cellpadding="0" cellspacing="0"><tr>
<td>${eyebrow(title, C.ink2)}</td><td align="right">${solid === null ? "" : tag(solid)}</td></tr></table></td></tr>
<tr><td style="background:${C.card};border-radius:14px;border-bottom:3px solid ${C.skirt};padding:16px">${body}</td></tr>
${note ? `<tr><td style="padding:10px 0 0;font:15px/1.5 ${FONT};color:${C.ink2}">${esc(note)}</td></tr>` : ""}`;

function frame({ preheader, headline, intro, body, verdict, base }: { preheader: string; headline: string; intro: string; body: string; verdict: string; base: string }) {
  return `<!doctype html><html><body style="margin:0;background:${C.bg}">
<span style="display:none;max-height:0;overflow:hidden">${esc(preheader)}</span>
<table width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg}"><tr><td align="center" style="padding:24px 16px">
<table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px">
<tr><td style="padding:0 0 18px"><table width="100%" cellpadding="0" cellspacing="0"><tr><td>${eyebrow("Not Rude")}</td><td align="right"><span style="display:inline-block;width:8px;height:8px;border-radius:4px;background:${C.accent}"></span></td></tr></table></td></tr>
<tr><td style="font:300 32px/1.12 ${LABEL};letter-spacing:-0.3px;color:${C.ink}">${esc(headline)}</td></tr>
<tr><td style="padding:12px 0 0;font:16px/1.5 ${FONT};color:${C.ink2}">${esc(intro)}</td></tr>
${body}
<tr><td style="padding:28px 0 0"><div style="border-top:1px solid ${C.line};border-bottom:1px solid #EFEDE8;height:0;margin-bottom:24px"></div></td></tr>
<tr><td style="font:16px/1.5 ${FONT};color:${C.ink}">${esc(verdict)}</td></tr>
<tr><td style="padding:18px 0 0"><a href="${base}/today" style="display:inline-block;background:${C.ink};color:#F2F1ED;border-radius:6px;border-bottom:3px solid #000;font:500 13px ${LABEL};letter-spacing:1.5px;text-transform:uppercase;padding:14px 22px;text-decoration:none">Open your week</a></td></tr>
<tr><td style="padding:32px 0 0;font:13px/1.6 ${FONT};color:${C.muted}">A running profile, not a medical assessment.<br>
<a href="${base}/more#email" style="color:${C.muted}">Email settings</a> · <a href="${base}/account" style="color:${C.muted}">Delete my data</a></td></tr>
</table></td></tr></table></body></html>`;
}

function milesBars(weeks: number[]) {
  const peak = Math.max(...weeks, 1);
  const cells = weeks.map((m, i) => `<td valign="bottom" align="center" style="padding:0 2px;font:11px ${FONT};color:${C.muted}">${m || ""}<div style="height:${Math.max(2, Math.round((m / peak) * 90))}px;border-radius:3px 3px 0 0;background:${i === weeks.length - 1 ? C.accent : m ? C.ink : C.line};margin-top:3px"></div></td>`).join("");
  return `<table width="100%" cellpadding="0" cellspacing="0" style="height:110px"><tr>${cells}</tr></table>
<table width="100%" cellpadding="0" cellspacing="0" style="margin-top:6px;font:11px ${FONT};color:${C.muted}"><tr><td>${weeks.length} weeks ago</td><td align="center">Miles per week</td><td align="right">Last week</td></tr></table>`;
}

function dayStrip(counts: number[], weeks: number, longDay: number) {
  const cells = counts.map((n, d) => {
    const share = weeks ? n / weeks : 0;
    const fill = d === longDay && share >= 0.5 ? C.accent : share >= 0.5 ? C.ink : share > 0 ? C.solid : C.bg;
    return `<td align="center" style="padding:0 2px;font:600 11px ${FONT};color:${C.ink}"><div style="height:30px;border-radius:4px;background:${fill}"></div><div style="padding-top:5px">${DAY_LABELS[d]!.slice(0, 3)}</div><div style="font-weight:400;color:${C.muted}">${Math.min(n, weeks)} of ${weeks}</div></td>`;
  }).join("");
  return `<table width="100%" cellpadding="0" cellspacing="0"><tr>${cells}</tr></table>`;
}

/** The first read deep dive: what eight weeks of running says, each part with how sure we are. */
export function firstReadEmail(record: RunningRecord, base: string, now = new Date()): Email {
  const read = firstRead(record.runs, now);
  const runs = usableRuns(record.runs);
  const weeks = read.weeklyMiles;
  const big = weeks.indexOf(Math.max(...weeks));
  const solid = read.weeksOfHistory >= 4 && read.runsFound >= 8;
  const busiest = read.dayCounts.map((n, d) => [n, d] as const).filter(([n]) => n >= read.weeksOfHistory / 2).map(([, d]) => DAY_LABELS[d]!);
  const longRuns = runs.filter((r) => r.hrThirds && r.durationSec >= 45 * 60).slice(0, 4);
  const thirds = longRuns.length ? [0, 1, 2].map((i) => Math.round(longRuns.reduce((s, r) => s + r.hrThirds![i]!, 0) / longRuns.length)) : null;
  const easy = read.easyPace;
  // The long-run day, where runs are longest on average, gets the orange, as in the app.
  const avgOn = (d: number) => { const on = runs.filter((r) => (new Date(r.startedAt).getDay() + 6) % 7 === d); return on.length ? on.reduce((s, r) => s + r.distanceM, 0) / on.length : 0; };
  const longDay = [0, 1, 2, 3, 4, 5, 6].reduce((best, d) => (avgOn(d) > avgOn(best) ? d : best), 0);

  const body = [
    section("How much you run", solid, milesBars(weeks), big === weeks.length - 1 ? `Last week was your biggest at ${weeks.at(-1)} miles.` : `Your biggest week was ${weeks[big]} miles. Last week was ${weeks.at(-1)}.`),
    section("When you run", solid, dayStrip(read.dayCounts, read.weeksOfHistory, longDay), busiest.length ? `${busiest.join(", ")}. That rhythm is the backbone of your week.` : undefined),
    easy ? section("Your easy pace", read.findings.find((f) => f.id === "easyPace")?.confidence === "solid",
      `<div style="background:${C.display};border-radius:8px;padding:14px 16px;font:700 24px ${MONO};color:${C.lcd}">${formatPace(easy[0])} to ${formatPace(easy[1])} <span style="font:500 11px ${LABEL};letter-spacing:1.5px;text-transform:uppercase;color:#A5A39E">per mile</span></div>`,
      easy[1] - easy[0] <= 45 ? "Most of your easy runs land in a tight window. That consistency is a good sign." : "Your easy pace varies. Slower is fine on easy days.") : "",
    thirds ? section("Long runs: heart rate", longRuns.length >= 4,
      `<table width="100%" cellpadding="0" cellspacing="0" style="font:${FONT}"><tr>${["First third", "Middle", "Last third"].map((l, i) => `<td align="center" style="padding:8px 6px;border-radius:8px;background:${i === 2 ? "#F6D9CC" : "transparent"}"><div style="font:700 24px ${MONO};color:${i === 2 ? C.accent : C.ink}">${thirds[i]}</div><div style="font:12px ${FONT};color:${C.muted}">${l} · bpm</div></td>`).join("")}</tr></table>`,
      thirds[2]! - thirds[0]! >= 5 ? `Across your last ${longRuns.length} long runs, your heart rate holds steady, then climbs in the last third. Heat, pacing or fatigue can all do this. We'll know more after a few more long runs.` : "Your heart rate holds steady to the finish on long runs.") : "",
  ].join("");

  const headline = `Here's what ${read.weeksOfHistory} ${read.weeksOfHistory === 1 ? "week" : "weeks"} of your running says.`;
  const intro = `We read ${read.runsFound} runs from Apple Health. No advice yet, just what we noticed and how sure we are.`;
  const verdict = "Nothing to change right now. We'll keep watching and only write when something matters.";
  return {
    subject: "Your first read",
    html: frame({ preheader: intro, headline, intro, body, verdict, base }),
    text: [headline, intro, ...read.findings.map((f) => `- ${f.text} (${f.confidence === "solid" ? "Solid" : "Early read"})`), verdict, `Open your week: ${base}/today`, "A running profile, not a medical assessment."].join("\n\n"),
  };
}

/** Sunday's catch-up: how the week went against the plan, what changed, and what it means for next week. */
export function weeklyEmail(record: RunningRecord, plan: TrainingPlan, logs: WorkoutLog[], base: string, now = new Date()): Email {
  const runs = usableRuns(record.runs);
  const miles = (s: TrainingPlan["sessions"][number]) => Number(s.title.match(/([\d.]+) mi/)?.[1] ?? 0);
  const done = plan.sessions.filter((s) => logs.some((l) => l.sessionId === s.id && l.status !== "skipped"));
  const ranMiles = Math.round(plan.sessions.reduce((sum, s) => { const r = runForSession(plan, s, runs); return sum + (r ? r.distanceM / METERS_PER_MILE : 0); }, 0) * 10) / 10;
  const plannedMiles = plan.sessions.reduce((sum, s) => sum + miles(s), 0);
  const usual = [...weeklyMiles(runs, now, 5).slice(0, 4)].filter(Boolean).sort((a, b) => a - b);
  const median = usual.length ? usual[Math.floor(usual.length / 2)]! : 0;
  const open = signals(record, plan, logs, now).filter((s) => s.level !== "note");

  const rows = DAY_LABELS.map((label, d) => {
    const s = plan.sessions.find((x) => x.dayIndex === d);
    if (!s) return "";
    const r = runForSession(plan, s, runs);
    const ok = done.includes(s);
    return `<tr><td style="padding:9px 0;border-bottom:1px solid ${C.line};font:500 11px ${LABEL};letter-spacing:1.5px;color:${C.muted};width:48px">${label.slice(0, 3).toUpperCase()}</td>
<td style="padding:9px 0;border-bottom:1px solid ${C.line};font:15px ${FONT};color:${C.ink}">${esc(s.title.split(" · ")[0]!)}</td>
<td align="right" style="padding:9px 0;border-bottom:1px solid ${C.line};font:700 14px ${MONO};color:${ok ? C.accent : C.muted}">${r ? `${(r.distanceM / METERS_PER_MILE).toFixed(1)} mi` : ok ? "Done" : "Not run"}</td></tr>`;
  }).join("");

  const change = median && ranMiles ? Math.round((ranMiles / median - 1) * 100) : null;
  const changeText = change === null ? "" : change >= 10 ? `That's ${change}% above your usual week.` : change <= -10 ? `That's ${Math.abs(change)}% below your usual week, which is fine.` : "That's about your usual.";
  const body = [
    section("Your week", null, `<table width="100%" cellpadding="0" cellspacing="0">${rows}</table>`, `${done.length} of ${plan.sessions.length} runs, ${ranMiles} of ${Math.round(plannedMiles * 10) / 10} miles. ${changeText}`),
    open.length ? section("Worth knowing", null, open.map((s) => `<p style="margin:0 0 10px;font:15px/1.5 ${FONT};color:${s.level === "pro" ? C.pro : C.ink}">${esc(s.text)}</p>`).join("")) : "",
  ].join("");

  const verdict = open.some((s) => s.level === "pro") ? "One thing is worth a pro's eye before next week. Everything else can stay as it is."
    : change !== null && change >= 40 ? "A big week. Next week starts easier so your body catches up."
    : done.length < plan.sessions.length / 2 ? "A lighter week. Weeks like that count too. Next week picks up where you are."
    : "Nothing to change. Next week builds from this one.";
  const headline = done.length ? `${done.length} ${done.length === 1 ? "run" : "runs"} and ${ranMiles} miles this week.` : "A quiet week.";
  const intro = "Your weekly catch-up: how the week went against the plan, and what it means for the next one.";
  return {
    subject: "Your week",
    html: frame({ preheader: verdict, headline, intro, body, verdict, base }),
    text: [headline, `${done.length} of ${plan.sessions.length} runs, ${ranMiles} of ${plannedMiles} miles. ${changeText}`, ...open.map((s) => s.text), verdict, `Open your week: ${base}/today`].join("\n\n"),
  };
}

/** A note, sent only when something matters: a mileage spike, a comeback streak, or something for a pro. */
export function noteEmail(signal: Signal, base: string): Email {
  const headline = signal.level === "pro" ? "Worth having this looked at." : "Something we noticed.";
  return {
    subject: signal.level === "pro" ? "Worth a pro's eye" : "A note on your running",
    html: frame({ preheader: signal.text, headline, intro: signal.text, body: "", verdict: signal.actions.some((a) => a.adjust) ? "You can make the change, or keep your plan, from your week." : "No reply needed.", base }),
    text: [headline, signal.text, `Open your week: ${base}/today`].join("\n\n"),
  };
}
