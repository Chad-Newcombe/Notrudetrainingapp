"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { CoachChat } from "@/components/coach/CoachChat";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { getActiveCoachConversation } from "@/lib/store/coach-conversations";
import type { CoachConversation } from "@/lib/types";

export default function CoachChatPage() {
  const { conversationId } = useParams<{ conversationId: string }>();
  const { profile, plan, logs } = useNotrudeStore();
  const [loaded, setLoaded] = useState<{ id: string; record?: CoachConversation } | null>(null);
  useEffect(() => {
    let current = true;
    void getActiveCoachConversation(conversationId).then((record) => {
      if (current) setLoaded({ id: conversationId, record });
    }).catch(() => { if (current) setLoaded({ id: conversationId }); });
    return () => { current = false; };
  }, [conversationId]);
  if (!profile) return null;
  const record = loaded?.record;
  return (
    <main className="px-5 pt-4">
      {!loaded || loaded.id !== conversationId ? <p role="status" className="text-[var(--app-muted)]">Opening your chat…</p> :
        !record || record.status !== "active" || record.coachId !== profile.coachId ? (
          <div className="flex flex-col gap-4 pt-2">
            <p className="eyebrow">Chat closed</p>
            <p className="text-[17px] leading-relaxed text-[var(--app-text)]">{record?.coachId && record.coachId !== profile.coachId
              ? "This chat was with a different coach. Your earlier chats are saved under Coach."
              : "This chat ended when you left it, and it's saved. Start a new one any time."}</p>
            <Link href="/coach" className="flex min-h-12 items-center justify-center bg-[var(--app-text)] px-5 text-[15px] font-semibold text-[var(--app-canvas)]">Back to Coach</Link>
          </div>
        ) : <CoachChat key={record.id} conversation={record} profile={profile} plan={plan} logs={logs} />}
    </main>
  );
}
