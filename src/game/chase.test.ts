import { describe, expect, it } from "vitest";

import {
  CATCH_DISTANCE,
  CHASER_DELAY,
  CHASER_SPEED,
  HIDE_DISTANCE,
  buildChaserMesh,
  chaserCaught,
  createChaser,
  hidingSpotNear,
  stepChaser,
  type HidingSpot,
} from "./chase";

const BOUNDS = { minX: -16, maxX: 16, minZ: -58, maxZ: 6.6 };

describe("sokak güvenliği", () => {
  it("başta seni fark etmiyor (nefes payı)", () => {
    const chaser = createChaser({ x: 0, z: 7 });
    let hunting = false;

    for (let i = 0; i < 60 * (CHASER_DELAY - 0.5); i++) {
      hunting = stepChaser(chaser, { x: 0, z: -20 }, 1 / 60, BOUNDS).hunting || hunting;
    }

    expect(hunting).toBe(false);
    expect(chaser.z).toBeCloseTo(7, 5);
  });

  it("bir süre sonra oyuncuya doğru geliyor", () => {
    const chaser = createChaser({ x: 0, z: 7 });
    const player = { x: 0, z: -20 };

    for (let i = 0; i < 60 * 6; i++) stepChaser(chaser, player, 1 / 60, BOUNDS);

    expect(chaser.z).toBeLessThan(7);
    expect(chaser.z).toBeGreaterThan(player.z);
  });

  it("oyuncudan hızlı ama koşandan yavaş", () => {
    expect(CHASER_SPEED).toBeGreaterThan(2.4); // yürüme
    expect(CHASER_SPEED).toBeLessThan(4.6); // koşma
  });

  it("yetişince yakalıyor", () => {
    const chaser = createChaser({ x: 0, z: 0 });
    chaser.delay = 0;

    expect(chaserCaught(chaser, { x: 0, z: 0.5 })).toBe(true);
    expect(chaserCaught(chaser, { x: 0, z: CATCH_DISTANCE + 1 })).toBe(false);
  });

  it("nefes payı bitmeden yakalamıyor", () => {
    const chaser = createChaser({ x: 0, z: 0 });
    expect(chaserCaught(chaser, { x: 0, z: 0.2 })).toBe(false);
  });

  it("sınırların dışına çıkmıyor", () => {
    const chaser = createChaser({ x: 15.8, z: 6 });
    chaser.delay = 0;

    for (let i = 0; i < 600; i++) stepChaser(chaser, { x: 40, z: 40 }, 1 / 60, BOUNDS);

    expect(chaser.x).toBeLessThanOrEqual(BOUNDS.maxX);
    expect(chaser.z).toBeLessThanOrEqual(BOUNDS.maxZ);
  });

  it("gökten düşmüyor: NaN yok", () => {
    const chaser = createChaser({ x: 1, z: 2 });
    chaser.delay = 0;
    for (let i = 0; i < 200; i++) stepChaser(chaser, { x: 1, z: 2 }, 1 / 60, BOUNDS);
    expect(Number.isFinite(chaser.x)).toBe(true);
    expect(Number.isFinite(chaser.z)).toBe(true);
  });
});

describe("binaya saklanma", () => {
  const spots: HidingSpot[] = [
    { x: 16.1, z: -10, side: 1, id: 1 },
    { x: -16.1, z: -24, side: -1, id: 2 },
  ];

  it("kapının önünde sığınak buluyor", () => {
    const spot = hidingSpotNear(spots, { x: 15.6, z: -10.4 });
    expect(spot?.id).toBe(1);
  });

  it("uzaktayken sığınak yok", () => {
    expect(hidingSpotNear(spots, { x: 0, z: -10 })).toBeNull();
    expect(hidingSpotNear(spots, { x: 15.6, z: -10 + HIDE_DISTANCE + 1 })).toBeNull();
  });

  it("en yakın kapıyı seçiyor", () => {
    const spot = hidingSpotNear(spots, { x: -15.4, z: -24.2 });
    expect(spot?.id).toBe(2);
  });

  it("güvenlik modeli ışıklı ve bedenli", () => {
    const mesh = buildChaserMesh();
    expect(mesh.children.length).toBeGreaterThan(6);

    let lights = 0;
    mesh.traverse((child) => {
      if (child.type === "SpotLight") lights += 1;
    });
    expect(lights).toBe(1);
  });
});
