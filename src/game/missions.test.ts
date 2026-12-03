import { describe, expect, it } from "vitest";

import { TOTAL_LEVELS, makeLevel } from "./levels";
import { missionFor, missionProgress } from "./missions";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

describe("görevler", () => {
  it("dört farklı görev tipi de oyunda var", () => {
    const kinds = new Set(ALL.map((index) => missionFor(index).kind));
    expect(kinds).toEqual(new Set(["files", "key", "switches", "sneak"]));
  });

  it("ardışık aşamaların görevi asla aynı değil", () => {
    for (let index = 1; index < TOTAL_LEVELS; index++) {
      expect(missionFor(index).kind, `aşama ${index}`).not.toBe(missionFor(index + 1).kind);
    }
  });

  it("sessiz görev dışında her görevde en az bir hedef var", () => {
    for (const index of ALL) {
      const mission = missionFor(index);
      if (mission.kind !== "sneak") expect(mission.count).toBeGreaterThanOrEqual(1);
      expect(mission.label.length).toBeGreaterThan(0);
      expect(mission.title.length).toBeGreaterThan(0);
    }
  });

  it("hedef sayısı oda sayısını aşmaz", () => {
    for (const index of ALL) {
      const level = makeLevel(index);
      expect(level.mission.count).toBeLessThanOrEqual(level.rooms.length);
      expect(level.totalTargets).toBe(level.mission.count);
    }
  });

  it("görev ile aşama hedefleri tutarlı", () => {
    for (const index of ALL) {
      const level = makeLevel(index);
      const kinds = level.rooms.flatMap((room) => room.targets.map((target) => target.kind));

      if (level.mission.kind === "files") {
        expect(kinds.every((kind) => kind === "file")).toBe(true);
      }
      if (level.mission.kind === "key") {
        expect(kinds).toEqual(["key"]);
      }
      if (level.mission.kind === "switches") {
        expect(kinds.every((kind) => kind === "switch")).toBe(true);
      }
      if (level.mission.kind === "sneak") {
        expect(kinds).toEqual([]);
        expect(level.totalTargets).toBe(0);
      }
    }
  });

  it("ilerleme oranı 0–1 arasında", () => {
    expect(missionProgress(0, 3)).toBe(0);
    expect(missionProgress(2, 4)).toBe(0.5);
    expect(missionProgress(4, 4)).toBe(1);
    expect(missionProgress(0, 0)).toBe(1);
  });
});
