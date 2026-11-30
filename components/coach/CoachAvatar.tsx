import type { ReactNode } from "react";
import { getCoach } from "@/lib/coaches/presets";
import type { CoachId } from "@/lib/types";

type Props = {
  coachId: CoachId;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  replying?: boolean;
  className?: string;
};

const sizes = { xs: 22, sm: 40, md: 64, lg: 96, xl: 128 };

// One flat shape per personality, drawn on an 80-unit square.
const SHAPES: Record<CoachId, (color: string) => ReactNode> = {
  // Calm: three level lines, the last one shorter.
  river: (c) => <><rect x="18" y="28" width="44" height="6" fill={c} /><rect x="18" y="40" width="44" height="6" fill={c} /><rect x="18" y="52" width="30" height="6" fill={c} /></>,
  // Momentum: an arrow up.
  jax: (c) => <polygon points="40,18 62,50 48,50 48,62 32,62 32,50 18,50" fill={c} />,
  // Warm and direct: a sun.
  sol: (c) => <circle cx="40" cy="40" r="20" fill={c} />,
  // Curious: a spark.
  nova: (c) => <polygon points="40,16 46,34 64,40 46,46 40,64 34,46 16,40 34,34" fill={c} />,
  // No excuses: a solid block.
  knox: (c) => <rect x="20" y="20" width="40" height="40" fill={c} />,
  // Quick: a zigzag.
  riff: (c) => <polyline points="16,50 28,30 40,50 52,30 64,50" fill="none" stroke={c} strokeWidth="7" strokeLinejoin="miter" />,
};

/** The coach's mark: a flat square with their shape in their color. Decorative: the name is always shown next to it. */
export function CoachAvatar({ coachId, size = "md", replying = false, className = "" }: Props) {
  const coach = getCoach(coachId);
  const px = sizes[size];
  return (
    <svg aria-hidden="true" viewBox="0 0 80 80" width={px} height={px} data-coach={coach.id} data-replying={replying || undefined}
      className={`coach-mark flex-none ${className}`}>
      <rect width="80" height="80" fill="var(--coach-mark-bg)" />
      <g className="coach-mark-shape">{SHAPES[coach.id](coach.accent)}</g>
    </svg>
  );
}
