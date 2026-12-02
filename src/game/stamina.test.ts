import { describe, expect, it } from "vitest";

import {
  STAMINA_DRAIN_SECONDS,
  STAMINA_REFILL_SECONDS,
  createStamina,
  stepStamina,
} from "./stamina";

describe("dayanıklılık", () => {
  it("dolu başlar ve koşmaya izin verir", () => {
    const stamina = createStamina();
    expect(stamina.value).toBe(1);
    expect(stepStamina(stamina, 0.016, true)).toBe(true);
    expect(stamina.value).toBeLessThan(1);
  });

  it("koşarken bar tükeniyor", () => {
    const stamina = createStamina();
    for (let t = 0; t < STAMINA_DRAIN_SECONDS / 0.05; t++) stepStamina(stamina, 0.05, true);
    expect(stamina.value).toBe(0);
    expect(stamina.exhausted).toBe(true);
  });

  it("bar 2,5 saniyede doluyor", () => {
    const stamina = createStamina();
    stamina.value = 0;
    stamina.exhausted = true;

    let elapsed = 0;
    while (stamina.value < 1 && elapsed < 10) {
      stepStamina(stamina, 0.01, false);
      elapsed += 0.01;
    }

    expect(stamina.value).toBe(1);
    expect(elapsed).toBeGreaterThanOrEqual(STAMINA_REFILL_SECONDS - 0.05);
    expect(elapsed).toBeLessThanOrEqual(STAMINA_REFILL_SECONDS + 0.1);
  });

  it("tükenince hemen koşmaya başlayamaz, eşiğe kadar dinlenmeli", () => {
    const stamina = createStamina();
    stamina.value = 0;
    stamina.exhausted = true;

    expect(stepStamina(stamina, 0.1, true)).toBe(false);
    // Eşiğin altındayken hâlâ koşamaz
    expect(stamina.value).toBeLessThan(0.25);
    expect(stepStamina(stamina, 0.1, true)).toBe(false);

    // Yeterince dinlen
    for (let t = 0; t < 6; t++) stepStamina(stamina, 0.1, false);
    expect(stamina.exhausted).toBe(false);
    expect(stepStamina(stamina, 0.05, true)).toBe(true);
  });

  it("değer her zaman 0–1 arasında kalır", () => {
    const stamina = createStamina();

    for (let t = 0; t < 200; t++) {
      stepStamina(stamina, 0.1, t % 2 === 0);
      expect(stamina.value).toBeGreaterThanOrEqual(0);
      expect(stamina.value).toBeLessThanOrEqual(1);
    }

    for (let t = 0; t < 200; t++) stepStamina(stamina, 0.1, false);
    expect(stamina.value).toBe(1);
  });
});
