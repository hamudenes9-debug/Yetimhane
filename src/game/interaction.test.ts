import { describe, expect, it } from "vitest";

import { buildFurniture } from "./furniture";
import { canInteract, playerRegion } from "./interaction";
import { TOTAL_LEVELS, makeLevel } from "./levels";
import { switchPosition } from "./targets";

const ALL = Array.from({ length: TOTAL_LEVELS }, (_, i) => i + 1);

/** Bir odadaki hedefleri (konum + bölge) üretir. */
interface TestTarget {
  position: { x: number; y: number; z: number };
  region: string;
  kind: string;
}

function targetsOf(index: number) {
  const level = makeLevel(index);
  const list: TestTarget[] = [];

  for (const room of level.rooms) {
    const region = `room-${room.id}`;
    const { anchors } = buildFurniture(room, level.halfWidth, level.height);

    for (const spec of room.targets) {
      if (spec.kind === "switch") {
        const spot = switchPosition(level, room);
        list.push({ position: spot, region, kind: "switch" });
      } else {
        for (const anchor of anchors) {
          list.push({
            position: { x: anchor.x, y: anchor.y, z: anchor.z },
            region,
            kind: spec.kind,
          });
        }
      }
    }
  }

  return { level, list };
}

describe("etkileşim mesafesi ve duvar", () => {
  it("koridordan, duvarın arkasındaki hedefe uzanılamaz", () => {
    for (const index of ALL) {
      const { level, list } = targetsOf(index);

      for (const target of list) {
        // Koridorda, hedefin tam karşısında dur.
        const player = {
          x: Math.sign(target.position.x || 1) * (level.halfWidth - 0.6),
          z: target.position.z,
        };
        const region = playerRegion(level, player);

        // Eski hata: mesafe kısaydı, bu yüzden duvardan alınabiliyordu.
        const distance = Math.hypot(player.x - target.position.x, player.z - target.position.z);
        if (distance <= 2.4) {
          expect(region).toBe("corridor");
          expect(
            canInteract(player, region, target),
            `aşama ${index}: koridordan ${target.kind} alınamamalı`,
          ).toBe(false);
        }
      }
    }
  });

  it("odaya girince hedefe erişilebilir", () => {
    const { level, list } = targetsOf(1);
    expect(list.length).toBeGreaterThan(0);

    for (const target of list) {
      // Hedefin yanında, odanın içinde kalacak bir nokta bul.
      const side = Math.sign(target.position.x);
      const stand = [0.6, -0.6, 1.0, -1.0, 1.4]
        .map((offset) => ({ x: target.position.x + side * offset, z: target.position.z }))
        .find((player) => playerRegion(level, player) === target.region);

      expect(stand, `hedef ${target.kind} için odada duracak yer yok`).toBeDefined();
      if (!stand) continue;

      const region = playerRegion(level, stand);
      expect(canInteract(stand, region, target)).toBe(true);
    }
  });

  it("çok uzaktaki hedefe erişilemez", () => {
    const { level, list } = targetsOf(2);
    const target = list[0];
    expect(target).toBeDefined();
    if (!target) return;

    const player = { x: target.position.x, z: target.position.z + 6 };
    const region = playerRegion(level, player);
    expect(canInteract(player, region, target)).toBe(false);
  });

  it("bölge bilgisi koridor ile odayı ayırır", () => {
    const level = makeLevel(1);
    expect(playerRegion(level, { x: 0, z: 0 })).toBe("corridor");

    const room = level.rooms[0];
    expect(room).toBeDefined();
    if (!room) return;

    const inside = {
      x: room.side * (level.halfWidth + room.width / 2),
      z: room.z,
    };
    expect(playerRegion(level, inside)).toBe(`room-${room.id}`);
    // Duvarların dışı hiçbir bölgeye ait değil.
    expect(playerRegion(level, { x: 0, z: level.maxZ + 3 })).toBeNull();
  });
});
