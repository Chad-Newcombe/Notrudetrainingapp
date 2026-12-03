import type { ReactNode } from "react";

type ChoiceCardProps = {
  title: string;
  description?: string;
  selected?: boolean;
  onSelect: () => void;
  children?: ReactNode;
};

export function ChoiceCard({
  title,
  description,
  selected = false,
  onSelect,
  children,
}: ChoiceCardProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      className={`min-h-11 w-full rounded-[var(--radius-control)] border px-4 py-3.5 text-left transition-colors focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-focus)] ${
        selected
          ? "border-[var(--app-text)] bg-[var(--app-selected)] text-[#161514]"
          : "border-[var(--app-line)] bg-[var(--app-raised)] text-[var(--app-text)] hover:bg-[var(--app-raised-strong)]"
      }`}
    >
      <span
        className={`block text-base font-semibold ${
          selected ? "text-[#161514]" : "text-[var(--app-text)]"
        }`}
      >
        {title}
      </span>
      {description ? (
        <span
          className={`mt-0.5 block text-sm leading-snug ${
            selected ? "text-[#3b3834]" : "text-[var(--app-muted)]"
          }`}
        >
          {description}
        </span>
      ) : null}
      {children}
    </button>
  );
}
