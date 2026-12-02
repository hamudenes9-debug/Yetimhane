/**
 * Tek dosyalık sürümün giriş noktası.
 *
 * Motor ve Three.js tek pakete derlenir; hiçbir dış istek yapılmaz.
 */
import { createGame } from "../src/game/engine";

const mount = document.getElementById("game-root");

if (mount) {
  createGame({ mount });
}
