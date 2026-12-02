/**
 * Tek dosyalık oyunu üretir: `yetimhane.html`
 *
 * `standalone/entry.ts` giriş noktasını (oyun motoru + Three.js + hastane yatağı
 * modeli) tek bir IIFE paketine derler ve şablonun içine gömer. Sonuç dosya
 * hiçbir dış istek yapmaz; `file://` ile (çift tıklayarak) çalışır.
 *
 * Kullanım: npm run build:standalone
 */
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const templatePath = path.join(root, "standalone", "yetimhane.template.html");
const outPath = path.join(root, "yetimhane.html");
const MARKER = "/*__GAME_BUNDLE__*/";

const result = await build({
  entryPoints: [path.join(root, "standalone", "entry.ts")],
  bundle: true,
  format: "iife",
  minify: true,
  legalComments: "none",
  target: ["es2020"],
  // Model dosyası base64 data URL olarak paketin içine gömülür.
  loader: { ".usdz": "dataurl" },
  write: false,
});

const bundled = result.outputFiles?.[0]?.text;
if (!bundled) throw new Error("esbuild çıktı üretmedi.");

const template = await readFile(templatePath, "utf8");
if (!template.includes(MARKER)) {
  throw new Error(`Şablonda ${MARKER} işaretçisi bulunamadı.`);
}

// `</script>` dizisi erken kapanmayı tetiklemesin.
if (bundled.includes("</script")) {
  throw new Error("Paket içinde </script> var; kaçırılması gerekiyor.");
}

// replace'e fonksiyon veriyoruz: aksi halde koddaki `$&` gibi diziler
// "eşleşen metni ekle" anlamına gelir ve şablon işaretçisi kodun ortasına girer.
const html = template.replace(MARKER, () => bundled);

await writeFile(outPath, html, "utf8");

const mb = (Buffer.byteLength(html) / 1024 / 1024).toFixed(2);
console.log(`✓ yetimhane.html yazıldı (${mb} MB)`);
