/**
 * Yürünebilirlik ve yol bulma.
 *
 * Oyun alanı: koridor dikdörtgeni + oda dikdörtgenleri + kapı geçitleri.
 * Motor her adımda `isWalkable` ile kontrol eder; testler de aynı fonksiyonla
 * "bu dosyaya gerçekten yürüyerek ulaşılabiliyor mu?" sorusunu doğrular.
 */
import type { LevelConfig } from "./levels";

const DEFAULT_MARGIN = 0.4;

/** Verilen nokta oyun alanının içinde mi? */
export function isWalkable(
  level: LevelConfig,
  x: number,
  z: number,
  margin: number = DEFAULT_MARGIN,
): boolean {
  const { halfWidth, minZ, maxZ } = level;

  // Koridor
  if (Math.abs(x) <= halfWidth - margin && z >= minZ + margin && z <= maxZ - margin) {
    return true;
  }

  for (const room of level.rooms) {
    const z0 = room.z - room.depth / 2 + margin;
    const z1 = room.z + room.depth / 2 - margin;
    const inner0 = halfWidth + margin;
    const inner1 = halfWidth + room.width - margin;

    const localX = room.side < 0 ? -x : x;
    if (localX >= inner0 && localX <= inner1 && z >= z0 && z <= z1) return true;

    // Kapı geçidi: koridor ile oda arasındaki boşluk
    const inDoorwayX = Math.abs(x) >= halfWidth - 0.4 && Math.abs(x) <= halfWidth + 0.4;
    const correctSide = Math.sign(x) === room.side;
    const inDoorwayZ = Math.abs(z - room.z) <= room.doorWidth / 2 - 0.12;
    if (inDoorwayX && correctSide && inDoorwayZ) return true;
  }

  return false;
}

/**
 * `from` noktasından `to` noktasına yürüyerek ulaşılabilir mi?
 * 0,25 m ızgarada BFS.
 */
export function canReach(
  level: LevelConfig,
  from: { x: number; z: number },
  to: { x: number; z: number },
  step = 0.25,
): boolean {
  const key = (x: number, z: number) => `${Math.round(x / step)}:${Math.round(z / step)}`;

  const start = { x: Math.round(from.x / step) * step, z: Math.round(from.z / step) * step };
  const goal = { x: Math.round(to.x / step) * step, z: Math.round(to.z / step) * step };

  if (!isWalkable(level, start.x, start.z) || !isWalkable(level, goal.x, goal.z)) return false;

  const seen = new Set<string>([key(start.x, start.z)]);
  const queue: { x: number; z: number }[] = [start];
  const goalKey = key(goal.x, goal.z);

  // Güvenlik sınırı: alan büyüse bile sonsuz döngüye girmesin.
  let guard = 0;
  const maxNodes = 200_000;

  while (queue.length > 0 && guard < maxNodes) {
    guard++;
    const current = queue.shift();
    if (!current) break;

    if (key(current.x, current.z) === goalKey) return true;

    for (const [dx, dz] of [
      [step, 0],
      [-step, 0],
      [0, step],
      [0, -step],
    ] as const) {
      const nx = Math.round((current.x + dx) / step) * step;
      const nz = Math.round((current.z + dz) / step) * step;
      const nk = key(nx, nz);
      if (seen.has(nk)) continue;
      if (!isWalkable(level, nx, nz)) continue;
      seen.add(nk);
      queue.push({ x: nx, z: nz });
    }
  }

  return false;
}

/**
 * Oyuncunun hangi bölgede olduğu: koridor ya da belirli bir oda.
 *
 * Etkileşim bu bölgeye bakılarak sınırlanır: duvarın arkasındaki bir hedefe
 * koridordan uzanılamaz. Duvar tam olarak `|x| = halfWidth` çizgisindedir.
 */
export type RegionId = string;

export function regionAt(level: LevelConfig, x: number, z: number): RegionId | null {
  const { halfWidth, minZ, maxZ } = level;
  const localX = Math.abs(x);

  if (localX <= halfWidth + 0.02) {
    if (z < minZ - 0.05 || z > maxZ + 0.05) return null;
    return "corridor";
  }

  for (const room of level.rooms) {
    if (Math.sign(x) !== room.side) continue;
    if (localX > halfWidth + room.width + 0.05) continue;
    if (Math.abs(z - room.z) > room.depth / 2 + 0.05) continue;
    return `room-${room.id}`;
  }

  return null;
}

/**
 * Açık kapıdan dışarı adım atılabiliyor mu?
 *
 * Kapı açılmadan koridorun ucu duvardır; açıldıktan sonra kapı boşluğunun
 * hizasında birkaç metre ileri yürünebilir (aşama geçişi burada tetiklenir).
 */
export function isExitPassage(level: LevelConfig, x: number, z: number): boolean {
  return Math.abs(x) <= 0.85 && z <= level.minZ + 0.6 && z >= level.minZ - 2.2;
}
