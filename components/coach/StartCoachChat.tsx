"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { startCoachConversation } from "@/lib/store/coach-conversations";
import type { CoachId } from "@/lib/types";

export function StartCoachChat({ coachId, continuedFromId }: {
  coachId: CoachId;
  continuedFromId?: string;
}) {
  const router = useRouter();
  const starting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start() {
    if (starting.current) return;
    starting.current = true;
    setBusy(true);
    setError("");
    try {
      const conversation = await startCoachConversation(coachId, continuedFromId);
      router.push(`/coach/chat/${conversation.id}`);
    } catch {
      starting.current = false;
      setBusy(false);
      setError("Couldn’t start a chat. Try again.");
    }
  }

  return (
    <div>
      <button type="button" disabled={busy} onClick={() => void start()}
        className="te-key te-key-wide justify-center text-center te-key-signal w-full disabled:opacity-60">
        {continuedFromId ? "Continue from here" : "Start a new chat"}
      </button>
      {error ? <p role="alert" className="mt-2 text-sm text-[var(--app-muted)]">{error}</p> : null}
    </div>
  );
}
