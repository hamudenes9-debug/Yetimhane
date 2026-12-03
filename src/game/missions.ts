/**
 * Aşama görevleri.
 *
 * Dört görev var ve mekanikleri gerçekten farklı:
 *
 * - **Dosya**: odalarda eşya topla (basılı tutarak ara)
 * - **Şalter**: elektriği kes (ışıklar söner → nöbetçi daha az görür)
 * - **Anahtar**: tek bir anahtar bul
 * - **Sessiz**: hiçbir şey toplamadan, nöbetçiye yakalanmadan kapıdan geç
 *
 * Döngü her adımda tipi değiştirir; ardışık iki aşama asla aynı görevi vermez.
 */

export type MissionKind = "files" | "key" | "switches" | "sneak";

export interface Mission {
  kind: MissionKind;
  /** Toplanması gereken hedef sayısı (Sessiz görevinde 0). */
  count: number;
  /** HUD'da görünen kısa etiket. */
  label: string;
  /** Aşama başında gösterilen görev adı. */
  title: string;
  /** Tek cümlelik açıklama. */
  hint: string;
}

export const TOTAL_MISSIONS = 4;

/** Sıra önemli: ardışık aşamalar farklı görev tipi alsın. */
const CYCLE: MissionKind[] = ["files", "switches", "key", "sneak"];

/** Bu aşamada kaç oda var? `levels.ts` ile aynı kural. */
function roomCountFor(index: number): number {
  const i = Math.max(0, index - 1);
  return Math.min(5, 2 + Math.floor(i / 5));
}

/**
 * Aşamanın görevini üretir. Tamamen deterministik.
 *
 * @param index 1 tabanlı aşama numarası.
 */
export function missionFor(index: number): Mission {
  const i = Math.max(0, Math.min(index, 20) - 1);
  const kind = CYCLE[i % CYCLE.length] ?? "files";
  const rooms = roomCountFor(index);

  switch (kind) {
    case "key": {
      return {
        kind,
        count: 1,
        label: "ANAHTAR",
        title: "Anahtarı bul",
        hint: "Odalardan birinde saklı demir anahtar var. Nöbetçiye yakalanmadan bul.",
      };
    }
    case "switches": {
      const count = Math.min(4, rooms, 2 + Math.floor(i / 10));
      return {
        kind,
        count,
        label: "ŞALTER",
        title: "Elektriği kes",
        hint: `${count} odadaki şalteri indir. Işıklar sönünce nöbetçi seni daha zor görür.`,
      };
    }
    case "sneak": {
      return {
        kind,
        count: 0,
        label: "SESSİZ",
        title: "Görünmeden geç",
        hint: "Toplanacak bir şey yok. Kapı açık — nöbetçiye yakalanmadan koridoru geç.",
      };
    }
    default: {
      const count = Math.min(4, rooms, 1 + Math.floor(i / 7));
      return {
        kind: "files",
        count,
        label: "DOSYA",
        title: "Dosyaları topla",
        hint: `${count} dosya odalarda bir yerde. Hepsini topla, sonra kapıya git.`,
      };
    }
  }
}

/** HUD/ilerleme için 0–1 arası tamamlanma oranı. */
export function missionProgress(taken: number, total: number): number {
  if (total <= 0) return 1;
  return Math.min(1, Math.max(0, taken / total));
}
