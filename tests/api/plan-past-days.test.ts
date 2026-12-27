import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/lib/ai/access", () => ({ aiAccessDenied: async () => null }));
vi.mock("@/lib/ai/model", () => ({ getModel: () => ({}), localGenerationOptions: () => ({}) }));
const generateText = vi.hoisted(() => vi.fn());
vi.mock("ai", () => ({ generateText, Output: { object: () => ({}) } }));

import { POST } from "@/app/api/plan/route";
import type { TrainingPlan } from "@/lib/types";

const session = (dayIndex: number, title: string) => ({ dayIndex, title, rationale: "r", intensity: "easy" as const, steps: [{ name: "Run", detail: "d", durationMin: 30 }] });
// A Pacific phone's Monday midnight; the server works in UTC.
const currentPlan: TrainingPlan = {
  id: "p", weekStartIso: "2026-12-21T08:00:00.000Z", generatedFromGoal: "Run",
  sessions: [{ id: "missed", ...session(0, "Missed run") }, { id: "done", ...session(1, "Logged run") }, { id: "next", ...session(5, "Long run") }],
};
const logs = [{ id: "l", sessionId: "done", status: "completed", completedAt: "2026-12-22T17:00:00.000Z" }];

beforeEach(() => { vi.useFakeTimers({ now: new Date("2026-12-24T18:00:00.000Z"), toFake: ["Date"] }); });
afterEach(() => { vi.useRealTimers(); });

it("rewrites only today onward and keeps earlier days and logged runs as they were", async () => {
  generateText.mockResolvedValue({ output: { sessions: [session(0, "New Monday"), session(2, "New Wednesday"), session(3, "New Thursday"), session(6, "New Sunday")] } });
  const res = await POST(new Request("http://x/api/plan", { method: "POST", body: JSON.stringify({
    profile: { goalText: "Run", coachId: "river" }, currentPlan, logs, today: 3, weekStartIso: currentPlan.weekStartIso,
    conversation: [{ role: "user", content: "give me a new plan" }],
  }) }));
  const { plan } = await res.json() as { plan: TrainingPlan };
  expect(plan.sessions.map((s) => [s.dayIndex, s.title])).toEqual([[0, "Missed run"], [1, "Logged run"], [3, "New Thursday"], [6, "New Sunday"]]);
  expect(plan.weekStartIso).toBe(currentPlan.weekStartIso);
  expect(generateText.mock.calls[0][0].prompt).toContain('"today":"Thursday"');
});
