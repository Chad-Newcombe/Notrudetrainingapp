// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { expect, it } from "vitest";
import { CoachStage } from "@/components/coach/CoachStage";
import { COACH_PRESETS } from "@/lib/coaches/presets";

it("selects the coach animation and provides a still image for reduced motion", () => {
  for (const coach of COACH_PRESETS) {
    const { container, unmount } = render(createElement(CoachStage, { coachId: coach.id, label: "Your coach", title: coach.name, replying: coach.id === "riff" }));
    expect(screen.getByRole("heading", { name: coach.name })).toBeInTheDocument();
    const mark = container.querySelector(".coach-mark") as HTMLElement;
    expect(mark).toHaveAttribute("data-coach", coach.id);
    const source = mark.querySelector("source");
    const base = `/coaches/${coach.id}`;
    expect(source).toHaveAttribute("media", "(prefers-reduced-motion: no-preference)");
    expect(source).toHaveAttribute("srcset", `${base}-${coach.id === "riff" ? "reply" : "idle"}.webp`);
    expect(mark.querySelector("img")).toHaveAttribute("src", `${base}.webp`);
    expect(mark.hasAttribute("data-replying")).toBe(coach.id === "riff");
    expect(container.querySelector("model-viewer")).toBeNull();
    expect(screen.queryByText("Drag to rotate")).toBeNull();
    unmount();
  }
});
