import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// WebGL jsdom'da çalışmaz; tuvali taklit edip sayfa iskeletini test ediyoruz.
vi.mock("@/components/game/GameCanvas", () => ({
  default: () => <div data-testid="game-canvas" />,
}));

import Home from "./page";

describe("Ana sayfa", () => {
  it("oyun adını birinci seviye başlık olarak basar", () => {
    render(<Home />);

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Yetimhane");
  });

  it("oyun tuvalini yerleştirir", () => {
    render(<Home />);

    expect(screen.getByTestId("game-canvas")).toBeInTheDocument();
  });
});
