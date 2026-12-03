"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { reconcileCoachSessions, retryCoachSessionProcessing } from "@/lib/store/coach-conversations";

export function CoachSessionLifecycle({ children }: { children?: React.ReactNode }) {
  const pathname = usePathname();
  const [visit, setVisit] = useState({ pathname, ready: false, error: false });
  // A return to a formerly ready URL is a new visit, even if its close is pending.
  if (visit.pathname !== pathname) setVisit({ pathname, ready: false, error: false });
  useEffect(() => {
    let current = true;
    const id = /^\/coach\/chat\/([^/]+)$/.exec(pathname)?.[1];
    void reconcileCoachSessions(id).then(() => {
      if (current) setVisit({ pathname, ready: true, error: false });
    }).catch(() => { if (current) setVisit({ pathname, ready: false, error: true }); });
    return () => { current = false; };
  }, [pathname]);
  useEffect(() => {
    const retry = () => { void retryCoachSessionProcessing().catch(() => {}); };
    retry();
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, []);
  // Only an open chat needs its own earlier close to finish first; every other screen shows at once while
  // chats close in the background (Coach home refreshes its list when they land). The brief wait is blank,
  // not a "saving" message, since nothing is wrong.
  if (!/^\/coach\/chat\//.test(pathname)) return children;
  if (visit.pathname === pathname && visit.error) return <p role="alert" className="px-6 pt-[calc(env(safe-area-inset-top)+4.5rem)]">Couldn’t open this chat. Go back to Coach and try again.</p>;
  if (visit.pathname !== pathname || !visit.ready) return <div role="status" aria-label="Opening your chat" className="min-h-[60dvh]" />;
  return children;
}
