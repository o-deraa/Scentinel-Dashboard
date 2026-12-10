import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sparkline } from "./Sparkline";

describe("Sparkline", () => {
  it("renders a trace for usable points", () => {
    const points = [
      { t_ms: 0, mv: 300 }, { t_ms: 1000, mv: 340 }, { t_ms: 2000, mv: 420 },
    ];
    render(<Sparkline points={points} />);
    const svg = screen.getByRole("img");
    expect(svg).toBeInTheDocument();
    expect(svg.getAttribute("aria-label")).toContain("3 samples");
    expect(svg.querySelector("polyline")).not.toBeNull();
  });

  it("draws the baseline band when provided", () => {
    render(<Sparkline points={[{ t_ms: 0, mv: 300 }, { t_ms: 1, mv: 310 }]}
                     band={{ low: 280, high: 320 }} />);
    expect(screen.getByRole("img").querySelector("rect")).not.toBeNull();
  });

  it("says so when there is not enough data", () => {
    render(<Sparkline points={[{ t_ms: 0, mv: null }, { t_ms: 1, mv: 5 }]} />);
    expect(screen.getByText(/Not enough samples/i)).toBeInTheDocument();
  });

  it("ignores null readings when scaling", () => {
    render(<Sparkline points={[{ t_ms: 0, mv: null }, { t_ms: 1, mv: 100 }, { t_ms: 2, mv: 200 }]} />);
    expect(screen.getByRole("img").getAttribute("aria-label")).toContain("2 samples");
  });
});
