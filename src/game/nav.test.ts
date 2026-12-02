import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { buildFurniture } from "./furniture";
import { TOTAL_LEVELS, makeLevel } from "./levels";
import { canReach, isWalkable } from "./nav";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

describe("yürünebilirlik", () => {
  it.each(ALL)("aşama %i: başlangıç noktası yürünebilir", (index) => {
    const level = makeLevel(index);
    expect(isWalkable(level, level.spawn.x, level.spawn.z)).toBe(true);
  });

  it.each(ALL)("aşama %i: her odaya koridordan girilebiliyor", (index) => {
    const level = makeLevel(index);

    for (const room of level.rooms) {
      // Odanın ortası
      const centerX = room.side * (level.halfWidth + room.width / 2);
      expect(isWalkable(level, centerX, room.z)).toBe(true);
      // Koridordan o odaya yürünebilmeli
      expect(canReach(level, level.spawn, { x: centerX, z: room.z })).toBe(true);
    }
  });

  it.each(ALL)("aşama %i: tüm dosyalar ve çıkış kapısı ulaşılabilir", (index) => {
    const level = makeLevel(index);

    for (const room of level.rooms) {
      if (room.files === 0) continue;

      const { anchors } = buildFurniture(room, level.halfWidth, level.height);
      expect(anchors.length).toBeGreaterThanOrEqual(room.files);

      for (let f = 0; f < room.files; f++) {
        const anchor = anchors[f];
        expect(anchor).toBeDefined();
        if (!anchor) continue;
        // Dosyanın hemen önünde durulabilmeli (masanın üstünde durulmaz).
        const standX = anchor.x + room.side * -0.55;
        expect(canReach(level, level.spawn, { x: standX, z: anchor.z }), "dosya ulaşılabilir").toBe(
          true,
        );
      }
    }

    // Çıkış kapısının önü
    expect(canReach(level, level.spawn, { x: 0, z: level.exitZ + 0.9 })).toBe(true);
  });

  it("duvarların içinden geçilemez", () => {
    const level = makeLevel(1);
    // Koridor duvarının dışı (oda yoksa) kapalı olmalı
    const emptySide = level.rooms.some((room) => room.side === 1) ? -1 : 1;
    expect(isWalkable(level, emptySide * (level.halfWidth + 1), 0)).toBe(false);
    // Koridorun dışı
    expect(isWalkable(level, 0, level.maxZ + 0.5)).toBe(false);
    expect(isWalkable(level, 0, level.minZ - 0.5)).toBe(false);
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

    expect(meshes).toBeGreaterThan(10);
    expect(anchors.length).toBeGreaterThan(0);
  });
});
