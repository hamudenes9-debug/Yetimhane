import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { buildFurniture } from "./furniture";
import { TOTAL_LEVELS, makeLevel } from "./levels";
import { canReach, isExitPassage, isWalkable } from "./nav";
import { switchStandPoint } from "./targets";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

describe("yürünebilirlik", () => {
  it.each(ALL)("aşama %i: başlangıç noktası yürünebilir", (index) => {
    const level = makeLevel(index);
    expect(isWalkable(level, level.spawn.x, level.spawn.z)).toBe(true);
  });

  it.each(ALL)("aşama %i: her odaya koridordan girilebiliyor", (index) => {
    const level = makeLevel(index);

    for (const room of level.rooms) {
      const centerX = room.side * (level.halfWidth + room.width / 2);
      expect(isWalkable(level, centerX, room.z)).toBe(true);
      expect(canReach(level, level.spawn, { x: centerX, z: room.z })).toBe(true);
    }
  });

  it.each(ALL)("aşama %i: tüm hedefler ve çıkış kapısı ulaşılabilir", (index) => {
    const level = makeLevel(index);

    for (const room of level.rooms) {
      if (room.targets.length === 0) continue;

      const { anchors } = buildFurniture(room, level.halfWidth, level.height);

      for (const spec of room.targets) {
        if (spec.kind === "switch") {
          // Şalter kapının yanında; önünde durulabilmeli.
          const stand = switchStandPoint(level, room);
          expect(canReach(level, level.spawn, { x: stand.x, z: stand.z })).toBe(true);
          continue;
        }

        expect(anchors.length).toBeGreaterThan(0);
        for (const anchor of anchors) {
          // Masanın üstünde durulmaz; etrafında yürünebilir bir nokta olmalı
          // ve oraya koridordan yürüyerek gidilebilmeli.
          const candidates = [
            { x: anchor.x - room.side * 0.7, z: anchor.z },
            { x: anchor.x, z: anchor.z + 0.7 },
            { x: anchor.x, z: anchor.z - 0.7 },
            { x: anchor.x + room.side * 0.7, z: anchor.z },
            { x: anchor.x - room.side * 1.2, z: anchor.z },
          ].filter((point) => Math.abs(point.z - room.z) < room.depth / 2);

          // Hedefin yakınında, koridordan yürüyerek gidilebilen en az bir nokta olmalı.
          const reachable = candidates.some(
            (point) => isWalkable(level, point.x, point.z) && canReach(level, level.spawn, point),
          );
          expect(
            reachable,
            `hedef ${anchor.x.toFixed(1)},${anchor.z.toFixed(1)} yakınına yürünemiyor`,
          ).toBe(true);
        }
      }
    }

    // Çıkış kapısının önü
    expect(canReach(level, level.spawn, { x: 0, z: level.exitZ + 0.9 })).toBe(true);
  });

  it("duvarların içinden geçilemez", () => {
    const level = makeLevel(1);
    const emptySide = level.rooms.some((room) => room.side === 1) ? -1 : 1;
    expect(isWalkable(level, emptySide * (level.halfWidth + 1), 0)).toBe(false);
    expect(isWalkable(level, 0, level.maxZ + 0.5)).toBe(false);
    expect(isWalkable(level, 0, level.minZ - 0.5)).toBe(false);
  });

  it("şalter kapının hemen yanında, odanın içinde durur", () => {
    const level = makeLevel(2);
    const room = level.rooms[0];
    expect(room).toBeDefined();
    if (!room) return;

    const stand = switchStandPoint(level, room);
    expect(Math.abs(stand.x)).toBeGreaterThan(level.halfWidth);
    expect(isWalkable(level, stand.x, stand.z)).toBe(true);
  });

  it("mobilya yatak odasında gerçekten yatak var", () => {
    const level = makeLevel(1);
    const dorm = level.rooms.find((room) => room.type === "dorm");
    expect(dorm).toBeDefined();
    if (!dorm) return;

    const { group, anchors } = buildFurniture(dorm, level.halfWidth, level.height);

    let meshes = 0;
    group.traverse((child) => {
      if (child instanceof THREE.Mesh) meshes += 1;
    });

    expect(meshes).toBeGreaterThan(20);
    expect(anchors.length).toBeGreaterThan(0);
  });
});

describe("çıkış geçidi", () => {
  it("kapı boşluğu koridorun ucunu açar", () => {
    const level = makeLevel(1);
    expect(isExitPassage(level, 0, level.minZ - 0.4)).toBe(true);
    expect(isExitPassage(level, 0, level.minZ + 0.3)).toBe(true);
    // Kapı hizasının dışı geçilemez
    expect(isExitPassage(level, 2, level.minZ - 0.4)).toBe(false);
    expect(isExitPassage(level, 0, level.minZ - 5)).toBe(false);
  });

  it("aşama geçiş eşiği ulaşılabilir bir noktada", () => {
    for (const index of [1, 10, 25, 50]) {
      const level = makeLevel(index);
      const threshold = level.exitZ - 0.3;
      expect(isExitPassage(level, 0, threshold)).toBe(true);
      // Koridorun normal yürüyüş alanı buraya kadar uzanmıyor; kapı gerekiyor.
      expect(isWalkable(level, 0, threshold)).toBe(false);
    }
  });
});
