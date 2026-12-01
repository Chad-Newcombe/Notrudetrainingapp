"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import type { RunningRecord } from "@/lib/running/types";
import { getRunning, saveRunning } from "@/lib/store/running";

const OPTIONS = [
  { key: "notes", title: "Notes when it matters", detail: "A big week, a comeback streak, or something worth a pro's eye. Never daily." },
  { key: "weekly", title: "Weekly catch-up", detail: "Sunday evening: how the week went and what it means for the next." },
] as const;

/** What email we send and where. No newsletter; both kinds can be turned off. */
export function EmailSettings() {
  const { user } = useAccount();
  const [record, setRecord] = useState<RunningRecord | null>(null);
  useEffect(() => { void getRunning().then(setRecord); }, []);
  const prefs = record?.emailPrefs ?? { weekly: true, notes: true };

  async function toggle(key: "weekly" | "notes") {
    if (!record) return;
    const next = { ...record, emailPrefs: { ...prefs, [key]: !prefs[key] } };
    setRecord(next);
    await saveRunning(next);
  }

  return (
    <section id="email" aria-labelledby="email-heading" className="flex flex-col gap-2">
      <h2 id="email-heading" className="eyebrow">Email</h2>
      {!user ? (
        <p className="border border-[var(--app-line)] bg-[var(--app-raised)] p-4 text-[15px] text-[var(--app-text-2)]">
          <Link href="/account" className="font-semibold text-[var(--app-text)] underline underline-offset-4">Sign in</Link> to get your first read and a weekly catch-up by email.
        </p>
      ) : (
        <div className="border border-[var(--app-line)] bg-[var(--app-raised)]">
          <p className="border-b border-[var(--app-line)] px-4 py-3 text-sm text-[var(--app-muted)]">Sent to {user.email}. No newsletter.</p>
          {OPTIONS.map((option) => (
            <label key={option.key} className="flex items-center gap-3 border-b border-[var(--app-line)] px-4 py-3 last:border-0">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="text-base font-semibold text-[var(--app-text)]">{option.title}</span>
                <span className="text-sm text-[var(--app-muted)]">{option.detail}</span>
              </span>
              <input type="checkbox" role="switch" checked={prefs[option.key]} disabled={!record} onChange={() => void toggle(option.key)}
                className="size-6 flex-none accent-[var(--app-text)]" />
            </label>
          ))}
        </div>
      )}
    </section>
  );
}
