/**
 * Nöbetçi hoca.
 *
 * Her koridorda bir nöbetçi volta atar **ve odalara da girer**. Görüş konisi
 * içinde ve aynı bölgede (koridor ya da aynı oda) yakalarsa **şüphe barı**
 * dolar. Bar dolunca yakalanırsın ve aşama baştan başlar.
 *
 * Şüphe iki yerden gelir:
 *  - görülmek (yavaş yükselir, gözden kaybolunca iner),
 *  - bir şey **çalmak** (anında sıçrar; üst sınırı var, tek başına yakalatmaz).
 *
 * Mantık (devriye + görüş + şüphe) saf fonksiyonlarda; motor sadece konumu
 * günceller.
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
export const SUSPICION_FALL = 0.3;

/** Bir şey çalmanın şüpheye eklediği miktar. */
export const THEFT_SUSPICION = 0.32;

/** Hırsızlıktan gelen şüphenin üst sınırı: tek başına yakalatmaz. */
export const THEFT_SUSPICION_CAP = 0.9;

/** Bir odada ne kadar oyalanır (saniye). */
export const ROOM_SEARCH_SECONDS = 1.6;

export interface GuardWaypoint {
  x: number;
  z: number;
  /** Bu noktada kaç saniye bekleyecek. */
  wait: number;
  /** Nokta bir odanın içindeyse o odanın id'si. */
  roomId: number | null;
}

export interface GuardPatrol {
  speed: number;
  route: GuardWaypoint[];
}

export interface GuardState {
  x: number;
  z: number;
  /** Yön (radyan); 0 → -z yönüne bakıyor. */
  yaw: number;
  /** Rotadaki sıradaki nokta. */
  waypoint: number;
  /** Mevcut noktada geçirilen süre. */
  waitTimer: number;
  /** Nöbetçi şu anda bir odanın içindeyse o odanın id'si. */
  roomId: number | null;
}

/**
 * Devriye rotası: koridoru boydan boya yürürken **her odanın içine** girer,
 * birkaç saniye bakar, sonra koridora döner.
 */
export function patrolFor(level: LevelConfig): GuardPatrol {
  const route: GuardWaypoint[] = [{ x: 0, z: level.maxZ - 2.6, wait: 0.7, roomId: null }];

  const rooms = level.rooms.slice().sort((a, b) => b.z - a.z);
  for (const room of rooms) {
    // Kapı önü → odanın içi → tekrar kapı önü (duvardan geçmemek için).
    route.push({ x: 0, z: room.z, wait: 0.25, roomId: null });
    route.push({
      x: room.side * (level.halfWidth + room.width * 0.55),
      z: room.z,
      wait: ROOM_SEARCH_SECONDS,
      roomId: room.id,
    });
    route.push({ x: 0, z: room.z, wait: 0.25, roomId: null });
  }

  route.push({ x: 0, z: level.minZ + 2.6, wait: 0.9, roomId: null });

  return {
    speed: 1.2 + (level.index % 4) * 0.1,
    route,
  };
}

/**
 * Nöbetçiyi oyuncunun **karşı ucunda** başlatır; böylece aşama başında burun
 * buruna gelinmez.
 */
export function createGuardState(
  level: LevelConfig,
  patrol: GuardPatrol = patrolFor(level),
): GuardState {
  const route = patrol.route;
  let index = 0;
  let farthest = -1;

  route.forEach((point, i) => {
    const distance = Math.hypot(point.x - level.spawn.x, point.z - level.spawn.z);
    if (distance > farthest) {
      farthest = distance;
      index = i;
    }
  });

  const start: GuardWaypoint = route[index] ?? { x: 0, z: level.minZ + 2.6, wait: 0, roomId: null };
  const dx = level.spawn.x - start.x;
  const dz = level.spawn.z - start.z;

  return {
    x: start.x,
    z: start.z,
    yaw: Math.atan2(-dx, -dz),
    waypoint: (index + 1) % route.length,
    waitTimer: 0,
    roomId: start.roomId ?? null,
  };
}

/** Nöbetçiyi bir kare ilerletir: sıradaki noktaya yürür, varınca bekler. */
export function stepGuard(guard: GuardState, patrol: GuardPatrol, delta: number): void {
  const route = patrol.route;
  if (route.length === 0) return;

  const dt = Math.max(0, Math.min(delta, 0.25));
  const wp = route[guard.waypoint % route.length];
  if (!wp) return;

  const dx = wp.x - guard.x;
  const dz = wp.z - guard.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 0.18) {
    guard.roomId = wp.roomId;
    guard.waitTimer += dt;

    if (guard.waitTimer >= wp.wait) {
      guard.waypoint = (guard.waypoint + 1) % route.length;
      guard.waitTimer = 0;
      guard.roomId = null;
    }
    return;
  }

  guard.roomId = null;
  guard.yaw = Math.atan2(-dx, -dz);

  const step = patrol.speed * dt;
  if (step >= distance) {
    guard.x = wp.x;
    guard.z = wp.z;
  } else {
    guard.x += (dx / distance) * step;
    guard.z += (dz / distance) * step;
  }
}

/**
 * Nöbetçi oyuncuyu görüyor mu?
 *
 * Duvarlar görüşü keser: nöbetçi ile oyuncu **aynı bölgede** değilse (biri
 * koridorda, diğeri odada) görmez. Nöbetçi odaya girdiğinde o odanın içindeki
 * oyuncuyu görür — bu yüzden odalar artık kesin sığınak değil.
 *
 * @param guard       Nöbetçi durumu
 * @param player      Oyuncunun konumu
 * @param level       Aşama (duvarlar/bölgeler için)
 * @param visibility  1 = tam aydınlık, 0,55 = ışıklar kapalı (menzil kısalır)
 */
export function guardSeesPlayer(
  guard: GuardState,
  player: { x: number; z: number },
  level: LevelConfig,
  visibility = 1,
): boolean {
  const guardRegion = regionAt(level, guard.x, guard.z);
  const playerRegion = regionAt(level, player.x, player.z);

  if (!guardRegion || guardRegion !== playerRegion) return false;

  const dx = player.x - guard.x;
  const dz = player.z - guard.z;
  const distance = Math.hypot(dx, dz);

  if (distance < 0.001) return true;
  if (distance > GUARD_VISION_RANGE * visibility) return false;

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
 * Çalma anında şüpheyi sıçratır.
 *
 * Üst sınır `cap`: hırsızlık tek başına barı doldurup yakalatmaz, ama nöbetçi
 * seni görürse barın dolması çok daha kolay olur.
 */
export function addSuspicion(
  value: number,
  amount = THEFT_SUSPICION,
  cap = THEFT_SUSPICION_CAP,
): number {
  // Sınır, mevcut değerin altına inmesin: çalma şüpheyi asla azaltmaz.
  const ceiling = Math.max(cap, value);
  return Math.min(ceiling, Math.max(0, value + amount));
}

/**
 * Nöbetçinin 3B modeli: pardösü, kafa, kasket, el feneri.
 * Işık konisi (SpotLight) modelin içinde, ileri bakar.
 */
export function buildGuardMesh(options: { flashlight?: boolean } = {}): THREE.Group {
  const { flashlight = true } = options;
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

  if (!flashlight) return group;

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
