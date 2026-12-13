import { Seg } from "@/components/te/Display";

/** Display-only data colors by run kind. Never used on the chassis. */
export const KIND_COLOR: Record<string, string> = { Easy: "var(--te-blue)", Tempo: "var(--te-lcd-amber)", Long: "var(--te-pink)" };
export const kindColor = (kind: string) => KIND_COLOR[kind.split(" ")[0]!] ?? "var(--te-signal)";

type Slice = { kind: string; state: "done" | "missed" | "upcoming" };

/** A ring cut into one arc per planned run, colored by kind: lit when run, dim until then. */
export function RunRing({ slices, done }: { slices: Slice[]; done: number }) {
  const r = 30, c = 2 * Math.PI * r, gap = slices.length > 1 ? 4 : 0;
  const len = c / Math.max(1, slices.length);
  return (
    <span className="relative inline-flex size-[76px] flex-none items-center justify-center">
      <svg viewBox="0 0 76 76" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--te-lcd-ghost)" strokeWidth="11" />
        {slices.map((s, i) => (
          <circle key={i} cx="38" cy="38" r={r} fill="none" strokeWidth="11" stroke={kindColor(s.kind)}
            strokeDasharray={`${len - gap} ${c - len + gap}`} strokeDashoffset={-i * len}
            opacity={s.state === "done" ? 1 : s.state === "missed" ? 0.12 : 0.42} />
        ))}
      </svg>
      <Seg text={String(done)} size={22} />
    </span>
  );
}

/** Weekly miles as a line, with a bracket over the weeks your usual range comes from. This week: amber = run so far, outline = the plan. */
export function MilesTrend({ history, soFar, planned, low, high }: { history: number[]; soFar: number; planned: number; low: number; high: number }) {
  const pts = [...history, soFar];
  const max = Math.max(1, ...history, soFar, planned) * 1.1;
  const W = 300, H = 64, top = 16;
  const x = (i: number) => 6 + (i / (pts.length - 1)) * (W - 12);
  const y = (v: number) => H - 4 - (v / max) * (H - top - 4);
  const line = history.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const b0 = x(history.length - 4), b1 = x(history.length - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="block w-full" role="img" aria-label={`Weekly miles, last ${history.length} weeks: ${history.join(", ")}. This week ${soFar} so far of ${planned} planned.`}>
      <rect x="0" y={y(high)} width={W} height={Math.max(1, y(low) - y(high))} fill="var(--te-lcd-band)" />
      <path d={`M${b0},${top - 4} V${top - 10} H${b1} V${top - 4}`} fill="none" stroke="var(--te-lcd-on)" strokeWidth="1.5" />
      <path d={line} fill="none" stroke="var(--te-blue)" strokeWidth="2" strokeLinejoin="miter" />
      <path d={`M${x(history.length - 1)},${y(history.at(-1)!)} L${x(pts.length - 1)},${y(planned)}`} fill="none" stroke="var(--te-blue)" strokeWidth="2" strokeDasharray="3 3" />
      <rect x={x(pts.length - 1) - 3.5} y={y(planned) - 3.5} width="7" height="7" fill="var(--te-lcd-bg)" stroke="var(--te-lcd-on)" strokeWidth="1.5" />
      <rect x={x(pts.length - 1) - 3} y={y(soFar) - 3} width="6" height="6" fill="var(--te-lcd-amber)" />
    </svg>
  );
}
