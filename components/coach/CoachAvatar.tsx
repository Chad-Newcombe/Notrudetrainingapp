import { getCoach } from "@/lib/coaches/presets";
import type { CoachId } from "@/lib/types";

type Props = {
  coachId: CoachId;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  replying?: boolean;
  className?: string;
};

const sizes = { xs: 22, sm: 40, md: 64, lg: 96, xl: 128 };

export function CoachAvatar({ coachId, size = "md", replying = false, className = "" }: Props) {
  const coach = getCoach(coachId);
  const px = sizes[size];
  const base = `/coaches/${coach.id}`;
  const motion = replying ? "reply" : "idle";

  return (
    <picture
      data-coach={coach.id}
      data-replying={replying || undefined}
      className={`coach-mark flex-none ${className}`}
      style={{ width: px, height: px, color: coach.accent }}
    >
      <source media="(prefers-reduced-motion: no-preference)" srcSet={`${base}-${motion}.webp`} />
      {/* Keep animated WebPs intact and let the browser select a static fallback. */}
      <img src={`${base}.webp`} width={px} height={px} alt="" />
    </picture>
  );
}
