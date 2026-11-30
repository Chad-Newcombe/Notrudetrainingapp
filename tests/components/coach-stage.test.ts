// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { expect, it } from "vitest";
import { CoachStage } from "@/components/coach/CoachStage";
import { COACH_PRESETS } from "@/lib/coaches/presets";

it("shows each coach as its own flat mark with no 3D viewer or drag hint", () => {
  for (const coach of COACH_PRESETS) {
    const { container, unmount } = render(createElement(CoachStage, { coachId: coach.id, label: "Your coach", title: coach.name, replying: coach.id === "riff" }));
    expect(screen.getByRole("heading", { name: coach.name })).toBeInTheDocument();
    const mark = container.querySelector(".coach-mark") as SVGElement;
    expect(mark).toHaveAttribute("data-coach", coach.id);
    expect(mark.querySelector(".coach-mark-shape")?.innerHTML).toContain(coach.accent);
    expect(mark.hasAttribute("data-replying")).toBe(coach.id === "riff");
    expect(container.querySelector("model-viewer")).toBeNull();
    expect(screen.queryByText("Drag to rotate")).toBeNull();
    unmount();
  }
});
