import type { RunningRecord } from "@/lib/running/types";
import { readRecord, writeRecord } from "./storage";

export async function getRunning(): Promise<RunningRecord | null> {
  return ((await readRecord("meta", "running")) as RunningRecord | undefined) ?? null;
}

export async function saveRunning(value: RunningRecord): Promise<void> {
  await writeRecord("meta", "running", value);
}
