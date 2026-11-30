# Ağababa Terminal

TLREF, TCMB fonlama maliyeti, BIST repo, hazine bonolarından yaklaşık TLREF OIS eğrisi, döviz/altın/Brent/XU100 ve Türkiye ekonomik takvimi tek sayfada.

Canlı sayfa: https://fatiheldes.github.io/tl-terminal/

- `index.html` otomatik üretilir; elle düzenleme. `python3 build.py` ile yeniden oluşturulur.
- `data/` bağlantılardan (TCMB EVDS, Borsa) gelen ham cevapları tutar; zamanlanmış görev hafta içi günde birkaç kez günceller.
- `data/bills_codes.txt` eğride kullanılan, vadesi dolmamış hazine bonolarının EVDS seri kodlarıdır.
- Yaklaşık OIS değerleri gerçek swap kotasyonu değildir; bono fiyatlarından türetilir.
- `vendor/d3.min.js`: D3 v7 (ISC lisansı, `vendor/d3-LICENSE`).

## Kasım 2026 eklemeleri

- **T · SHIPPING** (`src/ship.js`): IMF PortWatch'tan (tarayıcıdan, canlı) Türkiye liman çağrıları, deniz yolu ihracat/ithalat tonajı, boğaz ve kanal geçişleri; VesselFinder canlı AIS haritası. PortWatch verisi her gün GitHub Actions ile (`.github/workflows/portwatch.yml` → `scripts/portwatch.py` → `data/portwatch.txt`) çekilir ve sayfaya gömülür; dosya yoksa sayfa tarayıcıdan canlı sorgulamayı dener. Elle çalıştırmak için Actions › PortWatch snapshot › Run workflow.
- **3 · FX › FLOW** (`src/ext.js`): yabancı DİBS akışı, fiyat etkisinden arındırılmış yabancı hisse akışı tahmini, brüt ve swap hariç rezerv. Mevcut `nonres`, `reserves`, `fxops`, `usd`, `xu100_hist` dosyalarıyla çalışır.
- **ALERT şeridi** (`src/ext.js`): kur, BIST, TLREF, rezerv, yabancı akış, boğaz trafiği ve navlun eşiklerini aşan hareketler; isteğe bağlı masaüstü bildirimi.
- **K · KAAN**: Galatasaray versiyonu.

### Zamanlanmış göreve eklenecek veri dosyaları

Dosya yoksa ilgili panel "veri bekleniyor" yazar, sayfa bozulmaz.

| Dosya | Bağlantı çağrısı | Kullanan panel |
| --- | --- | --- |
| `data/nav_q.txt` | Borsa `get_quote` · market `us` · `BDRY, BWET, ZIM, MATX, DAC, SBLK, FRO` (kq.txt ile aynı biçim) | SHIPPING › NAVL |
| `data/nav_h.txt` | Borsa geçmiş veri · aynı semboller · 1 yıl, günlük ya da haftalık (kh1y.txt ile aynı biçim: `symbol`, `data` JSON) | SHIPPING › NAVL |
| `data/trade.txt` | EVDS `get_series_data` · aylık · TÜİK toplam ihracat ve ithalat (USD), son 36 ay | SHIPPING › DTIC A/B |

`trade.txt` sütunları adla eşleşir: adında `IHRACAT` geçen sütun ihracat, `ITHALAT` geçen ithalat sayılır (birim değer/miktar endeksleri hariç), birim otomatik ölçeklenir. Önerilen seriler `TP.IHRACATBEC.9999` ve `TP.ITHALATBEC.9999`; EVDS'de `search_series "ihracat BEC"` ile doğrulanmalı.
