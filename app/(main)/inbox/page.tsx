"use client";

import { AiConsent } from "@/components/coach/AiConsent";
import { InboxView } from "@/components/inbox/InboxView";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";

export default function InboxPage() {
  const { profile } = useNotrudeStore();
  if (!profile) return null;

  return (
    <AiConsent>
      <main className="bg-[var(--canvas-soft)] px-6 pb-8 pt-4">
        <InboxView profile={profile} />
      </main>
    </AiConsent>
  );
}
