import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Hero } from "./hero";

describe("Hero", () => {
  it("states the Mars Bank headline", () => {
    render(<Hero />);

    expect(
      screen.getByRole("heading", { level: 1, name: "The only bank on Mars" }),
    ).toBeInTheDocument();
  });
});
