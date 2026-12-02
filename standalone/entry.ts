/**
 * Tek dosyalık sürümün giriş noktası.
 *
 * Model `.usdz` olarak import edilir; esbuild bunu base64 data URL'e çevirip
 * paketin içine gömer, böylece HTML hiçbir dış istek yapmaz.
 */
import bedModelUrl from "../public/Hospital_Bed.usdz";

import { createGame } from "../src/game/engine";

const mount = document.getElementById("game-root");

if (mount) {
  createGame({ mount, bedModelUrl });
}
