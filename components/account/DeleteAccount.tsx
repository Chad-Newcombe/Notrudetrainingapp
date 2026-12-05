"use client";

import { forgetAccount } from "@/components/account/AccountProvider";

import { useState } from "react";
import { clearAll } from "@/lib/store";

/** Permanently deletes the account and its data, after the person types DELETE. Required by App Store review. */
export function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    setBusy(true); setError("");
    const response = await fetch("/api/account/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ confirm: typed.trim() }) }).catch(() => null);
    if (!response?.ok) {
      setError((await response?.json().catch(() => null))?.error ?? "Couldn’t delete your account. Try again.");
      setBusy(false);
      return;
    }
    await clearAll().catch(() => undefined);
    forgetAccount();
    window.location.assign("/");
  }

  if (!open) return (
    <button type="button" onClick={() => setOpen(true)} className="min-h-12 w-full text-[15px] font-semibold text-[var(--app-pro)]">Delete account</button>
  );
  return (
    <div className="te-card flex flex-col gap-3 border border-[var(--app-pro)] p-4">
      <p className="text-[15px] leading-relaxed text-[var(--app-text)]">This permanently deletes your account, your runs, plans, check-ins and chats from our servers. It can’t be undone. Apple Health keeps its own data.</p>
      <label className="flex flex-col gap-1.5 text-sm font-semibold text-[var(--app-text)]">Type DELETE to confirm
        <input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" autoComplete="off" className="tactile-input px-4 py-3 text-base font-normal" />
      </label>
      {error ? <p role="alert" className="text-sm text-[var(--app-pro)]">{error}</p> : null}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={() => { setOpen(false); setTyped(""); }} className="te-key te-key-wide justify-center text-center te-key-light">Keep it</button>
        <button type="button" disabled={busy || typed.trim() !== "DELETE"} onClick={() => void remove()} className="te-key te-key-wide justify-center text-center te-key-signal disabled:opacity-45">{busy ? "Deleting…" : "Delete forever"}</button>
      </div>
    </div>
  );
}
