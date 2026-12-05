import type { HealthProviderId } from "@/lib/types";

export type HealthActivity = {
  id: string;
  title: string;
  minutes: number;
  at: string;
};

export type HealthProviderMode = "oauth" | "native_required" | "partner_required";

export interface HealthProviderDefinition {
  id: HealthProviderId;
  label: string;
  mode: HealthProviderMode;
  availabilityNote: string;
  actionLabel: string;
}

/**
 * Recovery and fitness markers, the same shape whichever source fills them (Apple Health today, Garmin later).
 * HRV differs by source: Apple reports SDNN, Garmin overnight RMSSD. Compare a reading only with the same source.
 */
export type BodyReading = {
  source: HealthProviderId;
  restingHr?: number;
  sleepHours?: number;
  /** Average heart rate variability over the last 7 days, in ms. */
  hrvMs?: number;
  /** Latest VO2 max estimate, in mL/kg/min. */
  vo2Max?: number;
};
