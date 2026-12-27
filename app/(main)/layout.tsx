"use client";

import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { CoachSessionLifecycle } from "@/components/coach/CoachSessionLifecycle";
import { backFallback } from "@/components/shell/EdgeSwipeBack";
import { InstrumentPlate } from "@/components/week/InstrumentPlate";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { onboardingRedirect } from "@/lib/navigation/onboarding";

const SCREEN_NAMES: [string, string][] = [["/plan", "Plan"], ["/coach", "Coach"], ["/progress", "Progress"], ["/more", "Settings"], ["/checkin", "Check-in"], ["/inbox", "Inbox"], ["/adjustment", "Change"]];
const screenName = (pathname: string) => SCREEN_NAMES.find(([root]) => pathname === root || pathname.startsWith(`${root}/`))?.[1] ?? "";

export default function MainLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const router = useRouter();
  // Today is the bento home and the hub: every other screen goes back to it (or swipe from the left edge).
  const pathname = usePathname();
  const home = pathname === "/today";
  const { ready, profile, plan } = useNotrudeStore();

  useEffect(() => {
    if (!ready) return;
    const dest = onboardingRedirect(profile, plan);
    if (dest) router.replace(dest);
  }, [ready, profile, plan, router]);

  if (!ready) {
    if (home) return <InstrumentPlate />;
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--canvas-soft)] px-6">
        <p className="text-[var(--muted)]">Loading your week…</p>
      </main>
    );
  }

  const dest = onboardingRedirect(profile, plan);
  if (dest) {
    return (
      <main className="flex min-h-[100dvh] items-center justify-center bg-[var(--canvas-soft)] px-6">
        <p className="text-[var(--muted)]">One moment…</p>
      </main>
    );
  }

  return (
    <div className="min-h-[100dvh] bg-[var(--canvas-soft)]">
      {home ? null : (
        <nav className="main-nav" aria-label="Screen">
          <Link href={backFallback(pathname)} aria-label="Back" className="main-back"><ChevronLeft size={26} strokeWidth={2.25} aria-hidden /></Link>
          <p className="main-nav-title">{screenName(pathname)}</p>
        </nav>
      )}
      <div className={home ? undefined : "main-back-clearance"}><CoachSessionLifecycle>{children}</CoachSessionLifecycle></div>
    </div>
  );
}
