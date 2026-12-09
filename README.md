# OSM GO

Tek dosyalık, three.js tabanlı birinci şahıs nişancı oyunu: `OSMGO (4).html`.

## Çalıştırma

Dosyayı GitHub Pages'te veya herhangi bir statik sunucuda aç. Modeller `models/` klasöründen
göreli yolla yüklendiği için sayfayı doğrudan çift tıklayarak (`file://`) açmak yerine
sunucudan açmak gerekir.

```bash
python3 -m http.server 8000
# http://localhost:8000/OSMGO%20(4).html
```

## İçerik

- `models/AWP.glb`, `models/AK47.glb`, `models/KERAMBIT.glb` — markette satılan **çizimler** (görünüm).
  Silahların kendisi bedavadır; ilk açılışta varsayılan görünümler kullanılır.
- `models/HOSPITAL_BED.glb` — haritaya serpiştirilen hastane yatağı dekoru.
- `*.usdz` ve `key-01-photogrammetry-3d-scan.zip` — kaynak/arşiv dosyaları, oyun tarafından kullanılmaz.

## Market

Market yalnızca **ana menüde** bulunur (oyun içinde market yok).

| Ürün | Fiyat |
| --- | --- |
| Kerambit çizimi | $1.000.000 |
| AWP çizimi | $500.000 |
| AK-47 çizimi | $500.000 |
| Bandaj (stok) | $50 |

Alınan çizim markette ve ana menüdeki "ÇİZİMLER" panelinde **KUŞAN / ÇIKAR** ile açılıp kapatılır.

## Kontroller

WASD hareket · Shift koş · Boşluk zıpla · Sol tık ateş · Sağ tık dürbün · R şarjör ·
E envanter · 1-6 silah · M harita · C bandaj · ESC duraklat.

ESC menüsünde ve ana menüde **MOBİL KONTROL: AÇIK / KAPALI** anahtarı vardır; tercih tarayıcıda saklanır.
