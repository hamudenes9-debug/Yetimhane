import { describe, expect, it, vi } from "vitest";
import type * as THREE from "three";

import { createGame } from "./engine";

/**
 * jsdom'da WebGL yok; motor `rendererFactory` üzerinden sahte renderer alıyor.
 */
function makeFakeRenderer() {
  return {
    domElement: document.createElement("canvas"),
    setPixelRatio: vi.fn(),
    setSize: vi.fn(),
    render: vi.fn(),
    dispose: vi.fn(),
  } as unknown as THREE.WebGLRenderer;
}

function mountPoint() {
  const mount = document.createElement("div");
  document.body.appendChild(mount);
  return mount;
}

describe("createGame", () => {
  it("açılış menüsünü iki seçenekle kurar", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    const buttons = mount.querySelectorAll(".yh-menu-btn");
    expect(buttons).toHaveLength(2);
    expect(mount.querySelector(".yh-menu-title")?.textContent).toBe("YETİMHANE");

    game.dispose();
  });

  it("Bilgisayar seçilince menü kapanır ve HUD açılır", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    mount.querySelector<HTMLButtonElement>('[data-mode="desktop"]')?.click();

    expect(mount.querySelector(".yh-menu")?.classList.contains("yh-hidden")).toBe(true);
    expect(mount.querySelector(".yh-hud")?.classList.contains("yh-hidden")).toBe(false);
    expect(mount.querySelector(".yh-touch")?.classList.contains("yh-hidden")).toBe(true);

    game.dispose();
  });

  it("Mobil seçilince joystick ve dokunmatik katman görünür", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    mount.querySelector<HTMLButtonElement>('[data-mode="mobile"]')?.click();

    expect(mount.querySelector(".yh-touch")?.classList.contains("yh-hidden")).toBe(false);
    expect(mount.querySelector(".yh-stick-knob")).not.toBeNull();

    game.dispose();
  });

  it("anahtar durumunu HUD'da gösterir", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-key-status")?.textContent).toContain("Anahtar yok");

    game.dispose();
  });

  it("dispose her şeyi temizler", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    game.dispose();

    expect(mount.children).toHaveLength(0);
  });

  it("WebGL yoksa açıklayıcı mesaj gösterir", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: () => null });

    expect(mount.querySelector(".yh-menu-error")?.textContent).toContain("WebGL");

    game.dispose();
  });
});

describe("aşama sistemi", () => {
  it("HUD'da 15 aşamadan birini gösterir", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toMatch(/AŞAMA \d+ \/ 15/);

    game.dispose();
  });

  it("ilerlemeyi localStorage'da tutar", () => {
    window.localStorage.setItem("yetimhane:level", "7");

    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toContain("7");

    game.dispose();
    window.localStorage.clear();
  });
});

describe("tüm aşamalar kurulabilir", () => {
  it.each(Array.from({ length: 15 }, (_, i) => i + 1))("aşama %i sahneye kurulur", (level) => {
    window.localStorage.setItem("yetimhane:level", String(level));

    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toContain(`AŞAMA ${level} / 15`);
    expect(mount.querySelector("canvas")).not.toBeNull();

    game.dispose();
    window.localStorage.clear();
  });
});
