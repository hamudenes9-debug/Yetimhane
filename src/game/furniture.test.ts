import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { buildFurniture } from "./furniture";
import type { RoomConfig } from "./levels";

const HALF_WIDTH = 2.2;
const HEIGHT = 3.1;

function room(partial: Partial<RoomConfig>): RoomConfig {
  return {
    id: 1,
    type: "dorm",
    side: 1,
    z: 0,
    width: 6,
    depth: 4.6,
    doorWidth: 1.3,
    targets: [{ kind: "file", count: 1 }],
    ...partial,
  };
}

function worldBoxes(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const boxes: { box: THREE.Box3; mesh: THREE.Mesh }[] = [];
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      boxes.push({ box: new THREE.Box3().setFromObject(child), mesh: child });
    }
  });
  return boxes;
}

describe("oda mobilyaları", () => {
  it("yatak odada kalır, koridora taşmaz", () => {
    const dorm = room({ type: "dorm" });
    const { group } = buildFurniture(dorm, HALF_WIDTH, HEIGHT);

    for (const { box, mesh } of worldBoxes(group)) {
      // Işık düzlemi duvarda; onun dışında her şey odanın içinde olmalı.
      const outsideCorridor = box.min.x > HALF_WIDTH - 0.01;
      expect(outsideCorridor, `mesh ${mesh.geometry.type} koridora taşıyor`).toBe(true);
      // Odanın arka duvarını da aşmamalı.
      expect(box.max.x).toBeLessThanOrEqual(HALF_WIDTH + dorm.width + 0.01);
    }
  });

  it("yatak iskeleti, şilte ve yastık doğru yükseklikte", () => {
    const { group } = buildFurniture(room({ type: "dorm" }), HALF_WIDTH, HEIGHT);
    const boxes = worldBoxes(group);

    const atHeight = (y: number) =>
      boxes.filter(({ box }) => Math.abs((box.min.y + box.max.y) / 2 - y) < 0.03);

    // İskelet ~0.5, şilte ~0.64, yastık ~0.77
    expect(atHeight(0.5).length).toBeGreaterThanOrEqual(2);
    expect(atHeight(0.64).length).toBeGreaterThanOrEqual(2);
    expect(atHeight(0.77).length).toBeGreaterThanOrEqual(2);
  });

  it("sınıfta sıralar ve tahta var", () => {
    const classroom = room({ type: "class", side: -1, targets: [{ kind: "file", count: 2 }] });
    const { group, anchors } = buildFurniture(classroom, HALF_WIDTH, HEIGHT);
    const boxes = worldBoxes(group);

    // 3 sıra x 2 kolon masa üstü (y ≈ 0.74)
    const deskTops = boxes.filter(({ box }) => Math.abs(box.max.y - 0.77) < 0.02);
    expect(deskTops.length).toBeGreaterThanOrEqual(6);

    // Tahta: arka duvara yaslanmış dikey düzlem
    const board = boxes.find(
      ({ mesh, box }) =>
        mesh.geometry.type === "PlaneGeometry" &&
        box.min.x <= -(HALF_WIDTH + classroom.width) + 0.2,
    );
    expect(board).toBeDefined();
    expect(board!.box.max.y - board!.box.min.y).toBeGreaterThan(1);

    expect(anchors.length).toBeGreaterThanOrEqual(2);
  });

  it("öğretmenler odasında masa ve dolap var", () => {
    const staff = room({ type: "staff", targets: [{ kind: "file", count: 3 }] });
    const { group, anchors } = buildFurniture(staff, HALF_WIDTH, HEIGHT);
    const boxes = worldBoxes(group);

    const tall = boxes.filter(({ box }) => box.max.y > 1.9);
    expect(tall.length).toBeGreaterThanOrEqual(1); // dolap

    const table = boxes.filter(({ box }) => Math.abs(box.max.y - 0.8) < 0.06);
    expect(table.length).toBeGreaterThanOrEqual(1);

    expect(anchors.length).toBeGreaterThanOrEqual(3);
  });

  it("her mobilya kendi ışığını taşır", () => {
    for (const type of ["dorm", "class", "staff"] as const) {
      const { group } = buildFurniture(room({ type }), HALF_WIDTH, HEIGHT);
      const lights = group.children.filter((child) => child instanceof THREE.PointLight);
      expect(lights.length, `${type} aydınlatması`).toBe(1);
    }
  });
});
