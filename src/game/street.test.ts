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

  it("her binanın girilebilir bir kapısı var", () => {
    expect(street.hidingSpots.length).toBeGreaterThanOrEqual(6);

    const sides = new Set(street.hidingSpots.map((spot) => spot.side));
    expect(sides.has(-1)).toBe(true);
    expect(sides.has(1)).toBe(true);

    for (const spot of street.hidingSpots) {
      // Kapı sınıra yakın ama ulaşılabilir olmalı.
      expect(Math.abs(spot.x)).toBeLessThanOrEqual(street.bounds.maxX);
      expect(Math.abs(spot.x)).toBeGreaterThan(street.bounds.maxX - 3);
      expect(spot.z).toBeGreaterThan(street.bounds.minZ);
      expect(spot.z).toBeLessThan(street.bounds.maxZ);
    }
  });

  it("güvenlik görevlisi sokağın başında, sınırların içinde doğuyor", () => {
    const { x, z } = street.chaserSpawn;
    expect(x).toBeGreaterThanOrEqual(street.bounds.minX);
    expect(x).toBeLessThanOrEqual(street.bounds.maxX);
    expect(z).toBeGreaterThanOrEqual(street.bounds.minZ);
    expect(z).toBeLessThanOrEqual(street.bounds.maxZ);
    // Oyuncunun arkasında başlamalı.
    expect(z).toBeGreaterThan(street.spawn.z);
  });

  it("kapılar ışıklı: sokakta girilecek yer belli", () => {
    const lights: THREE.PointLight[] = [];
    street.group.traverse((child) => {
      if (child instanceof THREE.PointLight) lights.push(child);
    });
    // 4 sokak lambası + her kapının üstünde bir lamba.
    expect(lights.length).toBeGreaterThanOrEqual(4 + street.hidingSpots.length);
  });
});
