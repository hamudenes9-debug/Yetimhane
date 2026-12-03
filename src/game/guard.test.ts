import { describe, expect, it } from "vitest";
import * as THREE from "three";

import {
  GUARD_HALF_FOV,
  GUARD_VISION_RANGE,
  SUSPICION_RISE,
  THEFT_SUSPICION,
  THEFT_SUSPICION_CAP,
  addSuspicion,
  buildGuardMesh,
  createGuardState,
  guardSeesPlayer,
  patrolFor,
  stepGuard,
  stepSuspicion,
  type GuardState,
} from "./guard";
import { TOTAL_LEVELS, makeLevel } from "./levels";
import { regionAt } from "./nav";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

function guardAt(x: number, z: number, yaw: number): GuardState {
  return { x, z, yaw, waypoint: 0, waitTimer: 0, roomId: null };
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
    const justInside = GUARD_HALF_FOV - 0.05;
    const justOutside = GUARD_HALF_FOV + 0.05;

    // Koni yarı açısı: ileri yön (-z) ile açı yapan nokta.
    expect(
      guardSeesPlayer(
        guard,
        { x: Math.sin(justInside) * distance, z: -Math.cos(justInside) * distance },
        level,
      ),
    ).toBe(true);

    expect(
      guardSeesPlayer(
        guard,
        { x: Math.sin(justOutside) * distance, z: -Math.cos(justOutside) * distance },
        level,
      ),
    ).toBe(false);
  });

  it("menzil dışını görmez", () => {
    const guard = guardAt(0, 4, 0);
    expect(guardSeesPlayer(guard, { x: 0, z: 4 - (GUARD_VISION_RANGE - 0.5) }, level)).toBe(true);
    expect(guardSeesPlayer(guard, { x: 0, z: 4 - (GUARD_VISION_RANGE + 1) }, level)).toBe(false);
  });

  it("karanlıkta daha az görür", () => {
    const guard = guardAt(0, 4, 0);
    const far = { x: 0, z: 4 - (GUARD_VISION_RANGE - 1) };
    expect(guardSeesPlayer(guard, far, level, 1)).toBe(true);
    expect(guardSeesPlayer(guard, far, level, 0.55)).toBe(false);
  });

  it("koridordaki nöbetçi odanın içindeki oyuncuyu görmez (duvar)", () => {
    const config = makeLevel(1);
    const room = config.rooms[0]!;
    const guard = guardAt(0, room.z, 0);

    // Oyuncu odanın içinde.
    const player = { x: room.side * (config.halfWidth + 1.2), z: room.z };
    expect(regionAt(config, player.x, player.z)).toBe(`room-${room.id}`);
    expect(guardSeesPlayer(guard, player, config)).toBe(false);
  });

  it("odaya giren nöbetçi o odadaki oyuncuyu görür", () => {
    const config = makeLevel(1);
    const room = config.rooms[0]!;
    const guard = guardAt(
      room.side * (config.halfWidth + 1.0),
      room.z,
      room.side > 0 ? -Math.PI / 2 : Math.PI / 2,
    );

    const player = { x: room.side * (config.halfWidth + room.width - 0.6), z: room.z };
    expect(regionAt(config, player.x, player.z)).toBe(`room-${room.id}`);
    expect(guardSeesPlayer(guard, player, config)).toBe(true);
  });

  it("koridordaki oyuncuyu her aşamada görebilir", () => {
    for (const index of ALL) {
      const config = makeLevel(index);
      const guard = guardAt(0, config.maxZ - 4, 0);
      const player = { x: 0, z: config.maxZ - 8 };
      expect(regionAt(config, player.x, player.z)).toBe("corridor");
      expect(guardSeesPlayer(guard, player, config)).toBe(true);
    }
  });
});

describe("nöbetçi devriyesi", () => {
  it("her aşamada odalara giriyor", () => {
    for (const index of ALL) {
      const config = makeLevel(index);
      const patrol = patrolFor(config);
      const roomPoints = patrol.route.filter((point) => point.roomId !== null);

      expect(roomPoints.length).toBe(config.rooms.length);

      for (const room of config.rooms) {
        const point = roomPoints.find((entry) => entry.roomId === room.id);
        expect(point).toBeDefined();
        expect(regionAt(config, point!.x, point!.z)).toBe(`room-${room.id}`);
      }
    }
  });

  it("rota koridorda başlar ve biter", () => {
    const config = makeLevel(4);
    const route = patrolFor(config).route;
    expect(regionAt(config, route[0]!.x, route[0]!.z)).toBe("corridor");
    expect(regionAt(config, route[route.length - 1]!.x, route[route.length - 1]!.z)).toBe(
      "corridor",
    );
  });

  it("oyuncunun karşı ucunda başlar", () => {
    for (const index of ALL) {
      const config = makeLevel(index);
      const guard = createGuardState(config);
      const distance = Math.hypot(guard.x - config.spawn.x, guard.z - config.spawn.z);
      expect(distance).toBeGreaterThan(6);
    }
  });

  it("yürürken rotadaki noktaya yaklaşır", () => {
    const config = makeLevel(2);
    const patrol = patrolFor(config);
    const guard = createGuardState(config, patrol);
    const before = { x: guard.x, z: guard.z };

    for (let i = 0; i < 60; i++) stepGuard(guard, patrol, 1 / 60);

    const target = patrol.route[guard.waypoint % patrol.route.length]!;
    const beforeDistance = Math.hypot(before.x - target.x, before.z - target.z);
    const afterDistance = Math.hypot(guard.x - target.x, guard.z - target.z);
    expect(afterDistance).toBeLessThan(beforeDistance);
  });

  it("devriye sırasında gerçekten odaya giriyor", () => {
    const config = makeLevel(3);
    const patrol = patrolFor(config);
    const guard = createGuardState(config, patrol);

    let visitedRoom = false;
    for (let frame = 0; frame < 60 * 120 && !visitedRoom; frame++) {
      stepGuard(guard, patrol, 1 / 60);
      const region = regionAt(config, guard.x, guard.z);
      if (region && region !== "corridor") visitedRoom = true;
    }

    expect(visitedRoom).toBe(true);
  });

  it("yaw her zaman hareket yönüne bakar", () => {
    const config = makeLevel(5);
    const patrol = patrolFor(config);
    const guard = createGuardState(config, patrol);

    let checked = 0;
    for (let frame = 0; frame < 200; frame++) {
      const before = { x: guard.x, z: guard.z };
      stepGuard(guard, patrol, 1 / 30);
      const dx = guard.x - before.x;
      const dz = guard.z - before.z;
      if (Math.hypot(dx, dz) < 1e-4) continue;

      const forward = { x: -Math.sin(guard.yaw), z: -Math.cos(guard.yaw) };
      const dot = (dx * forward.x + dz * forward.z) / Math.hypot(dx, dz);
      expect(dot).toBeGreaterThan(0.99);
      checked++;
    }

    expect(checked).toBeGreaterThan(10);
  });
});

describe("şüphe", () => {
  it("görülünce dolar, görülmeyince iner", () => {
    let value = 0;
    for (let i = 0; i < 60; i++) value = stepSuspicion(value, true, 1 / 60);
    expect(value).toBeCloseTo(SUSPICION_RISE, 1);

    for (let i = 0; i < 60; i++) value = stepSuspicion(value, false, 1 / 60);
    expect(value).toBeLessThan(SUSPICION_RISE);
  });

  it("0–1 aralığından çıkmaz", () => {
    expect(stepSuspicion(0.99, true, 10)).toBe(1);
    expect(stepSuspicion(0.01, false, 10)).toBe(0);
  });

  it("çalınca şüphe anında sıçrıyor", () => {
    const after = addSuspicion(0);
    expect(after).toBeCloseTo(THEFT_SUSPICION, 5);
    expect(after).toBeGreaterThan(0.25);
  });

  it("hırsızlık tek başına barı doldurmuyor", () => {
    let value = 0;
    for (let i = 0; i < 10; i++) value = addSuspicion(value);
    expect(value).toBeLessThan(1);
    expect(value).toBeCloseTo(THEFT_SUSPICION_CAP, 5);
  });

  it("çalmak şüpheyi asla azaltmıyor", () => {
    expect(addSuspicion(0.95)).toBeGreaterThanOrEqual(0.95);
    expect(addSuspicion(1)).toBe(1);
  });

  it("görülürken çalmak barı doldurabiliyor", () => {
    let value = addSuspicion(0.8);
    for (let i = 0; i < 30; i++) value = stepSuspicion(value, true, 1 / 60);
    expect(value >= 1).toBe(true);
  });
});

describe("nöbetçi modeli", () => {
  it("mesh ve fener ışığı üretiyor", () => {
    const mesh = buildGuardMesh();
    const lights: THREE.SpotLight[] = [];
    mesh.traverse((child) => {
      if (child instanceof THREE.SpotLight) lights.push(child);
    });
    expect(lights).toHaveLength(1);
    expect(lights[0]!.intensity).toBeGreaterThan(0);
  });

  it("fener istenmezse ışık eklemiyor", () => {
    const mesh = buildGuardMesh({ flashlight: false });
    const lights: THREE.Light[] = [];
    mesh.traverse((child) => {
      if (child instanceof THREE.Light) lights.push(child);
    });
    expect(lights).toHaveLength(0);
  });
});
