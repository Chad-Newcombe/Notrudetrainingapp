"use client";

import { Settings } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { kindColor } from "@/components/te/Charts";
import { Seg } from "@/components/te/Display";
import { Key } from "@/components/te/Key";
import { DAY_LABELS } from "@/lib/dates";
import { WEEK } from "@/lib/running/week-view";
import type { Instrument, InstrumentState } from "./instrument";

type Props = InstrumentState & { onSelect: (at: number) => void; onAction: () => void; busy: boolean };

/** What the glass says, for screen readers. */
function spoken({ view, at, line }: InstrumentState) {
  const r = view.readings[at]!;
  return [r.title + (r.today ? ", today" : ""), r.flag, r.figure === "REST" ? "Rest day" : `${r.figure} ${r.unit}`, ...r.stats.map(([v, u]) => `${v} ${u}`), r.next && `Next ${r.next.day} ${r.next.amount}`, line].filter(Boolean).join(". ").toLowerCase();
}

export function WeekInstrument(props: Props) {
  const { view, at, coach, action, line, onSelect, onAction, busy } = props;
  const root = useRef<HTMLDivElement>(null);
  const machine = useRef<Instrument | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const [ready, setReady] = useState(false);
  const [flat, setFlat] = useState(false); // no 3D here: show the same week on a plain faceplate
  const [round, setRound] = useState(0);

  useEffect(() => {
    if (flat) return;
    let gone = false, mine: Instrument | null = null;
    // The phone can take 3D memory back in the background; build it again when they return, and stop after three tries.
    const lost = () => {
      const again = () => { if (gone) return; if (round < 3) setRound(round + 1); else setFlat(true); };
      if (document.visibilityState === "visible") again(); else document.addEventListener("visibilitychange", again, { once: true });
    };
    void import("./instrument").then(({ createInstrument }) => gone ? null : createInstrument(root.current!, latest.current, { select: (day) => latest.current.onSelect(day), lost })).then((made) => {
      if (!made) return;
      if (gone) return made.dispose();
      mine = machine.current = made;
      made.update(latest.current);
      setReady(true);
    }).catch(() => { if (!gone) setFlat(true); });
    return () => { gone = true; mine?.dispose(); machine.current = null; setReady(false); };
  }, [flat, round]);

  useEffect(() => { machine.current?.update({ view, at, coach, action, line }); }, [view, at, coach, action, line]);

  if (flat) return <FlatInstrument {...props} />;
  return (
    <section ref={root} className="instrument" aria-label="Your week">
      {ready ? null : <div className="instrument-plate" />}
      <div data-part="glass" />
      <div data-part="dial" />
      <input data-part="day" type="range" min={0} max={6} step={1} value={at === WEEK ? view.today ?? 0 : at} aria-label="Day" aria-valuetext={at === WEEK ? "Whole week" : DAY_LABELS[at]} onChange={(e) => onSelect(Number(e.target.value))} />
      <Link data-part="settings" href="/more" draggable={false}>Settings</Link>
      <Link data-part="coach" href="/coach" draggable={false}>Talk to {coach.name}</Link>
      <button data-part="week" type="button" aria-pressed={at === WEEK} onClick={() => onSelect(at === WEEK && view.today !== null ? view.today : WEEK)}>Whole week</button>
      <button data-part="signal" type="button" disabled={busy} onClick={onAction}>{action.label}{action.hint ? `, ${action.hint}` : ""}</button>
      <p className="sr-only" role="status">{spoken(props)}</p>
    </section>
  );
}

/** The same readings and controls without 3D, for browsers that can't draw it. */
function FlatInstrument(props: Props) {
  const { view, at, coach, action, line, onSelect, onAction, busy } = props;
  const r = view.readings[at]!;
  return (
    <section className="mx-auto flex max-w-[460px] flex-col gap-4 px-4 pb-6 pt-[max(1rem,env(safe-area-inset-top))]" aria-label="Your week">
      <div className="flex items-center justify-between"><span className="te-label">{view.sample ? "Sample data" : "Your week"}</span><Key small tone="light" legend={<Settings size={14} aria-hidden />} sub="Settings" href="/more" ariaLabel="Settings" /></div>
      <div className="te-display flex flex-col gap-4">
        <div className="flex justify-between gap-3"><span className="te-flag" data-on>{r.title}{r.today ? " · TODAY" : ""}</span><span className="te-flag" data-on>{r.flag}</span></div>
        <div className="flex items-end justify-between gap-3" aria-hidden>
          <Seg text={r.figure} size={56} />
          <span className="te-flag text-right" data-on>{r.unit}{r.stats.map(([v, u]) => <span key={u} className="block">{v} {u}</span>)}{r.next ? <span className="block">NEXT {r.next.day} {r.next.amount}</span> : null}</span>
        </div>
        <p className="text-[17px] leading-snug text-[var(--te-lcd-on)]">{line}</p>
        <p className="sr-only" role="status">{spoken(props)}</p>
      </div>
      <div role="group" aria-label="Day" className="grid grid-cols-7 gap-1.5">
        {view.meters.map((m, i) => <Key key={DAY_LABELS[i]} tone={at === i ? "dark" : "light"} ariaLabel={DAY_LABELS[i]} legend={m.letter} sub={m.kind ? <span style={{ color: kindColor(m.kind[0]!.toUpperCase() + m.kind.slice(1)) }}>■</span> : undefined} onPress={() => onSelect(i)} />)}
      </div>
      <div className="grid grid-cols-2 gap-3"><Key wide legend={`Talk to ${coach.name}`} href="/coach" /><Key wide legend="Whole week" onPress={() => onSelect(WEEK)} /></div>
      <Key wide tone="signal" disabled={busy} legend={action.label} sub={action.hint} onPress={onAction} />
    </section>
  );
}
