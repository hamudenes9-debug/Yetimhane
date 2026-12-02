import { describe, expect, it } from "vitest";

import { TOTAL_LEVELS, makeLevel } from "./levels";

describe("aşama tanımları", () => {
  it("tam 15 aşama üretir", () => {
    expect(TOTAL_LEVELS).toBe(15);
  });

  it.each(Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1))(
    "aşama %i tutarlı bir koridor üretir",
    (index) => {
      const level = makeLevel(index);
      const minZ = 6 - level.length;

      expect(level.index).toBe(index);
      expect(level.length).toBeGreaterThan(10);
      expect(level.height).toBeGreaterThan(2.8);

      // Anahtar koridorun içinde ve duvarlardan uzakta olmalı.
      expect(Math.abs(level.key.x)).toBeLessThan(level.halfWidth - 0.5);
      expect(level.key.z).toBeGreaterThan(minZ + 0.8);
      expect(level.key.z).toBeLessThan(6 - 0.8);
      expect(level.key.y).toBeGreaterThan(0.3);

      // Her aşamada ranza ve lamba bulunmalı.
      expect(level.beds.length).toBeGreaterThanOrEqual(2);
      expect(level.lampPositions.length).toBeGreaterThanOrEqual(3);

      // Çıkış kapısı koridorun sonunda.
      expect(level.exitZ).toBeCloseTo(minZ + 0.12, 5);

      // Ranzalar koridorun dışına taşmamalı.
      for (const bed of level.beds) {
        expect(bed.z).toBeGreaterThan(minZ + 1);
        expect(bed.z).toBeLessThan(6);
        expect(Math.abs(bed.x)).toBeLessThan(level.halfWidth);
      }
    },
  );

  it("aşamalar birbirinden farklı", () => {
    const lengths = new Set(
      Array.from({ length: TOTAL_LEVELS }, (_, i) => makeLevel(i + 1).length),
    );
    expect(lengths.size).toBeGreaterThan(10);
  });
});
