/**
 * Nöbetçi hoca.
 *
 * Her koridorda bir nöbetçi volta atar. Görüş konisi içinde ve aynı koridorda
 * yakalarsa **şüphe barı** dolar. Bar dolunca yakalanırsın ve aşama baştan başlar.
 * Odalara girmez, duvarların arkasını görmez.
 *
 * Mantık (görüş + şüphe) saf fonksiyonlarda; motor sadece konumu günceller.
 */
import * as THREE from "three";

import type { LevelConfig } from "./levels";
import { regionAt } from "./nav";

/** Nöbetçinin görüş mesafesi (metre) — ışıklar yanıyorken. */
export const GUARD_VISION_RANGE = 12;

/** Görüş konisinin yarı açısı. */
export const GUARD_HALF_FOV = (33 * Math.PI) / 180;

/** Görüldüğünde şüphenin dolma hızı (1 / saniye). */
export const SUSPICION_RISE = 0.62;

/** Görülmediğinde şüphenin azalma hızı (1 / saniye). */
export const SUSPICION_FALL = 0.42;

export interface GuardState {
  x: number;
  z: number;
  /** Yön (radyan); 0 → -z yönüne bakıyor. */
  yaw: number;
  /** +1: koridorun başına doğru, -1: sonuna doğru. */
  direction: 1 | -1;
}

export interface GuardPatrol {
  minZ: number;
  maxZ: number;
  speed: number;
}

/**
 * Nöbetçiyi oyuncunun **karşı ucunda** başlatır; oyuncuya doğru yürür.
 * Böylece aşama başında burun buruna gelinmez.
 */
export function createGuardState(level: LevelConfig): GuardState {
  const middle = (level.maxZ + level.minZ) / 2;
  const playerAtTop = level.spawn.z > middle;

  return {
    x: 0,
    z: playerAtTop ? level.minZ + 3 : level.maxZ - 3,
    yaw: playerAtTop ? Math.PI : 0,
    direction: playerAtTop ? 1 : -1,
  };
}

export function patrolFor(level: LevelConfig): GuardPatrol {
  return {
    minZ: level.minZ + 2.4,
    maxZ: level.maxZ - 2.4,
    speed: 1.15 + (level.index % 4) * 0.12,
  };
}

/** Nöbetçiyi bir kare ilerletir (ileri-geri volta). */
export function stepGuard(guard: GuardState, patrol: GuardPatrol, delta: number): void {
  const step = patrol.speed * delta;
  guard.z += guard.direction * step;

  if (guard.z <= patrol.minZ) {
    guard.z = patrol.minZ;
    guard.direction = 1;
  } else if (guard.z >= patrol.maxZ) {
    guard.z = patrol.maxZ;
    guard.direction = -1;
  }

  // Yön -1: -z'ye bakıyor (yaw 0). Yön +1: +z'ye bakıyor (yaw π).
  guard.yaw = guard.direction === 1 ? Math.PI : 0;
}

/**
 * Nöbetçi oyuncuyu görüyor mu?
 *
 * @param guard       Nöbetçi durumu
 * @param player      Oyuncunun konumu
 * @param level       Aşama (duvarlar/bölgeler için)
 * @param visibility  1 = tam aydınlık, 0,5 = ışıklar kapalı (menzil yarıya iner)
 */
export function guardSeesPlayer(
  guard: GuardState,
  player: { x: number; z: number },
  level: LevelConfig,
  visibility = 1,
): boolean {
  const dx = player.x - guard.x;
  const dz = player.z - guard.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 0.001) return true;
  if (distance > GUARD_VISION_RANGE * visibility) return false;

  // Duvarlar görüşü keser: oyuncu odadaysa koridordaki nöbetçi göremez.
  if (regionAt(level, player.x, player.z) !== "corridor") return false;

  const forwardX = -Math.sin(guard.yaw);
  const forwardZ = -Math.cos(guard.yaw);
  const dot = (dx * forwardX + dz * forwardZ) / distance;

  return dot >= Math.cos(GUARD_HALF_FOV);
}

/** Şüphe barını günceller ve yeni değeri döner (0–1). */
export function stepSuspicion(value: number, seen: boolean, delta: number): number {
  const dt = Math.max(0, Math.min(delta, 0.25));
  const next = seen ? value + dt * SUSPICION_RISE : value - dt * SUSPICION_FALL;
  return Math.max(0, Math.min(1, next));
}

/**
 * Nöbetçinin 3B modeli: pardösü, kafa, kasket, el feneri.
 * Işık konisi (SpotLight) modelin içinde, ileri bakar.
 */
export function buildGuardMesh(): THREE.Group {
  const group = new THREE.Group();

  const coat = new THREE.MeshStandardMaterial({ color: 0x2f3440, roughness: 0.9 });
  const skin = new THREE.MeshStandardMaterial({ color: 0xc9a487, roughness: 0.8 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.85 });
  const brass = new THREE.MeshStandardMaterial({
    color: 0xd9c07a,
    metalness: 0.6,
    roughness: 0.4,
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.05, 0.4), coat);
  body.position.y = 1.05;
  group.add(body);

  const shoulders = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.44), coat);
  shoulders.position.y = 1.55;
  group.add(shoulders);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skin);
  head.position.y = 1.75;
  group.add(head);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.09, 12), dark);
  cap.position.y = 1.88;
  group.add(cap);

  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.03, 0.16), dark);
  brim.position.set(0, 1.85, -0.15);
  group.add(brim);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.85, 0.22), dark);
    leg.position.set(side * 0.16, 0.46, 0);
    group.add(leg);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.9, 0.18), coat);
    arm.position.set(side * 0.42, 1.1, 0);
    group.add(arm);
  }

  // El feneri
  const torch = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.24, 8), brass);
  torch.rotation.x = Math.PI / 2;
  torch.position.set(0.3, 1.15, -0.34);
  group.add(torch);

  const spot = new THREE.SpotLight(0xffe6b0, 55, 15, 0.55, 0.45, 1.4);
  spot.position.set(0.3, 1.2, -0.3);
  spot.target.position.set(0.3, 0.2, -6);
  group.add(spot);
  group.add(spot.target);

  return group;
}
