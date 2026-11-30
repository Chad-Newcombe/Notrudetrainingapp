"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { markAppReady } from "@/components/account/AccountProvider";
import { Onboarding } from "@/components/onboarding/Onboarding";
import { useNotrudeStore } from "@/lib/hooks/useNotrudeStore";

export default function WelcomePage() {
  return <Suspense fallback={<main className="min-h-[100dvh] bg-[var(--app-canvas)]" />}><Welcome /></Suspense>;
}

function Welcome() {
  const router = useRouter();
  // ?start=1 (from More) runs onboarding again for someone who already has a plan.
  const restart = useSearchParams().has("start");
  const { ready, profile, plan } = useNotrudeStore();
  const returning = ready && Boolean(profile && plan) && !restart;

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
