"use client";

import { useEffect, useState } from "react";
import { useAccount } from "@/components/account/AccountProvider";
import { CoachAvatar } from "@/components/coach/CoachAvatar";
import { CoachMemoryManager } from "@/components/coach/CoachMemoryManager";
import { HealthCheck } from "@/components/health/HealthCheck";
import { EmailSettings } from "@/components/settings/EmailSettings";
import { HealthConnections } from "@/components/progress/HealthConnections";
import { Tile } from "@/components/te/Tile";
import { AppearanceControl } from "@/components/theme/AppearanceControl";
import { getCoach } from "@/lib/coaches/presets";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";
import { firstRead } from "@/lib/running/first-read";
import { getRunning } from "@/lib/store/running";

export default function MorePage() {
  const { profile, reload } = useNotrudeStore();
  const { user } = useAccount();
  const coach = getCoach(profile?.coachId);
  const [lastWeek, setLastWeek] = useState<number>();
  useEffect(() => { void getRunning().then((r) => { if (r?.runs.length) setLastWeek(firstRead(r.runs).weeklyMiles.at(-1)); }); }, []);

  return (
    <main className="flex flex-col gap-8 px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))] pt-4">
      <h1 className="sr-only">Settings</h1>

      <section aria-labelledby="plan-heading" className="flex flex-col gap-2">
        <h2 id="plan-heading" className="eyebrow">Your training</h2>
        <div className="grid grid-cols-2 gap-2.5">
          <Tile href="/progress" label="Last week" value={lastWeek} unit="mi" detail="Pace, heart rate, sleep" />
          <Tile href="/coach" label="Coach voice" value={coach.name} detail={coach.vibe} lead={<CoachAvatar coachId={coach.id} size="xs" />} />
          <Tile href="/?start=1" label="Your week" value="Rebuild from my runs" detail="Reads Apple Health and starts a fresh week" className="col-span-2" />
        </div>
      </section>

      <section aria-labelledby="account-heading" className="flex flex-col gap-2">
        <h2 id="account-heading" className="eyebrow">Account</h2>
        <Tile href="/account" label={user ? "Signed in" : "Not signed in"} value={user ? "Your account" : "Sign in"} detail={user ? user.email : "Keep your week and runs on every device"} />
        <Tile href="/privacy" label="Privacy" value="Privacy policy" detail="What we collect, who handles it, how to delete it" />
      </section>

      <EmailSettings />

      {profile ? <AppearanceControl profile={profile} onChanged={() => void reload()} /> : null}

      <HealthCheck />

      <HealthConnections />

      <CoachMemoryManager />
    </main>
  );
}
