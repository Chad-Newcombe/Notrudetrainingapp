"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { CoachMemoryManager } from "@/components/coach/CoachMemoryManager";
import { HealthCheck } from "@/components/health/HealthCheck";
import { EmailSettings } from "@/components/settings/EmailSettings";
import { HealthConnections } from "@/components/progress/HealthConnections";
import { AppearanceControl } from "@/components/theme/AppearanceControl";
import { getCoach } from "@/lib/coaches/presets";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";

function Row({ href, title, detail, lead }: { href: string; title: string; detail?: string; lead?: ReactNode }) {
  return (
    <li>
      <Link href={href} className="flex min-h-14 items-center gap-3 border-b border-[var(--app-line)] px-4 py-3 last:border-0">
        {lead}
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-base font-semibold text-[var(--app-text)]">{title}</span>
          {detail ? <span className="truncate text-sm text-[var(--app-muted)]">{detail}</span> : null}
        </span>
        <ChevronRight size={18} aria-hidden className="text-[var(--app-muted)]" />
      </Link>
    </li>
  );
}

export default function MorePage() {
  const { profile, reload } = useNotrudeStore();
  const { user } = useAccount();
  const coach = getCoach(profile?.coachId);

  return (
    <main className="flex flex-col gap-8 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4">
      <header className="flex flex-col gap-2">
        <p className="eyebrow">More</p>
        <h1 className="text-[2.375rem] font-semibold leading-none tracking-[-0.035em] text-[var(--app-text)]">Settings</h1>
      </header>

      <section aria-labelledby="plan-heading" className="flex flex-col gap-2">
        <h2 id="plan-heading" className="eyebrow">Your training</h2>
        <ul className="border border-[var(--app-line)] bg-[var(--app-raised)]">
          <Row href="/progress" title="Your running" detail="Miles, pace, heart rate and sleep" />
          <Row href="/?start=1" title="Rebuild my week from my runs" detail="Reads Apple Health and starts a fresh week" />
          <Row href="/coach" title={`Coach voice: ${coach.name}`} detail={coach.vibe} lead={<CoachAvatar coachId={coach.id} size="xs" />} />
        </ul>
      </section>

      <section aria-labelledby="account-heading" className="flex flex-col gap-2">
        <h2 id="account-heading" className="eyebrow">Account</h2>
        <ul className="border border-[var(--app-line)] bg-[var(--app-raised)]">
          <Row href="/account" title={user ? "Your account" : "Sign in"} detail={user ? user.email : "Keep your week and runs on every device"} />
        </ul>
      </section>

      <EmailSettings />

      {profile ? <AppearanceControl profile={profile} onChanged={() => void reload()} /> : null}

      <HealthCheck />

      <HealthConnections />

      <CoachMemoryManager />
    </main>
  );
}
