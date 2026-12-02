/**
 * Dayanıklılık (stamina).
 *
 * Koşmak sınırlı: bar doluysa koşabilirsin, boşalınca durmak zorundasın.
 * Bar **2,5 saniyede** yeniden dolar. Saf mantık — render'dan bağımsız,
 * bu yüzden doğrudan test edilebilir.
 */

/** Barın dolması için gereken süre (saniye). */
export const STAMINA_REFILL_SECONDS = 2.5;

/** Dolu barın koşarken tükenme süresi (saniye). */
export const STAMINA_DRAIN_SECONDS = 3;

/** Koşmaya yeniden başlamak için gereken en az doluluk. */
export const STAMINA_RESTART_THRESHOLD = 0.25;

export interface Stamina {
  /** 0 (boş) – 1 (dolu). */
  value: number;
  /** Yorulduktan sonra eşiğe kadar dinlenene dek koşamaz. */
  exhausted: boolean;
}

export function createStamina(): Stamina {
  return { value: 1, exhausted: false };
}

/**
 * Durumu bir kare ilerletir.
 *
 * @param stamina   Mevcut durum (yerinde güncellenir).
 * @param delta     Geçen süre (saniye).
 * @param wantsRun  Oyuncu koşmak istiyor mu (Shift / joystick sonuna kadar)?
 * @returns Bu karede gerçekten koşuluyor mu?
 */
export function stepStamina(stamina: Stamina, delta: number, wantsRun: boolean): boolean {
  const dt = Math.max(0, Math.min(delta, 0.25));

  if (wantsRun && !stamina.exhausted && stamina.value > 0) {
    stamina.value = Math.max(0, stamina.value - dt / STAMINA_DRAIN_SECONDS);
    if (stamina.value === 0) {
      stamina.exhausted = true;
    }
    return true;
  }

  stamina.value = Math.min(1, stamina.value + dt / STAMINA_REFILL_SECONDS);

  if (stamina.exhausted && stamina.value >= STAMINA_RESTART_THRESHOLD) {
    stamina.exhausted = false;
  }

  return false;
}
