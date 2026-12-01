import { describe, expect, it } from "vitest";
import { firstReadEmail, noteEmail, weeklyEmail } from "@/lib/email/render";
import { checkInReply, signals } from "@/lib/running/loop";
import { buildRunningWeek } from "@/lib/running/plan-engine";
import { sampleRuns } from "@/lib/running/sample";
import type { RunningRecord } from "@/lib/running/types";

const now = new Date(2026, 10, 29, 18); // Sunday evening
const record: RunningRecord = { runs: sampleRuns(now), syncedAt: now.toISOString(), goal: "consistency" };
const base = "https://notrude.vercel.app";

describe("emails", () => {
  it("writes the first read like the design: finding first, sections with confidence, one button", () => {
    const email = firstReadEmail(record, base, now);
    expect(email.subject).toBe("Your first read");
    expect(email.html).toContain("Here&#39;s what 8 weeks of your running says.".replace("&#39;", "'"));
    for (const part of ["How much you run", "When you run", "Your easy pace", "Long runs: heart rate", "Solid", "Open your week", `${base}/today`, "not a medical assessment", "Email settings", "Delete my data"]) expect(email.html).toContain(part);
    expect(email.text).toContain("We read 23 runs from Apple Health");
  });

  it("sums the week against the plan for the Sunday catch-up", () => {
    const plan = buildRunningWeek(record.runs, "consistency", now);
    const email = weeklyEmail(record, plan, [], base, now);
    expect(email.subject).toBe("Your week");
    expect(email.html).toContain("0 of 3 runs");
    expect(email.html).toContain("A lighter week. Weeks like that count too.");
  });

  it("puts a pro-level signal in its own note", () => {
    const plan = buildRunningWeek(record.runs, "race", new Date(2026, 10, 23, 8));
    const checkins = [{ id: "a", createdAt: new Date(2026, 10, 20).toISOString(), feel: "sore" as const, bodyPart: "calf" as const }, { id: "b", createdAt: new Date(2026, 10, 23).toISOString(), feel: "sore" as const, bodyPart: "calf" as const }];
    const pro = signals({ ...record, checkins }, plan, [], new Date(2026, 10, 23, 9)).find((s) => s.level === "pro")!;
    const email = noteEmail(pro, base);
    expect(email.subject).toBe("Worth a pro's eye");
    expect(email.html).toContain("Your calf has come up twice this month.");
    expect(checkInReply({ feel: "busy" }, plan, [])).toBeTruthy();
  });

  it("escapes anything that ends up in the HTML", () => {
    const email = noteEmail({ id: "x", level: "watch", text: "<script>alert(1)</script>", actions: [] }, base);
    expect(email.html).not.toContain("<script>alert");
    expect(email.html).toContain("&lt;script&gt;");
  });
});
