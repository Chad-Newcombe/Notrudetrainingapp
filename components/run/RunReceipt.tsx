"use client";

import { useState } from "react";
import { Key } from "@/components/te/Key";
import { formatPace } from "@/lib/running/first-read";
import { METERS_PER_MILE, type RunSummary } from "@/lib/running/types";

type Props = { run: RunSummary; kind: string; number: number; weekMiles: number; weekPlanned: number; note: string; coachName: string };

const clock = (sec: number) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = Math.round(sec % 60); return `${h ? `${h}:${String(m).padStart(2, "0")}` : m}:${String(s).padStart(2, "0")}`; };

/** A finished run as a printed receipt: the numbers, the week so far, and one line on what it did. */
export function RunReceipt({ run, kind, number, weekMiles, weekPlanned, note, coachName }: Props) {
  const [shared, setShared] = useState("");
  const miles = run.distanceM / METERS_PER_MILE;
  const started = new Date(run.startedAt);
  const rows: [string, string][] = [
    ["Distance", `${miles.toFixed(2)} mi`],
    ["Time", clock(run.durationSec)],
    ["Pace", `${formatPace(run.durationSec / miles)} /mi`],
    ...(run.hrThirds ? [["Heart, by thirds", run.hrThirds.join(" · ")] as [string, string]] : []),
    ...(run.cadenceSpm ? [["Cadence", `${Math.round(run.cadenceSpm)} spm`] as [string, string]] : []),
  ];
  const text = [`Not Rude · Run no. ${number}`, `${kind}, ${started.toLocaleDateString()}`, ...rows.map(([k, v]) => `${k}: ${v}`), `Week: ${weekMiles} of ${weekPlanned} mi`, note].join("\n");

  async function share() {
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); setShared("Copied"); }
    } catch { /* closing the share sheet isn't an error */ }
  }

  return (
    <section aria-label="Run receipt" className="flex flex-col gap-4">
      <div className="num receipt flex flex-col gap-3 bg-[#f4f2ed] px-5 pb-6 pt-5 text-[13px] text-[#1e1e1f]">
        <div className="flex flex-col items-center gap-1 text-center">
          <span className="font-bold tracking-[0.12em]">NOT RUDE</span>
          <span className="text-[#6b6862]">RUN NO. {String(number).padStart(3, "0")}</span>
          <span className="text-[#6b6862]">{started.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }).toUpperCase()} · {started.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })}</span>
        </div>
        <hr className="receipt-rule" />
        <p className="font-bold uppercase">{kind}{run.kind === "treadmill" ? " · treadmill" : ""}</p>
        <dl className="flex flex-col gap-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-baseline gap-2"><dt className="uppercase text-[#4a4843]">{k}</dt><span aria-hidden className="receipt-dots" /><dd className="font-bold">{v}</dd></div>
          ))}
        </dl>
        <hr className="receipt-rule" />
        <div className="flex items-baseline gap-2"><span className="uppercase text-[#4a4843]">Week so far</span><span aria-hidden className="receipt-dots" /><span className="font-bold">{weekMiles} / {weekPlanned} mi</span></div>
        <hr className="receipt-rule" />
        <p className="font-[family-name:var(--font-body)] text-[15px] leading-relaxed">{note}</p>
        <p className="text-right text-[#6b6862]">— {coachName.toUpperCase()}</p>
      </div>
      <Key wide tone="light" legend={shared || "Share this run"} sub="Print" onPress={() => void share()} />
    </section>
  );
}
