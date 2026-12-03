type ProgressDotsProps = {
  total: number;
  current: number;
};

/** A thin progress line with "x of n", as on every onboarding screen. */
export function ProgressDots({ total, current }: ProgressDotsProps) {
  const step = current + 1;
  return (
    <div
      className="flex w-full items-center gap-3"
      role="progressbar"
      aria-valuemin={1}
      aria-valuemax={total}
      aria-valuenow={step}
      aria-label={`Step ${step} of ${total}`}
    >
      <span className="h-1 flex-1 bg-[var(--app-line)]">
        <span className="block h-full bg-[var(--app-accent)] transition-[width] duration-300" style={{ width: `${(step / total) * 100}%` }} />
      </span>
      <span aria-hidden className="text-xs tabular-nums text-[var(--app-muted)]">{step} of {total}</span>
    </div>
  );
}
