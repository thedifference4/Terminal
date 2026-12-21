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
- **Yeniden tasarım (Aralık 2026):** ekran sekmeli: 1 Valuation summary · 2 Financials · 3 Assumptions · 4 Intrinsic models (FCFF · FCFE · APV · Dividend discount · Residual income) · 5 Market multiples · 6 Risk & expectations · 7 Template & Excel. Tüm yöntemler aynı tahmin üzerinde: FCFE (net kâr − net yatırım + net borçlanma; kaldıraç sabit, borç satışla büyür), APV (kaldıraçsız değer βu ile + faiz vergi kalkanı), çok aşamalı DDM (dağıtım oranı bugünden olgunluktaki 1 − g/ROE'ye) ve kapalı formüller (Gordon, iki aşamalı, H-model, ima edilen büyüme), artık gelir (temiz artık, dağıtım = FCFE; kalıcılık ω seçilebilir; UMS 29 şirketlerinde defter TÜFE ile endeksli, sermaye maliyeti Ke − enflasyon, net kâra parasal kazanç), gerekçeli çarpanlar (öncü/cari F/K, PD/DD, F/S; normalleştirilmiş ROE), benzerler (aynı alt sektör, medyan, harmonik ve ağırlıklı harmonik ortalama, çeyrekler), PVGO, PEG, PRAT sürdürülebilir büyüme. Yöntem uygunluğu CFA kriterleriyle puanlanır (temettü politikası, FCFE/FCFF işareti, kaldıraç değişimi); ağırlıklı adil değer = temel ağırlık × uygunluk (düzenlenebilir); football field tüm yöntemleri ±1 puan iskonto oranı aralığıyla gösterir. Excel'e "All methods" ve "Equity models" sayfaları eklendi.
- **Damodaran bağlantısı (DCF 3 ve DCF 9):** sektör ortalamaları `data/acad/ref.json` dosyasından gelir (BIST için gelişen piyasalar, ABD için ABD tablosu; TradingView sektörü → Damodaran sektörü eşlemesi `DAMIND`, ekranda elle değiştirilebilir). Varsayımlarda aşağıdan-yukarı beta (kaldıraçsız β × [1 + (1 − t) D/E]; regresyon yoksa öneri budur), Damodaran'ın Türkiye ülke risk primi (derece ve CDS bazlı) ve faiz karşılama oranından sentetik kredi notu / prim (ABD'de öneri budur) “kullan” bağlantısıyla gelir. Olgun piyasa ÖSP ve oynaklık çarpanı `market.json`'a Damodaran'ın güncel ülke risk dosyasından yazılır. DCF 9: marj, getiri, yatırım, işletme sermayesi, kaldıraç, beta, sermaye maliyeti ve çarpanlarda şirket / sektör karşılaştırması ile çarpanlardan çıkan fiyatlar.

## O · PORTFOLIO (Aralık 2026)

Yeni üst sekme (kısayol O). PORT (Markowitz; getiri tahmini artık varsayılan olarak sepet ortalamasına yarı yarıya daraltılır), MC (Monte Carlo; blok bootstrap ve Student t eklendi) ve BL (Black-Litterman; δ piyasadan ERP/σ² ile hesaplanabilir) Analysis'ten buraya taşındı. Yeni sekmeler: RISK (parametrik / tarihsel / Monte Carlo VaR ve CVaR, bileşen VaR, Kupiec geriye dönük test, Fama-French faktörleriyle tarihsel stres senaryoları), FACT (FF3/FF5 + momentum regresyonları, getiri ve risk ayrıştırması, aktif maruziyet, APT), ACTV (aktif yönetimin temel yasası, optimal aktif risk, gerçekleşen IR / TE / Jensen / M²), BTST (yürüyen pencere ile dağılım kuralı testi, maliyet, devir, senaryolar, duyarlılık ızgarası), MACRO (FRED: getiri eğrisi, reel faiz, başabaş, vade primi, kredi spreadleri, çıktı açığı, döngü evresi; `scripts/fred.py` → `data/fred.json`, iş akışı "FRED macro"), ALT (alternatiflerle varlık dağılımı, faktör tabanlı kovaryans, desmoothing, Takahashi-Alexander likidite planı), ETF (izleme farkı / hatası, toplam elde tutma maliyeti). Ortak çekirdek `src/pfcore.js`: sepet PORT ile ortak, ağırlık seçimi ve gösterge tüm sekmelerde aynı.

## A · ANALYSIS › DCF · uzun finansal geçmiş (Aralık 2026)

BIST şirketlerinde "2 Financials" tablosu ve grafiği 2008'den bugüne gider: `scripts/mtdeep.py` düzenli dosyadaki (son 7 yıl sonu) yıllardan eski yıl sonlarını İş Yatırım MaliTablo'dan bir kez çeker → `data/dcf/deep/SYM.json` (iş akışı "Deep statements": pazar günleri yalnız dosyası olmayan yeni şirketleri çeker; elle `ALL` ya da sembol listesi). Değerleme modeli son yılları kullanmaya devam eder; uzun geçmiş yalnız tabloda/grafikte, "full / last 7 years" düğmesiyle.

## A · ANALYSIS › VCR · Değer yaratma (Aralık 2026)

Şirket, sektör ya da borsanın tamamı (BIST / US) için ROIC, RONIC ve WACC, gerçekleşen reel büyüme, gerçekleşen ve gereken yeniden yatırım oranı, firma değerinden hisse değerine köprü ve borç vergi kalkanı (APV) zaman içinde; her ölçü sektör medyanı, çeyrekleri, yüzdelik sırası ve borsa medyanıyla. Veri: `scripts/valcr.py` (DCF iş akışında `dcfdata.py`'den sonra çalışır, ağ kullanmaz) → `data/dcf/vc.json`. Şirketin ileriye dönük APV tablosu ve model köprüsü DCF motorundan (`window.TTdcfCompute`) DCF sayfasının varsayımlarıyla gelir. TL raporlarında yalnız UMS 29 yılları (FY2023+) kullanılır.

## A · ANALYSIS › REF · Araştırma verisi (Aralık 2026)

Aswath Damodaran (NYU Stern) ve Kenneth French (Dartmouth) veri kütüphaneleri: `src/acad.js`, veri `data/acad/` ← `scripts/academic.py` (`.github/workflows/acad.yml`, haftalık pazartesi; elle `which=all|dam|ff`).
- **Damodaran:** güncel veri sayfasındaki tüm Excel dosyaları (~246 dosya, 8 bölge: ABD, Avrupa, Japonya, Avustralya/YZ/Kanada, gelişen piyasalar, Çin, Hindistan, küresel), her sayfa eksiksiz. Ekran: veri seti aileleri (risk ve iskonto oranları, nakit akışı ve getiriler, büyüme, sermaye yapısı ve temettü, çarpanlar, piyasa) › bölge › sayfa; sıralanabilir/filtrelenebilir tablo, üstteki girdi ve notlar, seçili sütun için çubuk grafik (zaman serilerinde çizgi), seçili satırın tüm bölgelerde karşılaştırması, Türkiye satırı vurgulu, ülke risk dosyasında Türkiye kartları ve arşiv sürümleri, CSV.
- **Fama-French:** veri kütüphanesindeki tüm CSV dosyaları (faktörler, sektör portföyleri, tek ve çift değişkenli sıralamalar, uluslararası, kırılım noktaları; günlük veri yalnız faktör dosyalarında — GitHub Pages 1 GB sınırı nedeniyle tablolar gzip). Ekran: kategori › dosya › tablo › seri; 1 birimin büyümesi (log), getiriler, kayan 3 yıllık getiri, düşüş; dönem seçimi; yıllık bileşik/ortalama getiri, oynaklık, Sharpe (portföylerde FF RF üzerinden), t-istatistiği, en kötü/en iyi, maksimum düşüş, çarpıklık; korelasyon matrisi; CSV. Tüm tablolar DATA › XPLR'de de (kaynak FF).
- `data/acad/ref.json`: DCF ekranının kullandığı derli toplu özet (4 bölgenin sektör ortalamaları, ülke risk primleri, sentetik not tabloları).

### VCR genişletme (Aralık 2026)
- BIST geçmişi FY2009'a uzadı (data/dcf/deep 2008+ tabloları). FY2021'e kadar tarihi maliyetli yıllar yaklaşık reel hesaplanıyor; FY2022 (IAS 29 karşılaştırmalı) komşularıyla karşılaştırılmıyor. Yüksek enflasyonlu yıllar grafiklerde gölgeli.
- Tarihsel WACC (yıl sonu ABD 10y, Damodaran implied ERP, Moody's notundan ülke primi, piyasa değeri ağırlıkları), ekonomik spread ve ekonomik kâr (VCR 9).
- F/K ve FD/NOPAT geçmişi (VCR 10), fiyatın ima ettiği büyüme ve value-driver tablosu (VCR 11). Yıl sonu fiyatları: scripts/pxyear.py → data/dcf/pxy.json ("VCR year-end prices" iş akışı, cumartesi).
- Dönem seçici: tüm yıllar / son 10 / son 5.

### A · ANALYSIS › FCST — tahminin yapı taşları (Aralık 2026)
- Şirket ya da sektör için: hasılatı neyin sürüklediği (reel büyüme vs sektör sürücüleri, korelasyon / β / R², gecikme seçimi), fiyat–hacim ayrımı, sektör payı, FAVÖK/FVÖK marjı geçmişi ve sektör çeyrekleri, rakip tablosu, 5 yıllık hasılat ve FAVÖK kurgusu (reel büyüme = α + β × sürücü, enflasyon TCMB anketi).
- Sürücüler `data/dcf/drv.json` (scripts/drivers.py): Türkiye EVDS tabloları `data/drv_cpi|ipi|ppi|card|km|fx.txt` (TÜFE ana grupları, NACE sanayi üretimi ve ÜFE, BKM sektörel kartlı harcama, Kartmetre, USD/EUR aylık ortalama; günlük EVDS işiyle güncellenir), ABD `data/fred_drv.json` (fred.py, FRED_API_KEY gerekir). Sektör/endüstri → sürücü eşlemesi drivers.py içinde (MAP, SECTOR).
- Marjlar `vc.json` içinde (om, em). evds.py: tablo dosyasında `Frekans: 5` satırı varsa seriler aylık ortalama çekilir.
