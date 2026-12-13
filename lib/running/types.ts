import type { PlanSession } from "@/lib/types";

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
  /** Typical easy pace in seconds per mile, the one the finding names. */
  easyMedian?: number;
};

export type Feel = "good" | "tired" | "off" | "sore" | "pain" | "busy";
export const BODY_PARTS = ["foot", "ankle", "shin", "calf", "knee", "hamstring", "quad", "hip", "back"] as const;
export type BodyPart = (typeof BODY_PARTS)[number];

export type CheckIn = {
  id: string;
  createdAt: string;
  sessionId?: string;
  feel: Feel;
  bodyPart?: BodyPart;
  note?: string;
};

/** A change to one planned run. It only ever lowers load, and can be undone until the run is done. */
export type Adjustment = {
  id: string;
  createdAt: string;
  sessionId: string;
  rule: string;
  before: PlanSession;
  after: PlanSession;
  explanation: string;
  status: "applied" | "undone";
};

/** Saved as meta "running". */
export type RunningRecord = {
  runs: RunSummary[];
  checkins?: CheckIn[];
  adjustments?: Adjustment[];
  /** Signals the runner has answered, so they don't come back. */
  dismissed?: string[];
  /** Set when they say a flagged body part has been looked at; hard sessions come back. */
  clearedAt?: string;
  /** Email choices; both on unless turned off in settings. */
  emailPrefs?: { weekly: boolean; notes: boolean };
  firstReadSentAt?: string;
  /** Signals already emailed, so each note goes out once. */
  emailed?: string[];
  goal?: RunningGoal;
  race?: { date: string; distance: string };
  email?: string;
  syncedAt: string;
  sample?: boolean;
};

export const METERS_PER_MILE = 1609.344;
