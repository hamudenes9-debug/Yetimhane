import { describe, expect, it } from "vitest";
import * as THREE from "three";

import {
  GUARD_HALF_FOV,
  GUARD_VISION_RANGE,
  SUSPICION_RISE,
  buildGuardMesh,
  createGuardState,
  guardSeesPlayer,
  patrolFor,
  stepGuard,
  stepSuspicion,
  type GuardState,
} from "./guard";
import { TOTAL_LEVELS, makeLevel } from "./levels";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

function guardAt(x: number, z: number, yaw: number): GuardState {
  return { x, z, yaw, direction: -1 };
}

describe("nöbetçi görüşü", () => {
  const level = makeLevel(1);

  it("önündeki oyuncuyu görür", () => {
    const guard = guardAt(0, 0, 0); // -z yönüne bakıyor
    expect(guardSeesPlayer(guard, { x: 0, z: -5 }, level)).toBe(true);
    expect(guardSeesPlayer(guard, { x: 1.2, z: -4 }, level)).toBe(true);
  });

  it("arkasındaki oyuncuyu görmez", () => {
    const guard = guardAt(0, 0, 0);
    expect(guardSeesPlayer(guard, { x: 0, z: 5 }, level)).toBe(false);
  });

  it("görüş konisinin dışını görmez", () => {
    const guard = guardAt(0, 0, 0);
    const distance = 4;
    // Koninin hemen dışında yan taraf
    const angle = GUARD_HALF_FOV + 0.25;
    const side = { x: Math.sin(angle) * distance, z: -Math.cos(angle) * distance };
    expect(guardSeesPlayer(guard, side, level)).toBe(false);
  });

  it("menzil dışını görmez", () => {
    const guard = guardAt(0, 0, 0);
    expect(guardSeesPlayer(guard, { x: 0, z: -(GUARD_VISION_RANGE + 2) }, level)).toBe(false);
    expect(guardSeesPlayer(guard, { x: 0, z: -(GUARD_VISION_RANGE - 2) }, level)).toBe(true);
  });

  it("ışıklar kapalıyken daha az görür", () => {
    const guard = guardAt(0, 0, 0);
    const far = { x: 0, z: -(GUARD_VISION_RANGE * 0.8) };
    expect(guardSeesPlayer(guard, far, level, 1)).toBe(true);
    expect(guardSeesPlayer(guard, far, level, 0.55)).toBe(false);
  });

  it("duvarların arkasını (odaları) görmez", () => {
    for (const index of ALL) {
      const config = makeLevel(index);
      const guard = guardAt(0, config.minZ + 4, 0);

      for (const room of config.rooms) {
        const inside = {
          x: room.side * (config.halfWidth + room.width / 2),
          z: room.z,
        };
        expect(
          guardSeesPlayer(guard, inside, config),
          `aşama ${index}: odadaki oyuncu görülmemeli`,
        ).toBe(false);
      }
    }
  });
});

describe("devriye", () => {
  it("koridorun içinde gidip gelir", () => {
    const level = makeLevel(1);
    const patrol = patrolFor(level);
    const guard = createGuardState(level);

    const seen: number[] = [];
    for (let t = 0; t < 400; t++) {
      stepGuard(guard, patrol, 0.1);
      seen.push(guard.z);
      expect(guard.z).toBeGreaterThanOrEqual(patrol.minZ - 0.001);
      expect(guard.z).toBeLessThanOrEqual(patrol.maxZ + 0.001);
    }

    // En az bir kez yön değiştirmiş olmalı
    expect(Math.min(...seen)).toBeLessThan(patrol.minZ + 1.5);
    expect(Math.max(...seen)).toBeGreaterThan(patrol.maxZ - 1.5);
  });

  it("yön değişince bakışı da döner", () => {
    const level = makeLevel(1);
    const patrol = patrolFor(level);
    const guard = createGuardState(level);

    for (let t = 0; t < 600; t++) stepGuard(guard, patrol, 0.1);

    const yaw = guard.yaw;
    expect(yaw === 0 || Math.abs(yaw - Math.PI) < 1e-6).toBe(true);
  });

  it("oyuncunun karşı ucunda başlar", () => {
    for (const index of ALL) {
      const level = makeLevel(index);
      const guard = createGuardState(level);
      const distance = Math.abs(guard.z - level.spawn.z);
      expect(distance).toBeGreaterThan(8);
    }
  });
});

describe("şüphe", () => {
  it("görülünce dolar", () => {
    let value = 0;
    let elapsed = 0;
    while (value < 1 && elapsed < 10) {
      value = stepSuspicion(value, true, 0.05);
      elapsed += 0.05;
    }
    expect(value).toBe(1);
    // Yaklaşık 1 / SUSPICION_RISE saniyede dolar
    expect(elapsed).toBeCloseTo(1 / SUSPICION_RISE, 1);
  });

  it("görülmeyince boşalır", () => {
    let value = 1;
    for (let t = 0; t < 100; t++) value = stepSuspicion(value, false, 0.05);
    expect(value).toBe(0);
  });

  it("0–1 arasında kalır", () => {
    let value = 0;
    for (let t = 0; t < 500; t++) {
      value = stepSuspicion(value, t % 2 === 0, 0.1);
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});

describe("nöbetçi modeli", () => {
  it("gövde, kafa ve el feneri ışığı içerir", () => {
    const mesh = buildGuardMesh();

    let meshes = 0;
    mesh.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes += 1;
    });
    expect(meshes).toBeGreaterThanOrEqual(8);

    const lights: THREE.SpotLight[] = [];
    mesh.traverse((child) => {
      if (child instanceof THREE.SpotLight) lights.push(child);
    });
    expect(lights).toHaveLength(1);
  });
});
