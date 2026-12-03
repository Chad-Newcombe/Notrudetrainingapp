"use client";

import { useCallback, useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import { Button } from "@/components/ui/Button";
import { getHealthSources } from "@/lib/health/registry";
import { appleHealthAvailable, syncAppleHealth } from "@/lib/health/apple";
import { listHealth, saveHealth } from "@/lib/store";
import type { HealthConnection } from "@/lib/types";

type StravaStatus = {
  configured: boolean;
  signedIn: boolean;
  connected: boolean;
};

const resultMessages: Record<string, string> = {
  "strava-connected": "Strava connected and recent activities synced.",
  "strava-denied": "Strava access wasn’t granted. Nothing was connected.",
  "strava-error": "Strava connected, but the first sync didn’t finish. Try syncing again.",
  "strava-unavailable": "Strava credentials haven’t been configured for this app yet.",
};

export function HealthConnections() {
  const { user } = useAccount();
  const sources = getHealthSources();
  const [connections, setConnections] = useState<HealthConnection[]>([]);
  const [status, setStatus] = useState<StravaStatus | null>(null);
  const [busy, setBusy] = useState<"sync" | "disconnect" | "apple" | null>(null);
  const [appleReady, setAppleReady] = useState(false);
  const [message, setMessage] = useState("");

  const reload = useCallback(async () => {
    const [stored, response] = await Promise.all([
      listHealth(),
      fetch("/api/health/strava/status", { cache: "no-store" }),
    ]);
    setConnections(stored);
    if (!response.ok) throw new Error("Couldn’t check Strava.");
    setStatus(await response.json() as StravaStatus);
  }, []);

  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get("health");
    if (result && resultMessages[result]) setMessage(resultMessages[result]);
    setAppleReady(appleHealthAvailable());
    void reload().catch(() => setMessage("Health connections couldn’t be loaded."));
  }, [reload]);

  async function appleAction(action: "sync" | "disconnect") {
    if (busy) return;
    setBusy(action === "sync" ? "apple" : "disconnect");
    setMessage("");
    try {
      if (action === "sync") await syncAppleHealth();
      // iOS keeps the permission itself; this only stops Notrude using the data.
      else await saveHealth({ provider: "apple_health", connected: false });
      setMessage(action === "sync" ? "Apple Health synced." : "Apple Health disconnected. To remove access fully, open the Health app, then Sharing, then Apps.");
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Apple Health couldn’t sync.");
    } finally {
      setBusy(null);
    }
  }

  function connectionFor(provider: HealthConnection["provider"]) {
    return connections.find((connection) => connection.provider === provider);
  }

  async function stravaAction(action: "sync" | "disconnect") {
    if (busy) return;
    setBusy(action);
    setMessage("");
    try {
      const response = await fetch(`/api/health/strava/${action}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const data = await response.json() as { summary?: string; error?: string };
      if (!response.ok) throw new Error(data.error || `Strava ${action} failed.`);
      setMessage(action === "sync" ? (data.summary || "Strava synced.") : "Strava disconnected.");
      await reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : `Strava ${action} failed.`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="health-connections-title">
      <div>
        <h2 id="health-connections-title" className="eyebrow">Health connections</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--app-muted)]">
          Bring completed activities into your coaching context. Connections are optional.
        </p>
      </div>
      {message ? <p className="rounded-[var(--radius-control)] bg-[var(--app-raised-strong)] px-4 py-3 text-sm text-[var(--app-text)]" role="status">{message}</p> : null}
      <ul className="overflow-hidden rounded-[var(--radius-panel)] bg-[var(--app-raised)] px-4">
        {sources.map((source) => {
          const connection = connectionFor(source.id);
          const isStrava = source.id === "strava";
          const isApple = source.id === "apple_health";
          const isConnected = isStrava ? status?.connected === true : isApple ? connection?.connected === true : false;
          const availability = isConnected
            ? "Connected"
            : isStrava && status === null
              ? "Checking"
              : isStrava && status?.configured === false
                ? "Coming soon"
                : source.mode === "oauth" || (isApple && appleReady)
                  ? "Available"
                  : "Requires app";
          return (
            <li key={source.id} className="flex flex-col gap-3 border-b border-[var(--app-line)] py-4 last:border-0">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-[var(--app-text)]">{source.label}</p>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--app-muted)]">{source.availabilityNote}</p>
                </div>
                <span className={`health-status ${isConnected ? "health-status-connected" : ""}`}>
                  {availability}
                </span>
              </div>

              {isStrava && status?.configured === false ? (
                <p className="text-sm leading-relaxed text-[var(--app-muted)]">Strava isn’t available yet. Until then, Strava runs that sync to Apple Health come in that way.</p>
              ) : null}

              {isConnected && connection?.sampleSummary ? (
                <p className="border-l-2 border-[var(--app-accent)] pl-3 text-sm text-[var(--app-text)]">{connection.sampleSummary}</p>
              ) : null}

              {isStrava ? (
                isConnected ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="ghost" disabled={busy !== null} onClick={() => void stravaAction("sync")}>
                      {busy === "sync" ? "Syncing…" : "Sync now"}
                    </Button>
                    <Button variant="ghost" disabled={busy !== null} onClick={() => void stravaAction("disconnect")}>
                      {busy === "disconnect" ? "Disconnecting…" : "Disconnect"}
                    </Button>
                  </div>
                ) : status?.configured === false ? null : !user ? (
                  <Button href="/account?health=strava" variant="ghost" className="w-full">Sign in to connect</Button>
                ) : status === null ? (
                  <Button variant="ghost" className="w-full" disabled>Checking availability…</Button>
                ) : !status.configured ? (
                  <Button variant="ghost" className="w-full" disabled>Not configured</Button>
                ) : (
                  <Button href="/api/health/strava/connect" prefetch={false} variant="ghost" className="w-full">Connect Strava</Button>
                )
              ) : isApple && appleReady ? (
                isConnected ? (
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="ghost" disabled={busy !== null} onClick={() => void appleAction("sync")}>
                      {busy === "apple" ? "Syncing…" : "Sync now"}
                    </Button>
                    <Button variant="ghost" disabled={busy !== null} onClick={() => void appleAction("disconnect")}>Disconnect</Button>
                  </div>
                ) : (
                  <Button variant="ghost" className="w-full" disabled={busy !== null} onClick={() => void appleAction("sync")}>
                    {busy === "apple" ? "Connecting…" : "Connect Apple Health"}
                  </Button>
                )
              ) : (
                <Button variant="ghost" className="w-full" disabled>{source.actionLabel}</Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
