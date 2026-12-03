type Line = { text: string; size?: number; amber?: boolean; blink?: boolean; ghost?: boolean };
type Props = { label?: string; lines: Line[]; flags?: { label: string; on: boolean }[]; ariaLabel: string };

const numeric = (t: string) => /^[\d.:\s-]*$/.test(t);

/** Segment text with its unlit segments drawn behind it, the way a real LCD always shows them. */
export function Seg({ text, size = 40, amber, blink, ghost = true }: Line) {
  const seven = numeric(text);
  const ghosted = text.replace(/[^.:]/g, seven ? "8" : "~");
  return (
    <span className="te-seg" style={{ fontFamily: `var(${seven ? "--font-seg7" : "--font-seg14"})`, fontSize: size }}>
      <span className="te-seg-ghost" aria-hidden style={ghost ? undefined : { visibility: "hidden" }}>{ghosted}</span>
      <span className={`te-seg-lit${blink ? " te-blink" : ""}`} aria-hidden style={{ color: amber ? "var(--te-lcd-amber)" : "var(--te-lcd-on)" }}>{text.replace(/ /g, "!")}</span>
    </span>
  );
}

/** The display window: the only place on a faceplate where content changes. Switches instantly, never fades. */
export function Display({ label, lines, flags, ariaLabel }: Props) {
  return (
    <div className="te-display flex flex-col gap-2" role="status" aria-label={ariaLabel}>
      {label || flags ? (
        <div className="flex items-center justify-between gap-3">
          {label ? <span className="te-flag" data-on>{label}</span> : <span />}
          <span className="flex gap-2.5">{flags?.map((f) => <span key={f.label} className="te-flag" data-on={f.on || undefined}>{f.label}</span>)}</span>
        </div>
      ) : null}
      {lines.map((l, i) => <div key={i} className="flex justify-end"><Seg {...l} /></div>)}
    </div>
  );
}
