// @vitest-environment jsdom
import "fake-indexeddb/auto";
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AiConsent } from "@/components/coach/AiConsent";
import { clearAll, getProfile, saveProfile } from "@/lib/store";
import { setStorageAccount } from "@/lib/store/storage";
import type { UserProfile } from "@/lib/types";

const profile: UserProfile = { goalText: "Run more", tone: "gentle", cadence: "brief", motivation: "process_focus", channels: ["in_app"], trackWeight: false, coachId: "river", createdAt: "2026-12-01T00:00:00.000Z" };
const chat = () => render(createElement(AiConsent, null, createElement("p", null, "Coach chat")));

beforeEach(async () => { setStorageAccount(null); await clearAll(); vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("no network"))); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("AI permission before the coach", () => {
  it("holds the chat back until they allow it, then remembers the yes", async () => {
    await saveProfile(profile);
    chat();
    fireEvent.click(await screen.findByRole("button", { name: "Allow and continue" }));
    expect(await screen.findByText("Coach chat")).toBeInTheDocument();
    expect((await getProfile())?.aiConsentAt).toBeTruthy();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("goes straight to the chat once they've said yes", async () => {
    await saveProfile({ ...profile, aiConsentAt: "2026-12-02T00:00:00.000Z" });
    chat();
    expect(await screen.findByText("Coach chat")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Allow and continue" })).not.toBeInTheDocument();
  });
});
