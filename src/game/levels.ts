/**
 * 50 aşamanın tanımı.
 *
 * Her aşama: bir koridor + koridora açılan odalar (yatakhane, sınıf,
 * öğretmenler odası). Odalarda aranacak dosyalar var. Hepsi deterministik:
 * aynı aşama numarası her zaman aynı binayı üretir.
 */

export const TOTAL_LEVELS = 50;

export type RoomType = "dorm" | "class" | "staff";

export const ROOM_LABELS: Record<RoomType, string> = {
  dorm: "Yatakhane",
  class: "Sınıf",
  staff: "Öğretmenler Odası",
};

export interface RoomConfig {
  id: number;
  type: RoomType;
  /** -1: sol duvar, +1: sağ duvar */
  side: -1 | 1;
  /** Kapı merkezinin z konumu. */
  z: number;
  /** Koridordan dışa doğru derinlik (x ekseni). */
  width: number;
  /** Odanın z eksenindeki genişliği. */
  depth: number;
  /** Kapı boşluğunun genişliği. */
  doorWidth: number;
  /** Bu odada aranacak dosya sayısı. */
  files: number;
}

export interface LevelConfig {
  index: number;
  length: number;
  halfWidth: number;
  height: number;
  maxZ: number;
  minZ: number;
  exitZ: number;
  rooms: RoomConfig[];
  totalFiles: number;
  lampColor: number;
  fogDensity: number;
  /** Oyuncunun başlangıç konumu. */
  spawn: { x: number; z: number };
  subtitle: string;
}

const SUBTITLES = [
  "Koridor boş. Kapılar kapalı.",
  "Bir sınıfın ışığı açık kalmış.",
  "Dosyalar burada bir yerde.",
  "Öğretmenler odasının kapısı aralık.",
  "Ayak seslerine dikkat.",
  "Yatakhanede biri varmış gibi.",
  "Sınıfların hepsi karanlık.",
  "Dolaplar kilitli değil.",
  "Koridor uzadıkça uzuyor.",
  "Burası okuldan çok hapishane gibi.",
  "Dosyaları bul, sonra çık.",
  "Ranzalar dağınık.",
  "Tahtada silinmemiş bir yazı var.",
  "Işıklar burada daha çok titriyor.",
  "Bir kapı daha. Her zaman bir kapı daha.",
];

const MAX_Z = 6;

/** Aşamaya göre oda tipi döngüsü. */
const TYPE_CYCLE: RoomType[] = ["class", "dorm", "staff", "class", "dorm"];

export function makeLevel(index: number): LevelConfig {
  const i = Math.min(Math.max(index, 1), TOTAL_LEVELS) - 1;

  const length = Math.round((13 + (i % 10) * 1.15 + Math.floor(i / 10) * 1.6) * 10) / 10;
  const halfWidth = Math.round((2.1 + (i % 4) * 0.12) * 100) / 100;
  const height = Math.round((3.0 + (i % 3) * 0.12) * 100) / 100;
  const minZ = MAX_Z - length;

  // Oda sayısı aşamayla birlikte artar: 2 → 6
  const roomCount = Math.min(6, 2 + Math.floor(i / 9));

  const rooms: RoomConfig[] = [];
  const slot = length / (roomCount + 1);

  for (let r = 0; r < roomCount; r++) {
    const side: -1 | 1 = r % 2 === 0 ? -1 : 1;
    const z = MAX_Z - slot * (r + 1);
    const type = TYPE_CYCLE[(i + r) % TYPE_CYCLE.length] ?? "class";

    const depth = Math.max(3.6, Math.min(5.2, slot - 1.2));
    const width = type === "class" ? 6.4 : type === "staff" ? 5.4 : 5.0;

    rooms.push({
      id: r,
      type,
      side,
      z: Math.round(z * 10) / 10,
      width,
      depth: Math.round(depth * 10) / 10,
      doorWidth: 1.3,
      files: 0,
    });
  }

  // Toplam dosya: 1 → 4, aşama ilerledikçe artar. Oda sayısını aşamaz,
  // böylece her dosya ayrı bir odada olur.
  const totalFiles = Math.min(4, rooms.length, 1 + Math.floor(i / 13));

  for (let f = 0; f < totalFiles; f++) {
    const room = rooms[(i + f) % rooms.length];
    if (room) room.files += 1;
  }

  // Bazen odada, bazen koridorda başla.
  const spawnInRoom = i % 4 === 2 && rooms.length > 0 ? rooms[0] : null;
  const spawn = spawnInRoom
    ? {
        x: spawnInRoom.side * (halfWidth + spawnInRoom.width * 0.45),
        z: spawnInRoom.z,
      }
    : { x: 0, z: MAX_Z - 1.3 };

  return {
    index: i + 1,
    length,
    halfWidth,
    height,
    maxZ: MAX_Z,
    minZ,
    exitZ: minZ + 0.12,
    rooms,
    totalFiles,
    // İlk aşamalar sıcak, sonrakiler soğuk ve karanlık.
    lampColor: i < 20 ? 0xffc98a : i < 35 ? 0xffdcc0 : 0xa8c4ff,
    fogDensity: Math.round((0.032 + i * 0.0004) * 10000) / 10000,
    spawn,
    subtitle: SUBTITLES[i % SUBTITLES.length] ?? "",
  };
}

/** Aşamadaki toplam dosya sayısı (arayüzde "DOSYA 0/3" için). */
export function levelFileCount(level: LevelConfig): number {
  return level.rooms.reduce((sum, room) => sum + room.files, 0);
}
