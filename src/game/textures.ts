/**
 * Prosedürel dokular.
 *
 * Hiçbir görsel dosyası indirilmez: zemin karoları ve duvar sıvası çalışma
 * anında 2B tuval üzerinde çizilip doku olarak kullanılır. Böylece oyun tek
 * dosya kalır ama düz renkli kutulardan daha "yer" gibi görünür.
 *
 * Canvas 2B bağlamı olmayan ortamlarda (jsdom) `null` döner; motor düz renge
 * geri düşer.
 */
import * as THREE from "three";

function createCanvas(size: number): CanvasRenderingContext2D | null {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  if (!canvas.getContext) return null;
  try {
    return canvas.getContext("2d");
  } catch {
    return null;
  }
}

function finish(
  context: CanvasRenderingContext2D,
  repeatX: number,
  repeatY: number,
): THREE.Texture {
  const texture = new THREE.CanvasTexture(context.canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 4;
  return texture;
}

/** Deterministik gürültü — aynı aşama her zaman aynı görünsün. */
function noise(seed: number): () => number {
  let state = seed * 9301 + 49297;
  return () => {
    state = (state * 9301 + 49297) % 233280;
    return state / 233280;
  };
}

/**
 * Kare karo zemin (koridor/oda).
 *
 * @param base   Karonun rengi (0xRRGGBB)
 * @param grout  Derz rengi
 * @param tiles  Bir doku boyunca kaç karo
 * @param seed   Gürültü tohumu
 */
export function tileTexture(
  base: number,
  grout: number,
  tiles = 2,
  seed = 7,
  repeatX = 4,
  repeatY = 4,
): THREE.Texture | null {
  const context = createCanvas(256);
  if (!context) return null;

  const size = 256;
  const random = noise(seed);
  const cell = size / tiles;

  context.fillStyle = `#${base.toString(16).padStart(6, "0")}`;
  context.fillRect(0, 0, size, size);

  // Kare kare hafif ton farkı
  for (let ty = 0; ty < tiles; ty++) {
    for (let tx = 0; tx < tiles; tx++) {
      const shade = 0.9 + random() * 0.2;
      context.fillStyle = `rgba(255,255,255,${((shade - 1) * 0.35).toFixed(3)})`;
      context.fillRect(tx * cell, ty * cell, cell, cell);
    }
  }

  // Derzler
  context.strokeStyle = `#${grout.toString(16).padStart(6, "0")}`;
  context.lineWidth = 3;
  for (let n = 0; n <= tiles; n++) {
    const p = n * cell;
    context.beginPath();
    context.moveTo(p, 0);
    context.lineTo(p, size);
    context.moveTo(0, p);
    context.lineTo(size, p);
    context.stroke();
  }

  // Kırıntı/leke
  for (let n = 0; n < 220; n++) {
    const alpha = random() * 0.09;
    context.fillStyle = `rgba(0,0,0,${alpha.toFixed(3)})`;
    const r = 1 + random() * 2.5;
    context.beginPath();
    context.arc(random() * size, random() * size, r, 0, Math.PI * 2);
    context.fill();
  }

  return finish(context, repeatX, repeatY);
}

/**
 * Duvar sıvası: düz renk + ince benek + alt tarafta rutubet lekesi.
 */
export function plasterTexture(
  base: number,
  seed = 11,
  repeatX = 3,
  repeatY = 2,
): THREE.Texture | null {
  const context = createCanvas(256);
  if (!context) return null;

  const random = noise(seed);
  context.fillStyle = `#${base.toString(16).padStart(6, "0")}`;
  context.fillRect(0, 0, 256, 256);

  for (let n = 0; n < 900; n++) {
    const light = random() > 0.5;
    context.fillStyle = light
      ? `rgba(255,255,255,${(random() * 0.05).toFixed(3)})`
      : `rgba(0,0,0,${(random() * 0.07).toFixed(3)})`;
    context.fillRect(random() * 256, random() * 256, 1 + random() * 3, 1 + random() * 3);
  }

  // Altta rutubet
  const gradient = context.createLinearGradient(0, 200, 0, 256);
  gradient.addColorStop(0, "rgba(0,0,0,0)");
  gradient.addColorStop(1, "rgba(0,0,0,0.22)");
  context.fillStyle = gradient;
  context.fillRect(0, 190, 256, 66);

  return finish(context, repeatX, repeatY);
}

/** Halı dokusu (yatakhane/öğretmenler odası). */
export function carpetTexture(
  base: number,
  seed = 23,
  repeatX = 2,
  repeatY = 2,
): THREE.Texture | null {
  const context = createCanvas(128);
  if (!context) return null;

  const random = noise(seed);
  context.fillStyle = `#${base.toString(16).padStart(6, "0")}`;
  context.fillRect(0, 0, 128, 128);

  for (let n = 0; n < 2600; n++) {
    const light = random() > 0.5;
    context.fillStyle = light
      ? `rgba(255,255,255,${(random() * 0.09).toFixed(3)})`
      : `rgba(0,0,0,${(random() * 0.13).toFixed(3)})`;
    context.fillRect(random() * 128, random() * 128, 2, 1);
  }

  return finish(context, repeatX, repeatY);
}
