import { describe, expect, it } from "vitest";

import { TOTAL_LEVELS, levelFileCount, makeLevel } from "./levels";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

describe("aşama tanımları", () => {
  it("50 aşama var", () => {
    expect(TOTAL_LEVELS).toBe(50);
  });

  it.each(ALL)("aşama %i tutarlı bir bina üretir", (index) => {
    const level = makeLevel(index);
    const minZ = 6 - level.length;

    expect(level.index).toBe(index);
    expect(level.length).toBeGreaterThan(10);
    expect(level.rooms.length).toBeGreaterThanOrEqual(2);

    // Odalar koridorun içinde kalmalı ve birbirine girmemeli.
    const bySide = new Map<number, number[]>();
    for (const room of level.rooms) {
      expect(room.z).toBeLessThan(6);
      expect(room.z).toBeGreaterThan(minZ);
      expect(room.width).toBeGreaterThan(3);
      expect(room.depth).toBeGreaterThan(3);

      const zs = bySide.get(room.side) ?? [];
      for (const other of zs) {
        // Aynı duvardaki odalar üst üste binmemeli.
        expect(Math.abs(other - room.z)).toBeGreaterThan(room.depth * 0.9);
      }
      zs.push(room.z);
      bySide.set(room.side, zs);
    }

    // Dosyalar: en az 1, en fazla 4 ve odalara dağıtılmış.
    const files = levelFileCount(level);
    expect(files).toBeGreaterThanOrEqual(1);
    expect(files).toBeLessThanOrEqual(4);
    expect(level.totalFiles).toBe(files);
    const roomsWithFiles = level.rooms.filter((room) => room.files > 0).length;
    expect(roomsWithFiles).toBe(files);

    // Başlangıç noktası koridorun ya da bir odanın içinde olmalı.
    const inRoom = level.rooms.some(
      (room) =>
        Math.abs(level.spawn.z - room.z) < room.depth / 2 &&
        Math.abs(Math.abs(level.spawn.x) - (level.halfWidth + room.width / 2)) < room.width / 2,
    );
    const inCorridor = Math.abs(level.spawn.x) < level.halfWidth && level.spawn.z < 6;
    expect(inRoom || inCorridor).toBe(true);
  });

  it("aşamalar birbirinden farklı", () => {
    const signatures = new Set(
      ALL.map((index) => {
        const level = makeLevel(index);
        return `${level.length}|${level.rooms.length}|${level.halfWidth}`;
      }),
    );
    expect(signatures.size).toBeGreaterThan(20);
  });

  it("oda tipleri karışık gelir", () => {
    const types = new Set(ALL.flatMap((i) => makeLevel(i).rooms.map((room) => room.type)));
    expect(types).toEqual(new Set(["class", "dorm", "staff"]));
  });
});
