"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { markAppReady } from "@/components/account/AccountProvider";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";

export default function WelcomePage() {
  const router = useRouter();
  const { ready, profile, plan } = useNotrudeStore();
  const returning = ready && Boolean(profile && plan);

  // Someone with a plan goes straight to Today behind the launch animation instead of seeing onboarding.
  useEffect(() => {
    if (!ready) return;
    if (!returning) return markAppReady();
    router.replace("/today");
    return markAppReady; // fades the animation once Today replaces this page
  }, [ready, returning, router]);

  if (!ready || returning) return <main className="min-h-[100dvh] bg-[var(--app-canvas)]" />;
  return <Onboarding />;
}
