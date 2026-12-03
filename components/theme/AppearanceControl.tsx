"use client";

import { useEffect, useState } from "react";
import { saveProfile } from "@/lib/store";
import type { AppearanceMode, UserProfile } from "@/lib/types";

const choices: Array<{ value: AppearanceMode; label: string }> = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export function AppearanceControl({
  profile,
  onChanged,
}: {
  profile: UserProfile;
  onChanged?: (profile: UserProfile) => void;
}) {
  const [current, setCurrent] = useState(profile);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => setCurrent(profile), [profile]);

  async function choose(appearance: AppearanceMode) {
    if ((current.appearance ?? "system") === appearance || saving) return;
    const previous = current;
    const next = { ...current, appearance };
    setCurrent(next);
    setSaving(true);
    setError("");
    try {
      await saveProfile(next);
      onChanged?.(next);
    } catch {
      setCurrent(previous);
      setError("Couldn’t change the appearance. Your previous setting is still active.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="appearance-heading">
      <h2 id="appearance-heading" className="eyebrow">Appearance</h2>
      <p className="mt-1 text-sm text-[var(--app-muted)]">Use your device setting or choose a mode for Not Rude Training.</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {choices.map((choice) => {
          const selected = (current.appearance ?? "system") === choice.value;
          return (
            <button
              key={choice.value}
              type="button"
              aria-pressed={selected}
              disabled={saving}
              onClick={() => void choose(choice.value)}
              className={`te-key te-key-small justify-center disabled:opacity-60 ${selected ? "te-key-dark te-key-latched" : "te-key-light"}`}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-[var(--app-muted)]">{error}</p> : null}
    </section>
  );
}
