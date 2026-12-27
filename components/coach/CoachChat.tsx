"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { Inbox } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { CoachSwitchSuggestion } from "@/components/coach/CoachSwitchSuggestion";
import { fixtureCoachFit, isExplicitStyleRequest, validatedCoachFit, type CoachFitSuggestion } from "@/lib/coaches/fit";
import { CoachSwitcher } from "@/components/coach/CoachSwitcher";
import { dayIndexInPlanWeek, weekStartIso } from "@/lib/dates";
import { applyPlanEdits, summarizePlanEdits, type PlanEdit } from "@/lib/coach/plan-edit";
import { PlanUpdateStatus } from "@/components/coach/PlanUpdateStatus";
import { getCoach } from "@/lib/coaches/presets";
import {
  classifyPlanIntent,
  conversationForPlan,
  persistPlanTransition,
  type PlanConversationTurn,
  type PlanTransition,
} from "@/lib/coach/plan-revision";
import { createCoachFetch } from "@/lib/coach/fixture-fetch";
import {
  chatMessageToUi,
  uiMessagesToChat,
  uiMessageText,
} from "@/lib/coach/messages";
import { buildHealthSummary } from "@/lib/health/summary";
import { appleHealthAvailable, syncAppleHealth } from "@/lib/health/apple";
import { archiveCoachConversation, getCoachConversation, getCoachRelationship, saveCoachRelationship, listHealth, savePlan } from "@/lib/store";
import { storageGeneration } from "@/lib/store/db";
import { storageScope } from "@/lib/store/storage";
import { getRunning } from "@/lib/store/running";
import { runContext, type RunContext } from "@/lib/running/loop";
import { persistCoachMessages, registerCoachSession, trackCoachPlanTransition } from "@/lib/store/coach-conversations";
import type { CoachConversation, TrainingPlan, UserProfile, WorkoutLog, CoachId } from "@/lib/types";

type Props = {
  profile: UserProfile;
  conversation: CoachConversation;
  plan: TrainingPlan | null;
  logs: WorkoutLog[];
  /** "glass": only the conversation, for the floating-orb overlay on the home screen. */
  variant?: "page" | "glass";
};

export function CoachNavigation() {
  return (
    <div className="flex items-center justify-between gap-4">
      <p className="text-sm text-[var(--app-muted)]">Conversation and plan support</p>
      <Link
        href="/inbox"
        className="te-key te-key-light te-key-small"
      >
        <Inbox size={17} aria-hidden="true" /> Inbox
      </Link>
    </div>
  );
}

export function CoachComposer({
  input,
  busy,
  onInput,
  onSubmit,
  placeholder,
}: {
  input: string;
  busy: boolean;
  onInput: (value: string) => void;
  onSubmit: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <form
      className="flex gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit(input);
      }}
    >
      <label className="sr-only" htmlFor="coach-input">Message coach</label>
      <input
        id="coach-input"
        autoFocus
        value={input}
        placeholder={placeholder}
        onChange={(event) => onInput(event.target.value)}
        disabled={busy}
        className="tactile-input min-w-0 flex-1 px-4 py-3 text-base text-[var(--app-text)] placeholder:text-[var(--app-muted)] disabled:opacity-60"
      />
      <button
        type="submit"
        disabled={busy || !input.trim()}
        className="min-h-12 shrink-0 border border-transparent bg-[var(--app-text)] px-5 py-3 text-base font-semibold text-[var(--app-canvas)] transition-transform active:scale-[.985] focus-visible:outline focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--app-focus)] disabled:opacity-45"
      >
        Send
      </button>
    </form>
  );
}

export function CoachChat({ profile, plan, logs, conversation, variant = "page" }: Props) {
  const sessionScope = useRef(storageScope());
  const sessionGeneration = useRef(storageGeneration());
  const [boot, setBoot] = useState<UIMessage[] | null>(null);
  const [continuationSummary, setContinuationSummary] = useState<string | undefined>();
  const [healthSummary, setHealthSummary] = useState<string | undefined>();
  const createdAtById = useRef(new Map<string, string>());
  const coachFetch = useMemo(() => createCoachFetch(), []);

  useEffect(() => {
    void (async () => {
      const [health, prior] = await Promise.all([listHealth(), conversation.continuedFromId ? getCoachConversation(conversation.continuedFromId) : undefined]);
      const stored = conversation.messages;
      if (prior?.status === "archived" && prior.coachId === conversation.coachId) setContinuationSummary(prior.summary?.slice(0, 220));
      for (const m of stored) {
        createdAtById.current.set(m.id, m.createdAt);
      }
      setHealthSummary(buildHealthSummary(health));
      setBoot(stored.map(chatMessageToUi));
      // Refresh Apple Health in the background when it's over six hours old, so the coach sees today's numbers.
      const apple = health.find((connection) => connection.provider === "apple_health" && connection.connected);
      if (apple && appleHealthAvailable() && Date.now() - Date.parse(apple.lastSyncedAt ?? "") > 6 * 3_600_000) {
        await syncAppleHealth().catch(() => undefined);
        setHealthSummary(buildHealthSummary(await listHealth()));
      }
    })().catch(() => { /* The account provider surfaces storage errors. */ });
  }, [conversation]);

  const persist = useCallback(async (messages: UIMessage[]) => {
    if (sessionScope.current !== storageScope()) throw new Error("Storage account changed.");
    if (sessionGeneration.current !== storageGeneration()) throw new Error("Storage was cleared.");
    const chat = uiMessagesToChat(messages, createdAtById.current);
    for (const m of chat) {
      if (!createdAtById.current.has(m.id)) {
        createdAtById.current.set(m.id, m.createdAt);
      }
    }
    await persistCoachMessages(conversation.id, chat);
  }, [conversation]);

  if (boot === null) {
    return (
      <p className="text-[var(--muted)]">Loading your conversation…</p>
    );
  }

  return (
    <CoachChatInner
      conversationId={conversation.id}
      continuationSummary={continuationSummary}
      boot={boot}
      profile={profile}
      plan={plan}
      logs={logs}
      healthSummary={healthSummary}
      coachFetch={coachFetch}
      persist={persist}
      glass={variant === "glass"}
    />
  );
}

function CoachChatInner({
  conversationId,
  continuationSummary,
  boot,
  profile,
  plan,
  logs,
  healthSummary,
  coachFetch,
  persist,
  glass,
}: {
  conversationId: string;
  continuationSummary?: string;
  boot: UIMessage[];
  profile: UserProfile;
  plan: TrainingPlan | null;
  logs: WorkoutLog[];
  healthSummary?: string;
  coachFetch: ReturnType<typeof createCoachFetch>;
  glass: boolean;
  persist: (messages: UIMessage[]) => Promise<void>;
}) {
  const sessionScope = useRef(storageScope());
  const sessionGeneration = useRef(storageGeneration());
  const router = useRouter();
  const [input, setInput] = useState("");
  const [fitSuggestion, setFitSuggestion] = useState<CoachFitSuggestion | null>(null);
  const [sessionClosed, setSessionClosed] = useState(false);
  const closing = useRef(false);
  const [activeProfile] = useState(profile);
  const activePlanRef = useRef(plan);
  const profileRef = useRef(activeProfile);
  const updatingMessageId = useRef<string | null>(null);
  const handledPlanMessageIds = useRef(new Set<string>());
  const pendingRevision = useRef<{ id: string; conversation: PlanConversationTurn[] } | null>(null);
  const [planUpdateState, setPlanUpdateState] = useState<"idle" | "updating" | "saved" | "error" | "undoing" | "undo-error">("idle");
  const [planTransition, setPlanTransition] = useState<PlanTransition | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The phone holds the runs, so it tells the coach the miles, usual week and easy pace with each message.
  const running = useRef<RunContext | undefined>(undefined);
  useEffect(() => { void getRunning().then((record) => { if (record?.runs.length) running.current = runContext(record); }).catch(() => undefined); }, []);

  useEffect(() => {
    profileRef.current = activeProfile;
  }, [activeProfile]);

  const updatePlanFromConversation = useCallback(async (
    id: string,
    conversation: PlanConversationTurn[],
    edits?: string | null,
  ) => {
    if (handledPlanMessageIds.current.has(id) || updatingMessageId.current === id) return;
    updatingMessageId.current = id;
    pendingRevision.current = { id, conversation };
    setPlanUpdateState("updating");
    try {
      const previous = activePlanRef.current;
      let edited: TrainingPlan | null = null;
      let summary: string[] | null = null;
      try {
        const parsed = edits ? JSON.parse(edits) as PlanEdit[] : [];
        const notes: string[] = [];
        edited = applyPlanEdits(previous, parsed, logs, conversation.findLast((turn) => turn.role === "user")?.content, undefined, notes, running.current);
        if (edited) summary = summarizePlanEdits(previous, edited, parsed, notes);
      } catch { /* fall back to a full rewrite */ }
      if (edited && edited === previous) { // the day has passed: the coach said so and there is nothing to save
        handledPlanMessageIds.current.add(id);
        pendingRevision.current = null;
        setPlanUpdateState("idle");
        return;
      }
      await trackCoachPlanTransition(conversationId, "updating", async () => {
        const today = previous ? dayIndexInPlanWeek(previous.weekStartIso) : null;
        const response = edited ? Response.json({ plan: edited }) : await fetch("/api/plan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            profile: profileRef.current,
            currentPlan: previous,
            logs,
            conversation,
            today,
            weekStartIso: previous && today !== null ? previous.weekStartIso : weekStartIso(),
          }),
        });
        if (!response.ok) throw new Error("Plan request failed");
        const data = (await response.json()) as { plan?: TrainingPlan };
        if (!data.plan || !Array.isArray(data.plan.sessions)) throw new Error("Invalid plan");
        const transition = await persistPlanTransition(previous, data.plan, async (next) => {
          if (sessionScope.current !== storageScope()) throw new Error("Storage account changed.");
          if (sessionGeneration.current !== storageGeneration()) throw new Error("Storage was cleared.");
          await savePlan(next);
        });
        if (summary) transition.changes = summary;
        activePlanRef.current = data.plan;
        setPlanTransition(transition);
        handledPlanMessageIds.current.add(id);
        pendingRevision.current = null;
        setPlanUpdateState("saved");
      });
    } catch {
      setPlanUpdateState("error");
    } finally {
      updatingMessageId.current = null;
    }
  }, [logs, conversationId]);

  const { messages, sendMessage, regenerate, stop, status, error, clearError } = useChat({
    messages: boot,
    transport: new DefaultChatTransport({
      api: "/api/coach",
      fetch: coachFetch,
      prepareSendMessagesRequest: async ({ messages, body }) => {
        await persist(messages);
        const coachId = profileRef.current.coachId;
        const relationship = await getCoachRelationship(coachId);
        const latest = [...messages].reverse().find((message) => message.role === "user");
        const text = latest ? uiMessageText(latest) : "";
        if (isExplicitStyleRequest(text) && !relationship.declinedSwitchSuggestion) {
          let suggestion = fixtureCoachFit(text, coachId);
          try {
            const response = await fetch("/api/coach/fit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ coachId, text, declinedSwitchSuggestion: relationship.declinedSwitchSuggestion }), signal: AbortSignal.timeout(10_000) });
            if (!response.ok) throw new Error("Fit unavailable");
            const result = await response.json();
            suggestion = result.suggestion === null ? null : validatedCoachFit(result.suggestion, text, coachId) ?? suggestion;
          } catch { /* The deterministic suggestion remains available offline. */ }
          if (!closing.current) setFitSuggestion(suggestion);
        }
        if (closing.current || sessionScope.current !== storageScope() || sessionGeneration.current !== storageGeneration()) throw new Error("Session changed");
        return {
          body: {
            ...body,
            messages,
            relationship,
            profile: profileRef.current,
            plan: activePlanRef.current,
            logs,
            healthSummary,
            running: running.current,
            // The server runs on UTC, so the phone says what day it is for the user.
            today: new Date().toLocaleDateString("en-CA"),
            continuationSummary: messages.filter((message) => message.role === "user").length === 1 ? continuationSummary : undefined,
          },
        };
      },
    }),
    onFinish: ({ messages, isAbort, isError }) => {
      void persist(messages).catch(() => { /* The account provider surfaces storage errors. */ });
      if (isAbort || isError) return;
      const latestUser = [...messages].reverse().find((message) => message.role === "user");
      const latestText = latestUser ? uiMessageText(latestUser) : "";
      if (latestUser && (coachFetch.planChange || classifyPlanIntent(latestText) === "explicit")) {
        const conversation = conversationForPlan(messages
          .filter((message) => message.role === "user" || message.role === "assistant")
          .map((message) => ({
            role: message.role as "user" | "assistant",
            content: uiMessageText(message),
          })));
        void updatePlanFromConversation(latestUser.id, conversation, coachFetch.planEdits);
      }
    },
  });

  const snapshot = useRef(messages);
  snapshot.current = messages;
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    let mounted = true;
    void persist(messages).then(() => mounted && setStorageError(false)).catch(() => mounted && setStorageError(true));
    return () => { mounted = false; };
  }, [messages, persist]);
  useEffect(() => {
    const flush = async () => {
      const saved = persist(snapshot.current);
      await stop();
      await saved;
    };
    const unregister = registerCoachSession(conversationId, async () => {
      closing.current = true;
      setSessionClosed(true);
      await flush();
    });
    return () => {
      void flush().catch(() => {});
      unregister();
    };
  }, [conversationId, persist, stop]);

  const busy = status === "submitted" || status === "streaming"
    || planUpdateState === "updating" || planUpdateState === "undoing";
  const [offline, setOffline] = useState(
    typeof navigator !== "undefined" ? !navigator.onLine : false,
  );

  useEffect(() => {
    const on = () => setOffline(false);
    const off = () => setOffline(true);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);

  const retry = useCallback(() => {
    if (closing.current) return;
    clearError();
    void regenerate();
  }, [clearError, regenerate]);

  useEffect(() => {
    listRef.current?.scrollTo({
      top: listRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, status]);

  const stayWithCoach = useCallback(async () => {
    const relationship = await getCoachRelationship(profileRef.current.coachId);
    if (closing.current || sessionScope.current !== storageScope() || sessionGeneration.current !== storageGeneration()) throw new Error("Session changed");
    await saveCoachRelationship({ ...relationship, declinedSwitchSuggestion: true, updatedAt: new Date().toISOString() });
    setFitSuggestion(null);
  }, []);

  const submit = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || busy || closing.current) return;
      const stay = new RegExp(`^(?:(?:i (?:want|prefer|choose) to|i['’]ll|please|let me)\\s+)?(?:stay with (?:you|${profileRef.current.coachId})|keep (?:you|my coach)|(?:i )?(?:don['’]t|do not) (?:want to )?switch)[.!]?$`, "i");
      if (fitSuggestion && stay.test(trimmed)) await stayWithCoach();
      setInput("");
      await sendMessage({ text: trimmed });
    },
    [busy, sendMessage, fitSuggestion, stayWithCoach],
  );

  const retryPlanUpdate = useCallback(() => {
    if (closing.current) return;
    const pending = pendingRevision.current;
    if (pending) void updatePlanFromConversation(pending.id, pending.conversation);
  }, [updatePlanFromConversation]);

  const undoPlanUpdate = useCallback(async () => {
    if (closing.current) return;
    const previous = planTransition?.previous;
    if (!previous) return;
    setPlanUpdateState("undoing");
    try {
      await trackCoachPlanTransition(conversationId, "undoing", async () => {
        if (sessionScope.current !== storageScope()) throw new Error("Storage account changed.");
        if (sessionGeneration.current !== storageGeneration()) throw new Error("Storage was cleared.");
        await savePlan(previous);
      });
      activePlanRef.current = previous;
      setPlanTransition(null);
      setPlanUpdateState("idle");
    } catch {
      setPlanUpdateState("undo-error");
    }
  }, [planTransition, conversationId]);

  const coach = getCoach(activeProfile.coachId);
  const empty = !messages.some((message) => uiMessageText(message));
  // Ways in for a first message; tapping one sends it.
  const starters = ["How's my week looking?", "I'm tired today", "Move my next run", "Why this long run?"];

  return (
    <div className="flex min-h-[calc(100dvh-5rem)] flex-col gap-4">
      {glass ? null : <>
        <header className="flex items-center gap-3">
          <CoachAvatar coachId={coach.id} size="sm" replying={busy} />
          <div className="min-w-0 flex-1">
            <p className="text-lg font-semibold leading-tight text-[var(--app-text)]">{coach.name}</p>
            <p className="truncate text-sm text-[var(--app-muted)]">{busy ? "Writing…" : coach.vibe}</p>
          </div>
          <Link href="/inbox" aria-label="Inbox" className="te-key te-key-light te-key-small"><Inbox size={18} aria-hidden /></Link>
        </header>
        <CoachSwitcher profile={activeProfile} beforeChange={() => archiveCoachConversation(conversationId)} onChanged={() => router.push("/coach")} />
      </>}
      {storageError && <p role="alert">Couldn’t save your latest messages. Keep this chat open and try again.</p>}
      {offline && <p className="te-card px-3 py-2 text-sm text-[var(--app-muted)]">
        You’re offline. Reconnect to get a reply.
      </p>}

      <div
        ref={listRef}
        className={glass ? "coach-conversation !bg-transparent !shadow-none !border-0 flex max-h-[calc(100dvh-24rem)] min-h-24 flex-col gap-3 overflow-y-auto" : "flex flex-1 flex-col gap-3 bg-transparent"}
      >
        {empty && !glass ? (
          <div className="flex flex-1 flex-col justify-end gap-4 pb-2">
            <p className="text-[17px] leading-relaxed text-[var(--app-text-2)]">Ask {coach.name} anything about your running: a run that felt off, a week that changed, what a session is for.</p>
            <div className="flex flex-wrap gap-2">
              {starters.map((starter) => (
                <button key={starter} type="button" disabled={busy || sessionClosed} onClick={() => void submit(starter)}
                  className="te-key te-key-light te-key-small normal-case tracking-normal">{starter}</button>
              ))}
            </div>
          </div>
        ) : null}
        {messages.map((message) => (
          <MessageBubble key={message.id} message={message} coachId={coach.id} />
        ))}
        {busy && (
          <p className="text-sm text-[var(--app-muted)]" aria-live="polite">
            {coach.name} is writing…
          </p>
        )}
      </div>

      {error ? (
        <div className="flex flex-col gap-2 te-card px-4 py-3 text-sm text-[var(--app-text)]" role="alert">
          <p>{coach.name} couldn&apos;t reply right now. Nothing you typed was lost.</p>
          <button type="button" onClick={() => retry()} className="self-start font-semibold text-[var(--app-text)] underline underline-offset-4">
            Try again
          </button>
        </div>
      ) : null}

      {planUpdateState !== "idle" ? (
        <PlanUpdateStatus
          state={planUpdateState}
          transition={planTransition}
          onRetry={retryPlanUpdate}
          onUndo={undoPlanUpdate}
        />
      ) : null}

      {fitSuggestion && <CoachSwitchSuggestion suggestion={fitSuggestion} profile={activeProfile} conversationId={conversationId}
        disabled={status === "submitted" || status === "streaming"} onStay={stayWithCoach} onSwitched={() => router.push("/coach")} />}
      <div className={glass ? "" : "sticky bottom-0 -mx-5 border-t border-[var(--app-line)] bg-[var(--app-canvas)] px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3"}>
        <CoachComposer input={input} busy={busy || sessionClosed} onInput={setInput} onSubmit={(value) => void submit(value)} placeholder={`Message ${coach.name}`} />
      </div>
    </div>
  );
}

function MessageBubble({ message, coachId }: { message: UIMessage; coachId: CoachId }) {
  const isUser = message.role === "user";
  const text = uiMessageText(message);
  if (!text) return null;
  if (isUser) return (
    <div className="ml-auto max-w-[85%] whitespace-pre-line rounded-[14px] bg-[var(--te-key-dark)] px-4 py-3 text-base leading-relaxed text-[var(--te-ink-reverse)]">{text}</div>
  );
  return (
    <div className="mr-auto flex max-w-[92%] items-start gap-2.5">
      <CoachAvatar coachId={coachId} size="xs" className="mt-1" />
      <div className="whitespace-pre-line te-card px-4 py-3 text-base leading-relaxed text-[var(--app-text)]">{text}</div>
    </div>
  );
}
