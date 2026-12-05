// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { describe, expect, it } from "vitest";
import { Button, type ButtonProps } from "@/components/ui/Button";

describe("Button", () => {
  it("is the colored system key for the main action and a light key for the rest", () => {
    const primaryProps: ButtonProps = { children: "Start workout" };
    const secondaryProps: ButtonProps = { variant: "ghost", children: "Not now" };
    render(
      createElement(
        "div",
        null,
        createElement(Button, primaryProps),
        createElement(Button, secondaryProps),
      ),
    );

    const primary = screen.getByRole("button", { name: "Start workout" });
    const secondary = screen.getByRole("button", { name: "Not now" });

    expect(primary.className).toContain("te-key");
    expect(primary.className).toContain("te-key-pop");
    expect(secondary.className).toContain("te-key-light");
    expect(primary.tagName).toBe("BUTTON");
  });
});
