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

### SHIPPING veri dosyaları

Üç dosya da GitHub Actions ile otomatik güncellenir; elle bir şey yapmak gerekmez (ayrıntı: `UPDATE.md` §7). Dosya yoksa ya da bozulursa ilgili panel "veri bekleniyor" yazar, sayfa bozulmaz.

| Dosya | İçerik | Güncelleyen | Sıklık | Kullanan panel |
| --- | --- | --- | --- | --- |
| `data/nav_q.txt` | `BDRY, BWET, ZIM, MATX, DAC, SBLK, FRO` anlık fiyatları (yfinance) | `scripts/quotes.py` | Hafta içi 09:00–22:15, 15 dk'da bir | SHIPPING › NAVL |
| `data/nav_h.txt` | Aynı sembollerin 1 yıllık geçmişi (yfinance) | `scripts/market.py` (`feeds.yml`) | Hafta içi saat başı | SHIPPING › NAVL |
| `data/trade.txt` | TÜİK aylık toplam ihracat ve ithalat (bin USD), son 36 ay (EVDS `TP.IHRACATBEC.9999`, `TP.ITHALATBEC.9999`) | `scripts/evds.py` (`daily.yml`) | Hafta içi 10:05 ve 16:05 | SHIPPING › DTIC A/B |

`trade.txt` sütunları adla eşleşir: adında `IHRACAT` geçen sütun ihracat, `ITHALAT` geçen ithalat sayılır (birim değer/miktar endeksleri hariç), birim otomatik ölçeklenir. TÜİK bir ayın verisini ertesi ayın sonunda yayımladığı için dosyadaki son ay genellikle iki ay öncesidir.

Elle yeniden üretmek için: `python3 scripts/quotes.py nav_q`, `python3 scripts/market.py nav_h`, `python3 scripts/evds.py trade` (secret `EVDS_API_KEY` gerekir).

## Aralık 2026 eklemeleri

- **Economics › INFL 7–12, GDP 4–6** (`src/ecocore.js`, `scripts/ecocore.py` → `data/eco_core.txt`): mevsimsellikten arındırılmış medyan ve budanmış ortalama enflasyon, yayılım endeksi, TÜİK m.a. B/C ve 3 aylık yıllıklandırılmış eğilim, özel kapsamlı TÜFE alt grupları, Yİ-ÜFE ana sanayi grupları ve 12 aylık ortalama; tarım hariç GSYİH, nihai yurt içi talep, çekirdek hizmetler, harcama tarafı katkılar. Hesap `makro/tuik` ve `makro/data` içindeki veriden yapılır; `ecocore.yml` her Makro TUIK / Makro EVDS çalışmasından sonra ve günde bir kez çalışır.
- **DATA › XPLR · Data explorer** (`makro/explorer.html`, katalog `makro/explorer/catalog.json` ← `scripts/catalog.py`): terminalde saklanan tüm ekonomik veri (TCMB · EVDS, BDDK, TBB, TÜİK; ~1.750 tablo) tek ekranda. Kaynak › bölüm › alt bölüm › tablo › seri seçimi, tablo içinde alt kırılım filtreleri; serileri kaynak ve frekans fark etmeksizin karşılaştırma; seri başına çizgi/çubuk/alan/nokta, sol/sağ eksen; önceki gözlem, gün, hafta, ay, çeyrek, yıla göre değişim, hareketli ortalama; frekans dönüşümü (ortalama, dönem sonu, toplam); formüller (`A/B*100`, `yoy(A)-yoy(B)`, `ma(pct(A),3)`, `q()`/`ann()` …); =100, log, yığılmış çubuk; CSV/SVG; bağlantı ve kayıtlı görünümler. Katalog `ecocore.yml` ile her veri yenilemesinden sonra güncellenir.

## A · ANALYSIS › DCF (Aralık 2026)

Hisse analizi ve değerleme: `src/analiz.js`, veri `data/dcf/` ← `scripts/dcfdata.py` (`.github/workflows/dcf.yml`, hafta içi günde iki kez yeni bilanço açıklayanlar, pazar günü tam yenileme).
- **Veri:** BIST (BIST 100 + BIST Tüm, ~560 hisse) KAP tabloları İş Yatırım MaliTablo servisinden (son çeyrek + 6–7 yıl sonu); ABD (Nasdaq-100 + büyük ABD hisseleri, ~516) Yahoo Finance temel veri serisinden (`SEC_USER_AGENT` sırrı tanımlanırsa SEC XBRL); fiyat, piyasa değeri, sektör TradingView; beta XU100 / S&P 500'e karşı 2 yıllık haftalık regresyon; piyasa girdileri (TR/ABD 10Y, CDS, TCMB Piyasa Katılımcıları Anketi, TÜFE) depodaki dosyalardan.
- **Sayfa:** borsa › evren › sektör › arama ile hisse seçimi; verilerden üretilen şirket özeti; standart finansal geçmiş (UMS 29 için TÜFE ile reel büyüme); gerekçeli önerilen varsayımlar (hepsi değiştirilebilir); FCFF DCF (sanayi) veya artık gelir modeli (banka, sigorta, satış geliri olmayan holding); senaryolar (olasılık ağırlıklı); WACC×g ve büyüme×marj duyarlılık tabloları; ters DCF; sektör çarpanlarıyla karşılaştırma ve football field; CFI düzeninde otomatik dolan şablon ve canlı formüllü Excel (`vendor/xlsx.mini.min.js`, yalnız indirirken yüklenir).
- **Yöntem notları:** TL modelde sermaye maliyeti USD bazında kurulur (ABD 10Y + β × (Damodaran ERP + CDS × 1,5)) ve her yıl enflasyon farkıyla TL'ye çevrilir; uç dönemde yeniden yatırım oranı = reel büyüme / reel RONIC.
