import { describe, expect, it, vi } from "vitest";
import type * as THREE from "three";

import { TOTAL_LEVELS } from "./levels";
import { createGame } from "./engine";

/** jsdom'da WebGL yok; motor `rendererFactory` üzerinden sahte renderer alıyor. */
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

  it("görev sayacını gösterir", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    // 1. aşamanın görevi dosya toplamak.
    expect(mount.querySelector(".yh-objective")?.textContent).toMatch(/DOSYA 0 \/ \d/);

    game.dispose();
  });

  it("dayanıklılık barı vardır ve doluyken başlar", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    const stamina = mount.querySelector<HTMLDivElement>(".yh-stamina");
    const fill = mount.querySelector<HTMLDivElement>(".yh-stamina-fill");
    expect(stamina).not.toBeNull();
    expect(stamina?.classList.contains("yh-hidden")).toBe(true);
    expect(fill?.style.width).toBe("100%");

    game.dispose();
  });

  it("oyun başlayınca bar görünür, mobilde joystick'in üstüne taşınır", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });
    mount.querySelector<HTMLButtonElement>('[data-mode="mobile"]')?.click();

    const stamina = mount.querySelector(".yh-stamina");
    expect(stamina?.classList.contains("yh-hidden")).toBe(false);
    expect(stamina?.classList.contains("yh-stamina-mobile")).toBe(true);

    game.dispose();
  });

  it("her aşamada görev etiketi değişir", () => {
    const labels = new Set<string>();
    for (const level of [1, 2, 3, 4]) {
      window.localStorage.setItem("yetimhane:level", String(level));
      const mount = mountPoint();
      const game = createGame({ mount, rendererFactory: makeFakeRenderer });
      labels.add(mount.querySelector(".yh-objective")?.textContent ?? "");
      game.dispose();
    }
    window.localStorage.clear();
    expect(labels.size).toBeGreaterThanOrEqual(3);
  });

  it("aşama sonu ekranı yok: geçiş perdesi ve sokak notu var", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    // "AŞAMA BİTTİ" ekranı kaldırıldı; aşamalar arası geçiş perdeyle yapılıyor.
    expect(mount.querySelector(".yh-win")).toBeNull();
    expect(mount.querySelector(".yh-fade")).not.toBeNull();
    expect(mount.querySelector(".yh-progress")).not.toBeNull();
    expect(mount.querySelector(".yh-street-note")?.classList.contains("yh-hidden")).toBe(true);

    game.dispose();
  });

  it("hedef arama çubuğu başlangıçta gizli", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    const progress = mount.querySelector<HTMLDivElement>(".yh-progress");
    expect(progress?.hidden).toBe(true);
    expect(mount.querySelector<HTMLDivElement>(".yh-progress-fill")?.style.width).toBe("0%");

    game.dispose();
  });

  it("şüphe barı vardır ve oyun başlayınca görünür", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    const suspicion = mount.querySelector<HTMLDivElement>(".yh-suspicion");
    expect(suspicion).not.toBeNull();
    expect(suspicion?.classList.contains("yh-hidden")).toBe(true);
    expect(mount.querySelector<HTMLDivElement>(".yh-suspicion-fill")?.style.width).toBe("0%");

    mount.querySelector<HTMLButtonElement>('[data-mode="desktop"]')?.click();
    expect(suspicion?.classList.contains("yh-hidden")).toBe(false);

    game.dispose();
  });

  it("açılışta jenerik gösterir, Başla ile menüye geçer", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    const credits = mount.querySelector<HTMLDivElement>(".yh-credits");
    expect(credits).not.toBeNull();
    expect(credits?.classList.contains("yh-hidden")).toBe(false);
    expect(mount.querySelector(".yh-menu")?.classList.contains("yh-hidden")).toBe(true);

    const text = credits?.textContent ?? "";
    for (const name of [
      "Yapımcılar",
      "Enes Talha",
      "Hamza Güney",
      "Osman İlhan",
      "Ömer Yusuf",
      "Tasarım",
      "Ek Fikirler",
    ]) {
      expect(text).toContain(name);
    }

    mount.querySelector<HTMLButtonElement>(".yh-credits-go")?.click();

    expect(credits?.classList.contains("yh-hidden")).toBe(true);
    expect(mount.querySelector(".yh-menu")?.classList.contains("yh-hidden")).toBe(false);

    game.dispose();
  });

  it("menüden jenerik tekrar açılabiliyor", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    mount.querySelector<HTMLButtonElement>(".yh-credits-go")?.click();
    mount.querySelector<HTMLButtonElement>(".yh-menu-credits")?.click();

    expect(mount.querySelector(".yh-credits")?.classList.contains("yh-hidden")).toBe(false);

    game.dispose();
  });

  it("şüphe barının yüzdesi yazılı olarak da görünüyor", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-suspicion-label")?.textContent).toBe("ŞÜPHE");

    game.dispose();
  });

  it("sokak finali için saklanma ve bitiş ekranı hazır", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-end")?.classList.contains("yh-hidden")).toBe(true);
    expect(mount.querySelector(".yh-end-title")?.textContent).toBe("SAKLANDIN");
    expect(mount.querySelector(".yh-street-note")?.textContent).toContain("Güvenlik");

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
  it("HUD'da 20 aşamadan birini gösterir", () => {
    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toMatch(/AŞAMA \d+ \/ 20/);

    game.dispose();
  });

  it("ilerlemeyi localStorage'dan okur", () => {
    window.localStorage.setItem("yetimhane:level", "13");

    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toContain("AŞAMA 13 / 20");

    game.dispose();
    window.localStorage.clear();
  });

  it.each([1, 7, 12, 16, TOTAL_LEVELS])("aşama %i sahneye kurulur", (level) => {
    window.localStorage.setItem("yetimhane:level", String(level));

    const mount = mountPoint();
    const game = createGame({ mount, rendererFactory: makeFakeRenderer });

    expect(mount.querySelector(".yh-level")?.textContent).toContain(`AŞAMA ${level} / 20`);
    expect(mount.querySelector("canvas")).not.toBeNull();

    game.dispose();
    window.localStorage.clear();
  });
});
