import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

type Props = { label: ReactNode; value?: ReactNode; unit?: string; detail?: ReactNode; href?: string; lead?: ReactNode; className?: string; children?: ReactNode };

/** The stat card: a small caps label, one big readout, a line of detail. Numbers get the display face. */
export function Tile({ label, value, unit, detail, href, lead, className = "", children }: Props) {
  const numeric = typeof value === "number" || (typeof value === "string" && /^[\d:.–-]/.test(value));
  const body = (
    <>
      <span className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        {href ? <ChevronRight size={16} aria-hidden className="text-[var(--app-muted)]" /> : null}
      </span>
      <span className="flex items-center gap-2">
        {lead}
        <span className={`${numeric ? "num text-[1.75rem]" : "text-[1.25rem]"} min-w-0 font-bold leading-tight text-[var(--app-text)]`}>
          {value ?? "–"}{value != null && unit ? <span className="ml-1 text-sm font-medium text-[var(--app-muted)]">{unit}</span> : null}
        </span>
      </span>
      {detail ? <span className="text-sm text-[var(--app-muted)]">{detail}</span> : null}
      {children}
    </>
  );
  const cls = `te-card flex flex-col gap-1 p-4 ${className}`;
  return href ? <Link href={href} className={`${cls} active:translate-y-px`}>{body}</Link> : <div className={cls}>{body}</div>;
}
