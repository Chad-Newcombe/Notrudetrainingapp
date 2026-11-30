/** One run as the phone summarizes it from Apple Health. Raw samples stay on the phone. */
export type RunSummary = {
  id: string;
  startedAt: string;
  kind: "outdoor" | "treadmill";
  durationSec: number;
  distanceM: number;
  /** Average heart rate in the first, middle and last third of the run. */
  hrThirds?: [number, number, number];
  cadenceSpm?: number;
  source?: string;
};

export type RunningGoal = "race" | "consistency" | "comeback" | "none";
export type Confidence = "solid" | "early";

export type Finding = {
  id: "frequency" | "easyPace" | "longRunHeart";
  text: string;
  detail?: string;
  confidence: Confidence;
};

export type FirstRead = {
  runsFound: number;
  weeksOfHistory: number;
  heartRateAvailable: boolean;
  findings: Finding[];
  /** Miles per week, oldest first, ending last full week. */
  weeklyMiles: number[];
  /** Runs on each weekday, Monday first. */
  dayCounts: number[];
  /** Easy pace range in seconds per mile, slowest last. */
  easyPace?: [number, number];
};

/** Saved as meta "running". */
export type RunningRecord = {
  runs: RunSummary[];
  goal?: RunningGoal;
  race?: { date: string; distance: string };
  email?: string;
  syncedAt: string;
  sample?: boolean;
};

export const METERS_PER_MILE = 1609.344;
