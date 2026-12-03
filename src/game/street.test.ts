import { describe, expect, it } from "vitest";
import * as THREE from "three";

import { buildStreet } from "./street";

describe("final sokağı", () => {
  const street = buildStreet(3);

  it("yürünebilir bir sokak kurar", () => {
    let meshes = 0;
    street.group.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Points) meshes += 1;
    });
    expect(meshes).toBeGreaterThan(40);
  });

  it("başlangıç noktası sınırların içinde", () => {
    const { minX, maxX, minZ, maxZ } = street.bounds;
    expect(street.spawn.x).toBeGreaterThan(minX);
    expect(street.spawn.x).toBeLessThan(maxX);
    expect(street.spawn.z).toBeGreaterThan(minZ);
    expect(street.spawn.z).toBeLessThan(maxZ);
  });

  it("sokak lambaları ışık veriyor", () => {
    const lights: THREE.PointLight[] = [];
    street.group.traverse((child) => {
      if (child instanceof THREE.PointLight) lights.push(child);
    });
    expect(lights.length).toBeGreaterThanOrEqual(4);
    expect(lights.every((light) => light.intensity > 0)).toBe(true);
  });

  it("geometri sonsuz/NaN içermiyor", () => {
    street.group.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      child.geometry.computeBoundingBox();
      const box = child.geometry.boundingBox;
      if (!box) return;
      for (const value of [
        box.min.x,
        box.min.y,
        box.min.z,
        box.max.x,
        box.max.y,
        box.max.z,
        child.position.x,
        child.position.y,
        child.position.z,
      ]) {
        expect(Number.isFinite(value)).toBe(true);
      }
    });
  });

  it("sınırlar makul bir yürüyüş alanı veriyor", () => {
    const width = street.bounds.maxX - street.bounds.minX;
    const length = street.bounds.maxZ - street.bounds.minZ;
    expect(width).toBeGreaterThan(10);
    expect(length).toBeGreaterThan(40);
  });
});
