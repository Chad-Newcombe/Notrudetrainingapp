import { describe, expect, it } from "vitest";
import { raceCountdown } from "@/lib/dates";

describe("raceCountdown", () => {
  const now = new Date("2026-12-05T20:00:00");
  it("counts whole weeks for far races", () => expect(raceCountdown("2027-04-18", now)).toBe("19 weeks out"));
  it("counts days inside two weeks", () => expect(raceCountdown("2026-12-06", now)).toBe("1 day out"));
  it("says race day and passed", () => {
    expect(raceCountdown("2026-12-05", now)).toBe("race day");
    expect(raceCountdown("2026-11-30", now)).toBe("race day passed");
  });
});
