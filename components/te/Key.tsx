"use client";

import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { haptic } from "@/lib/haptics";

type Props = {
  legend: ReactNode;
  /** Printed beside or under the legend: a glyph, a count, or the long-press function. */
  sub?: ReactNode;
  tone?: "dark" | "light" | "signal" | "pop";
  small?: boolean;
  /** Wide keys hold a sentence-length legend; square keys hold one word. */
  wide?: boolean;
  href?: string;
  onPress?: () => void;
  /** Long-press runs the lower label's function. */
  onShift?: () => void;
  ariaLabel?: string;
  className?: string;
  disabled?: boolean;
};

/** A physical key: sinks on press, fires on release, taps the phone. One signal key per screen. */
export function Key({ legend, sub, tone = "dark", wide, href, onPress, onShift, ariaLabel, className = "", disabled, small }: Props) {
  const [pressed, setPressed] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const shifted = useRef(false);
  // A second, lighter tick on release: a real key clicks going down and coming back up.
  const up = () => { if (pressed) haptic.detent(); setPressed(false); clearTimeout(timer.current); };
  const shared = {
    "aria-label": ariaLabel,
    "data-pressed": pressed || undefined,
    className: `te-key te-key-${tone}${wide ? " te-key-wide" : ""}${small ? " te-key-small" : ""} ${className}`,
    onPointerDown: () => {
      setPressed(true);
      shifted.current = false;
      (tone === "signal" ? haptic.signal : haptic.key)();
      if (onShift) timer.current = setTimeout(() => { shifted.current = true; haptic.key(); onShift(); }, 450);
    },
    onPointerUp: up,
    onPointerLeave: up,
    onPointerCancel: up,
    onClick: () => { if (!shifted.current) onPress?.(); },
  };
  const body = <><span className={wide ? "flex-1" : undefined}>{legend}</span>{sub ? <span className="te-key-sub">{sub}</span> : null}</>;
  return href ? <Link href={href} {...shared}>{body}</Link> : <button type="button" disabled={disabled} {...shared}>{body}</button>;
}
