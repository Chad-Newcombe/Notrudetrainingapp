"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { saveProfile } from "@/lib/store";

/**
 * Asks once, before anything reaches the coach model, whether training details may go to Anthropic
 * (App Store guideline 5.1.2(i)). The yes is saved on the profile, so it follows the account.
 */
export function AiConsent({ children }: { children: ReactNode }) {
  const { profile, reload } = useNotrudeStore();
  const [busy, setBusy] = useState(false);
  if (!profile) return null;
  if (profile.aiConsentAt) return <>{children}</>;

  async function allow() {
    if (!profile) return;
    setBusy(true);
    await saveProfile({ ...profile, aiConsentAt: new Date().toISOString() });
    await reload();
  }

  return (
    <main className="flex min-h-[calc(100dvh-47px-max(.75rem,env(safe-area-inset-top)))] flex-col gap-5 px-5 pb-[max(2rem,env(safe-area-inset-bottom))] pt-4">
      <p className="eyebrow">Before your first chat</p>
      <h1 className="te-title">Your coach uses Anthropic’s AI.</h1>
      <p className="text-[17px] leading-relaxed text-[var(--app-text-2)]">To answer you, we send Anthropic what you type and the training details your coach needs:</p>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] text-[var(--app-text)]">
        <li>Your goal, this week’s plan and recent runs</li>
        <li>A summary of Apple Health: weekly miles, sleep, resting heart rate, HRV, VO2 max and weight</li>
        <li>Things your coach remembers about you</li>
      </ul>
      <p className="text-[15px] text-[var(--app-text-2)]">Not your name or email. Anthropic can’t train its models on it and normally deletes it within 30 days.</p>
      <div className="mt-auto flex flex-col gap-3">
        <Button className="w-full" disabled={busy} onClick={() => void allow()}>{busy ? "One moment…" : "Allow and continue"}</Button>
        <Button href="/today" variant="ghost" className="w-full">Not now</Button>
        <Link href="/privacy" target="_blank" className="text-center text-sm font-semibold text-[var(--app-text)] underline underline-offset-4">Privacy policy</Link>
      </div>
    </main>
  );
}
