# Veri güncelleme talimatı (Borsa MCP + EVDS MCP)

Bu repo bir statik sayfadır: `data/*.txt` dosyaları bağlantı çıktılarıdır, `python3 build.py` bunlardan `index.html` üretir.
Bir güncelleme turu = aşağıdaki dosyaları yenile → `data/asof.txt` → build → tarayıcı testi → commit → push (`main`).

## Genel kurallar
- Her dosya, ilgili aracın döndürdüğü metnin **aynısı** olarak yazılır (başlıklar, ```tsv blokları, "Bugünün tarihi", "(N satır.)" dahil). Biçim değişirse sayfa o paneli boş gösterir.
- Bir çağrı hata verirse o dosyaya dokunma; eski hali kalsın. Asla boş ya da hata metni yazma.
- `data/asof.txt`: tek satır, `GG.AA.YYYY SS:DD` (İstanbul saati, güncellemenin yapıldığı an).
- Build sonrası `index.html` içindeki her `<script>` bloğu sözdizimi hatasız olmalı; mümkünse sayfayı headless tarayıcıda açıp konsol hatası olmadığını kontrol et.
- Commit mesajı: `Data update GG.AA.YYYY SS:DD`.


## 0. Otomatik takvim (özet)
- cron-job.org → `heatmap.yml` (mode auto15 / auto20): hafta içi 09:00–22:15 her 15 dk fiyatlar (`scripts/quotes.py`: hisse, emtia, vadeli, FX, shipping…), ısı haritası; saat başı KAP (`kap.py` + `kapnews.py` → `kap.txt`); 20 dk'da bir ABD hacim taraması.
- `feeds.yml` saatlik (piyasa geçmişleri, getiri tabloları, VİOP, gündem, lig, KAP yedek), `daily.yml` 10:05/16:05 (EVDS, TEFAS), `portwatch.yml` 07:17, `makro-bddk.yml` 07:00, `makro-evds.yml` 08:15 (hafta içi).
- `feeds.yml` ayrıca `scripts/autodata.py hist bist cal`: haftalık 6 aylık geçmişler (`cmh*`, `fxh*`, `volh`, `us_yh`, `etf_h*`), `spxd`, `bist_hist`, `tech` ve ekonomik takvim (`cal_this`, `cal_next`, `cal_global`, doviz.com).
- `daily.yml` ayrıca `scripts/autodata.py fd`: fon kartları `fd1`–`fd6` (TEFAS yeni /api/funds servisleri).
- `fundamentals.yml` hafta içi 08:35: TEMEL sekmesi için `fa_bist.txt`, `fa_ndx.txt` (TradingView tarayıcısı).
- Elle kalanlar (web derlemesi, seyrek değişir): `cds`, `ratings`, `tr_ratings`, `wgb`, `news`, `bddk_liq`.
- `scripts/health.sh`: sekme bazında veri tazeliği; durum raporları bunu çalıştırır.
- Claude görevleri yalnız durum kontrol eder ve telefona bildirir; veri yazmaz.

## 1. Borsa MCP: anlık fiyat dosyaları (`get_quote`)
**Otomatik:** GitHub Actions (`feeds.yml` → `scripts/quotes.py`) bu dosyaları hafta içi her saat 09:20–19:20 ve 22:20'de yfinance'tan yeniler ve `asof.txt`'i yazar. Elle güncelleme gerekmez; yalnız bir dosya bozulursa `python3 scripts/quotes.py <dosya>` ya da Borsa MCP ile düzelt.
Dosyadaki `market:` ve `symbols:` satırları çağrının kendisidir. Çıktıyı olduğu gibi yaz.

| Dosya | market | Semboller |
| --- | --- | --- |
| `b30q1.txt` | bist | AEFES, AKBNK, ASELS, ASTOR, BIMAS, EKGYO, ENKAI, EREGL, FROTO, GARAN |
| `b30q2.txt` | bist | GUBRF, ISCTR, KCHOL, KRDMD, MGROS, PETKM, PGSUS, SAHOL, SASA, SISE |
| `b30q3.txt` | bist | TAVHL, TCELL, THYAO, TOASO, TRALT, TRMET, TTKOM, TUPRS, VAKBN, YKBNK |
| `bsq1.txt` | bist | XBANK, XUSIN, XHOLD, XELKT, XGMYO, XULAS, XKMYA, XMANA, XUTEK, XGIDA |
| `bsq2.txt` | bist | XINSA, XTRZM, XSGRT, XILTM, XTEKS, XMESY, XTAST, XUMAL, XKAGT, XFINK |
| `cmc_bz.txt` | us | BZG27.NYM, BZH27.NYM, BZJ27.NYM, BZK27.NYM, BZM27.NYM, BZN27.NYM, BZV27.NYM, BZF28.NYM |
| `cmc_cl.txt` | us | CLF27.NYM, CLG27.NYM, CLH27.NYM, CLJ27.NYM, CLK27.NYM, CLM27.NYM, CLU27.NYM, CLZ27.NYM, CLM28.NYM, CLZ28.NYM |
| `cmc_ng.txt` | us | NGF27.NYM, NGG27.NYM, NGH27.NYM, NGJ27.NYM, NGK27.NYM, NGN27.NYM, NGQ27.NYM, NGV27.NYM, NGX27.NYM, NGF28.NYM |
| `cmq1.txt` | us | CL=F, BZ=F, NG=F, RB=F, HO=F, GC=F, SI=F, HG=F, PL=F, PA=F |
| `cmq2.txt` | us | ZC=F, ZW=F, ZS=F, KC=F, SB=F, CC=F, CT=F, LE=F, ALI=F, TTF=F |
| `crypto.txt` | crypto | BTC-USD, ETH-USD |
| `etq1.txt` | us | SPY, QQQ, IWM, VTI, ACWI, EFA, EEM, VEA, VWO, VXUS |
| `etq2.txt` | us | XLK, XLF, XLE, XLV, XLI, XLY, XLP, XLU, XLB, XLC |
| `etq3.txt` | us | XLRE, SMH, IBIT, GLD, SLV, USO, VUG, VTV, SCHD, MTUM |
| `etq4.txt` | us | EWJ, EWG, EWU, FXI, INDA, EWZ, EWW, TUR, EWY, EZU |
| `futq.txt` | us | ES=F, NQ=F, YM=F, RTY=F, NKD=F, 6E=F, 6S=F, 6B=F, 6A=F, 6C=F |
| `futs1.txt` | us | ZQX26.CBT, ZQZ26.CBT, ZQF27.CBT, ZQG27.CBT, ZQH27.CBT, ZQJ27.CBT, ZQK27.CBT, ZQM27.CBT, ZQN27.CBT, ZQQ27.CBT |
| `futs2.txt` | us | SR3Z26.CME, SR3H27.CME, SR3M27.CME, SR3U27.CME, SR3Z27.CME, SR3H28.CME, SR3M28.CME, SR3U28.CME, SR3Z28.CME, ZT=F |
| `futs_spot.txt` | us | ^NDX |
| `fx.txt` | fx | USD, EUR, GBP, CHF, JPY, gram-altin, BRENT |
| `fxq1.txt` | us | EURUSD=X, GBPUSD=X, USDJPY=X, USDCHF=X, AUDUSD=X, USDCAD=X, USDCNY=X, USDTRY=X, EURTRY=X, USDBRL=X |
| `fxq2.txt` | us | USDMXN=X, USDZAR=X, USDINR=X, USDPLN=X, USDHUF=X, USDCZK=X, USDKRW=X, USDIDR=X, USDCLP=X, USDCOP=X |
| `gq1.txt` | us | ^IRX, ^FVX, ^TNX, ^TYX, TLT, IEF, SHY, EMB, EMLC, HYG |
| `gq2.txt` | us | LQD, BWX, BNDX, TIP, AGG, IGOV, JNK, VWOB, DX-Y.NYB, ^VIX |
| `gq3.txt` | us | 2YY=F, ZT=F, ZN=F, ZB=F, TUR, CEW |
| `kq.txt` | bist | FENER, GSRAY, BJKAS, TSPOR |
| `pmq1.txt` | us | BX, KKR, APO, ARES, CG, TPG, BAM, OWL, III.L, PGHN.SW |
| `pmq2.txt` | us | ARCC, OBDC, BXSL, FSK, MAIN, HTGC, GBDC, PSEC, BIZD, PSP |
| `pmq3.txt` | us | VNQ, REET, IGF, IPO, ARKK, PAVE, VNQI, SRVR |
| `pmqt.txt` | bist | ISGYO, TRGYO, ZRGYO, OZKGY, ISGSY, GOZDE, HDFGS, VERTU, KLGYO, SNGYO |
| `struct.txt` | us | ZQ=F, SR3=F, ZF=F, UB=F, MBB, VMBS, JAAA, CMBS, BKLN, FLOT |
| `us_quotes.txt` | us | SPY, QQQ, DIA, AAPL, NVDA, MSFT, TSLA |
| `usmm.txt` | us | BIL, SGOV, SHV, USFR, TFLO, MINT, JPST, ICSH, GBIL, TBLL |
| `volq1.txt` | us | ^VIX9D, ^VIX, ^VIX3M, ^VIX6M, ^VIX1Y, ^VVIX, ^SKEW, ^MOVE, ^VXN, ^VXD |
| `volq2.txt` | us | ^OVX, ^GVZ, ^VXEEM, ^VXTLT, ^VXSLV |
| `wiq1.txt` | us | ^GSPC, ^IXIC, ^DJI, ^RUT, ^GSPTSE, ^BVSP, ^MXX, XU100.IS |
| `wiq2.txt` | us | ^STOXX50E, ^GDAXI, ^FTSE, ^FCHI, ^IBEX, FTSEMIB.MI, ^AEX, ^SSMI |
| `wiq3.txt` | us | ^N225, ^HSI, 000001.SS, ^KS11, ^TWII, ^BSESN, ^AXJO, ^JKSE |
| `kq.txt` | bist | FENER, GSRAY, BJKAS, TSPOR |
| `bist_quotes.txt` | bist | THYAO, GARAN, AKBNK, YKBNK, ISCTR, ASELS, KCHOL, BIMAS, TUPRS, SISE |

## 2. Borsa MCP: diğerleri
**Otomatik:** GitHub Actions (`feeds.yml` → `scripts/market.py`) hafta içi her saat şunları yeniler: `usd`, `gold_hist`, `xu100_daily`, `xu100_hist`, `bist`, `gainers`, `losers`, `nav_h`, getiri tabloları (`etr*`, `wir*`, `b30r*`, `pmr*`, `pmrt`) ve `bsa*`; `nav_q` artık `scripts/quotes.py` içinde. Bunlara elle dokunma; bir dosya bozulursa `python3 scripts/market.py usd xu100 movers nav_h returns bsa` ile yeniden üret. Elle kalanlar: ekonomik takvim (`cal_*`) ve aşağıdaki web derlemeleri.
- `fx.txt`: `get_quote` market=fx, `USD, EUR, GBP, CHF, JPY, gram-altin, BRENT`.
- `bist.txt`: `get_index_data` code=XU100 market=bist.
- `gainers.txt` / `losers.txt`: `scan_stocks` index=XU100 preset=`big_gainers` / `big_losers`.
- Günlük geçmiş serileri (`usd.txt` USD fx, `gold_hist.txt` gram-altin fx, `xu100_daily.txt` XU100 bist): `get_historical_data` period=5d ile son günleri al; dosyada olmayan tarihleri satır olarak ekle, aynı tarih varsa satırı değiştir, `data_points:` sayısını ve `timestamp:` satırını güncelle. `xu100_hist.txt` haftalık barlardır: son haftanın kapanışını güncelle.
- `cal_this.txt` / `cal_next.txt` / `cal_global.txt`: `get_economic_calendar` (TR this_week, TR next_week, global this_week). Dosyanın sonundaki `period:` satırını koru.
- Getiri tabloları (`etr*`, `wir*`, `b30r*`, `bsa*`, `pmr*`): `compare_assets`; pencere ve varlıklar dosyanın `window:` ve `resolved:` satırlarındadır. Pencereyi bugüne kaydır (1w=7 gün, 1m=1 ay, 3m, ytd=yılbaşı, 1y). Zaman kalmazsa bunları atla.
- `fq*` / `fd*` / `fmm` / `fdebt` (TEFAS) ve `*_h*`, `cmh*`, `fxh*`, `spxd`, `volh`, `us_yh`, `bist_hist`, `tech`, `cmc_*`, `futs*`: önceki biçimi birebir koruyabiliyorsan güncelle, emin değilsen dokunma.
- `news`, `wgb`, `cds`, `ratings`, `tr_ratings`: web kaynaklı elle derlenmiş dosyalar; güncelleme turunda dokunma.

## 3. EVDS MCP (`get_series_data`, full_data=true)
**Otomatik:** GitHub Actions (`daily.yml` → `scripts/evds.py`, secret `EVDS_API_KEY`) `| Tarih |` tablolu tüm dosyaları hafta içi 10:05 ve 16:05'te birleştirerek yeniler. Elle güncelleme yalnız script bir dosyada hata verirse.
Dosyadaki `| Tarih | ...` başlığı seri listesidir. Sütun adlarında `_` → `.` yapıp kodları `-` ile birleştirerek tek çağrıda iste (ör. `TP.BISTTLREF.ORAN-TP.APIFON4-TP.AOFOBAP`). `YEARWEEK` bir seri değildir, istekten çıkar. Kod hata verirse `data/bills_codes.txt` / `data/bond_codes.txt` içindeki gerçek kodları ya da `list_series` aramasını kullan.
Yalnızca son günleri iste (günlük: son 5 gün, haftalık: son 3 hafta, aylık: son 3 ay) ve **dosyaya birleştir**: aynı tarihli satırı değiştir, yeni tarihleri sona ekle, `Bugünün tarihi:` ve `(N satır.)` satırlarını güncelle. Boş hücreli (henüz yayımlanmamış) satırları, dolu hali gelince değiştir.

| Dosya | Seriler |
| --- | --- |
| `bills.txt` | TP_TRB100227T13, TP_TRB170327T15 |
| `bills_hist.txt` | TP_TRB230725T15, TP_TRB110326T12, TP_TRB170626T13, TP_TRB170327T15, TP_TRB100227T13 |
| `bonds.txt` | TP_TRT100227T13, TP_TRT131027T36, TP_TRT150328T24, TP_TRT081128T15, TP_TRT120929T12, TP_TRT021030T18, TP_TRT160431T35, TP_TRT051033T12, TP_TRT270934T18 |
| `coupons1.txt` | TP_TRT100227T13_ORAN, TP_TRT131027T36_ORAN, TP_TRT150328T24_ORAN, TP_TRT081128T15_ORAN, TP_TRT120929T12_ORAN |
| `coupons2.txt` | TP_TRT160431T35_ORAN, TP_TRT021030T18_ORAN, TP_TRT051033T12_ORAN, TP_TRT270934T18_ORAN |
| `cr_loans.txt` | TP_HPBITABLO6_1, TP_HPBITABLO6_2, TP_HPBITABLO6_3, TP_HPBITABLO6_7, TP_HPBITABLO6_11, TP_HPBITABLO6_16, TP_HPBITABLO6_20, TP_HPBITABLO6_33, TP_HPBITABLO6_50, TP_HPBITABLO6_55 |
| `cr_rates.txt` | TP_KTFTUK, TP_KTF101, TP_KTF11, TP_KTF12, TP_KTF17, TP_KTF18, TP_KTF17_USD, TP_KTF17_EUR, TP_TRY_MT06, TP_USD_MT06 |
| `debt.txt` | TP_DIBSVADE_C5_ST, TP_DIBSVADE_C3_ST, TP_EBONDYAZDEG_ST, TP_YIOSBAYAZDEG_S11T, TP_YIOSBAYAZDEG_S122T, TP_YIOSBAYAZDEG_S125T, TP_YIOSBAYAZDEG_S126T, TP_YDOSBAYAZDEG_S11T, TP_YDOSBAYAZDEG_S122T |
| `eco_act.txt` | TP_TSANAYMT2021_BCD, TP_TSANAYMT2021_C, TP_KKO_MA, TP_GY1_N2, TP_TG2_Y01, TP_TIG08, TP_TIG06, TP_TIG07 |
| `eco_cpi.txt` | TP_TUKFIY2025_GENEL, TP_FE25_OKTG03, TP_FE25_OKTG04, TP_FE25_OKTG09, TP_FE25_OKTG10, TP_FE25_OKTG18, TP_FE25_OKTG23, TP_FE25_OKTG24, TP_TUFE1YI_T1, TP_KFE_TR |
| `eco_ext.txt` | TP_HARICCARIACIK_K1, TP_HARICCARIACIK_K4, TP_HARICCARIACIK_K7, TP_HARICCARIACIK_K8, TP_HARICCARIACIK_K10, TP_KB_GEN01, TP_KB_GEN12, TP_KB_GEN17, TP_KB_GEN34, TP_KB_GEN35 |
| `eco_gdp.txt` | TP_GSYIH60_HY_B1GQ, TP_GSYIH60_HY_P311, TP_GSYIH60_HY_P32, TP_GSYIH60_HY_P51G, TP_GSYIH60_HY_P6, TP_GSYIH60_HY_P7 |
| `frn.txt` | TP_TRT020130T19, TP_TRT050630T11, TP_TRT110930T36, TP_TRT160431T19, TP_TRT100332T15 |
| `frn_coupons.txt` | TP_TRT020130T19_ORAN, TP_TRT050630T11_ORAN, TP_TRT110930T36_ORAN, TP_TRT160431T19_ORAN, TP_TRT100332T15_ORAN |
| `funding.txt` | TP_APIFON1_TOP, TP_APIFON2_TOP, TP_APIFON3, TP_IHBAP |
| `fxops.txt` | TP_SWAPTEKTAR_SWAPKSTOKUSDTUTAR, TP_SWAPTEKTAR_BISWAPSTOKUSDTUTAR, TP_SWAPTEKTAR_SWAPASTOKUSDTUTAR, TP_SWAPTEKTAR_TOTALSTOKALIMYONLU, TP_SWAPTEKTAR_TOTALSTOKSATIMYONLU, TP_TLUZVADDOV_S1, TP_TLUZVADDOV_S2, TP_TLUZVADDOV_S3 |
| `gca.txt` | TP_IMFCA_USA, TP_IMFCA_DEU, TP_IMFCA_GBR, TP_IMFCA_JPN, TP_IMFCA_CHN, TP_IMFCA_BRA, TP_IMFCA_MEX, TP_IMFCA_ZAF, TP_IMFCA_IND, TP_IMFCA_CZE, TP_IMFCA_POL, TP_IMFCA_HUN, TP_IMFCA_KOR, TP_IMFCA_IDN, TP_IMFCA_TUR |
| `gcpi.txt` | TP_IMFCPIND_USA, TP_IMFCPIND_DEU, TP_IMFCPIND_GBR, TP_IMFCPIND_JPN, TP_IMFCPIND_CHN, TP_IMFCPIND_BRA, TP_IMFCPIND_MEX, TP_IMFCPIND_ZAF, TP_IMFCPIND_IND, TP_IMFCPIND_CZE, TP_IMFCPIND_POL, TP_IMFCPIND_HUN, TP_IMFCPIND_KOR, TP_IMFCPIND_IDN, TP_IMFCPIND_TUR |
| `ggdp1.txt` | TP_IMFGDPUSDN_USA, TP_IMFGDPUSDN_DEU, TP_IMFGDPUSDN_GBR, TP_IMFGDPUSDN_JPN, TP_IMFGDPUSDN_CHN, TP_IMFGDPUSDN_BRA, TP_IMFGDPUSDN_MEX, TP_IMFGDPUSDN_ZAF, TP_IMFGDPUSDN_IND, TP_IMFGDPUSDN_CZE, TP_IMFGDPUSDN_POL, TP_IMFGDPUSDN_HUN, TP_IMFGDPUSDN_KOR, TP_IMFGDPUSDN_IDN |
| `ggdp2.txt` | TP_IMFGDPUSDN_TUR |
| `ibs.txt` | TP_KB_A01, TP_KB_A05, TP_KB_A09 |
| `mm_daily.txt` | TP_PY_P01_ON, TP_PY_P02_ON, TP_PY_P06_ON, TP_PY_P03_ON, TP_PY_P02_1H, TP_APIFON1_IHA, TP_APIFON1_KOT_T, TP_APIFON2_LIK, TP_PPIBSM, TP_PPIGBTL, TP_PY_P06_ONI |
| `mm_weekly.txt` | TP_TRY_MT01, TP_TRY_MT02, TP_TRY_MT03, TP_TRY_MT04, TP_TRY_MT06, TP_KTF17, TP_YIOSBAVADE_C1_D11T, TP_YIOSBAVADE_C1_D122T, TP_YIOSBAVADE_C1_D125T |
| `nonres.txt` | TP_MKNETHAR_M2, TP_MKNETHAR_M8, TP_MKNETHAR_M1, TP_MKNETHAR_M16 |
| `pka.txt` | TP_PKAUO_S01_D_U, TP_PKAUO_S01_E_U, TP_PKAUO_S04_C_U, TP_PKAUO_S04_H_U, TP_PKAUO_S04_D_U, TP_PKAUO_S05_C_U |
| `pm_house.txt` | TP_AKONUTSAT1_KTRTOPLAM, TP_AKONUTSAT1_KMA, TP_AKONUTSAT2_KTRTOPLAM, TP_AKONUTSAT3_KTRTOPLAM, TP_AKONUTSAT1_KTR100, TP_AKONUTSAT1_KTR510, TP_AKONUTSAT1_KTR310, TP_KFE_TR, TP_KFE_TR10 |
| `polrates1.txt` | TP_BISPOLFAIZ_TUR, TP_BISPOLFAIZ_USA, TP_BISPOLFAIZ_XM, TP_BISPOLFAIZ_GBR, TP_BISPOLFAIZ_JPN, TP_BISPOLFAIZ_CHN, TP_BISPOLFAIZ_BRA, TP_BISPOLFAIZ_MEX |
| `polrates2.txt` | TP_BISPOLFAIZ_ZAF, TP_BISPOLFAIZ_IND, TP_BISPOLFAIZ_CZE, TP_BISPOLFAIZ_AUS, TP_BISPOLFAIZ_POL, TP_BISPOLFAIZ_HUN, TP_BISPOLFAIZ_KOR, TP_BISPOLFAIZ_IDN |
| `rates.txt` | TP_BISTTLREF_ORAN, TP_APIFON4, TP_AOFOBAP |
| `rates_hist.txt` | TP_BISTTLREF_ORAN, TP_APIFON4 |
| `reer.txt` | TP_RK_T1_Y, TP_RK_T2_Y, TP_RK_T3_Y |
| `reserves.txt` | TP_AB_TOPLAM, TP_AB_C1, TP_AB_C2 |

Haftalık seriler (rezerv, yabancı akışları, kredi, mevduat) TCMB'de Perşembe günleri bir önceki hafta için yayımlanır; yeni satır yoksa bu normaldir.

## 5. Haber sekmesi (N · HABER): `kap.txt`, `gundem.txt`, `lig.txt`
**Otomatik:** `gundem.txt` (yayıncı RSS akışları) ve `lig.txt` (TFF puan durumu, yedek ESPN) GitHub Actions (`feeds.yml` → `scripts/news.py`) ile her saat yenilenir; elle yazma. Elle kalan yalnız `kap.txt` derlemesidir (şirket bazında canlı KAP verisi zaten `kap_api.txt`).
Bu dosyalar bağlantı çıktısı değil, web aramasıyla derlenir. Biçim: `## metadata` (source, `updated: YYYY-MM-DD SS:DD Istanbul`), `## data`, ardından ```tsv bloğu.
- `kap.txt` sütunları: `date code type summary source url`. Son 5 iş gününün KAP bildirimleri (Borsa MCP `get_news` boş dönerse haber sitelerinin "KAP'ta öne çıkanlar / günün KAP haberleri" derlemelerinden: hisse.net, infoyatirim, ekonomist, CNBC-e, Midas, borsatek). `type` şunlardan biri: Yeni iş, Sermaye, Temettü, Geri alım, Satış, Birleşme, Yönetim, Finansman, Yatırım, Halka arz, Finansal. 25–40 satır; en yeni üstte olmak zorunda değil, sayfa tarihe göre sıralar.
- `gundem.txt` sütunları: `date category headline source url`. `category`: Politika, Ekonomi, Dünya, Spor. Son 2–3 günden 15–25 başlık; dengeli dağıt (her kategoriden en az 3).
- `lig.txt` sütunları: `rank team played points`. Süper Lig puan durumunun ilk 10'u, güncel haftadan.
- Özet ve başlıkları **kendi cümlenle** yaz (en fazla ~15 kelime, rakamları koru); kaynak metni kopyalama. `url` gerçek haber sayfası olmalı, uydurma bağlantı yazma. Doğrulayamadığın haberi ekleme.

## 6. Isı haritası (H · ISI HARİTASI): `heat_bist.txt`, `heat_ndx.txt`
Bu iki dosyayı artık **GitHub Actions (`Heatmap technicals`, `.github/workflows/heatmap.yml`)** yazar: hafta içi 15 dakikada bir (BIST 100 10:00–18:15, Nasdaq-100 09:00–22:15 İstanbul), `scripts/heatmap.py` yfinance'tan 15 aylık günlük bar çeker ve 10 oylayan gösterge (SMA20/50/200, Supertrend, ADX/DMI, RSI, Stokastik, CCI, MACD, Momentum) + bağlam metrikleri (BB %B, göreli hacim, 52H zirveye uzaklık, ATR%, W%R, 1G/1H/1A getiri) ve TradingView tarzı derece hesaplar.
- Güncelleme turunda bu dosyalara **dokunma**. Yalnızca kontrol et: dosyadaki `updated:` satırı bugünün tarihini taşıyor mu? (`git log -1 --format=%cd -- data/heat_bist.txt`.)
- Actions çalışmadıysa: `gh` ile ya da GitHub web arayüzünden `Heatmap technicals` iş akışını elle tetiklemeyi öner; hâlâ olmazsa eski yöntemle (Borsa `get_technical_analysis`, sütunlar `symbol name price rsi macd macd_signal macd_hist ma20 ma50 trend`) yaz — sayfa iki biçimi de okur, ama eski biçim yalnız 4 metrik gösterir.
- Endeks bileşimi değişirse (BIST 100 dönem değişimi, Nasdaq-100 yıllık yeniden dengeleme) evren listesi dosyadaki `symbol name` sütunlarından okunur: yeni kodu ekleyip çıkanı silmek yeterli.

## 6b. Fon kategorileri (FUNDS › FCAT): `fc_hisse, fc_degisken, fc_katilim, fc_sepet, fc_serbest, fc_bes`
`screen_funds` limit=12 (varsayılan sıralama return_1y): category = `Hisse Senedi`, `Değişken`, `Katılım`, `Fon Sepeti`, `Serbest` (fund_type YAT); `fc_bes` için fund_type=EMK, kategori yok. Çıktıyı olduğu gibi yaz (`fmm.txt` biçimi). TEFAS fiyatları günde bir kez yayımlanır: aynı gün ikinci turda (11:00) yeniden çekmeye gerek yok, ancak sabah turunda veri hâlâ önceki günü gösteriyorsa 11:00'de yenile.


## 6c. Otomatik akışlar (GitHub Actions `KAP and VIOP feeds`, `.github/workflows/feeds.yml`)
Hafta içi 09:20–19:20 arası her saat ve 22:20'de çalışır; Claude güncelleme turunda bu dosyalara **dokunma**: `kap_api.txt`, `kap_cal.txt` (scripts/kap.py, KAP JSON servisleri), `fx_fwd.txt`, `fx_path.txt`, `fx_fwd_hist.txt` (scripts/fxfwd.py, VİOP USD/TRY-EUR/TRY vadeli + Yahoo spot). Yalnız son çalışmanın başarılı olduğunu kontrol et (`gh api "repos/thedifference4/Terminal/actions/workflows/feeds.yml/runs?per_page=1"`).
- `scripts/fxfwd.py` içindeki `MEETINGS` listesi TCMB PPK karar günleridir. TCMB 2027 ikinci yarı takvimini açıkladığında listeye ekle (şu an son tarih 10.06.2027).
- `fx_path.txt` TLREF'i `data/rates.txt`'den okur; rates.txt güncel tutulmalı (bölüm 3).

## 7. Shipping sekmesi (T · SHIPPING): `nav_q.txt`, `nav_h.txt`, `trade.txt`
Liman, boğaz ve deniz yolu tonaj panelleri `data/portwatch.txt`'den gelir; bu dosyayı her gün GitHub Actions (`PortWatch snapshot`) yazar. Güncelleme turunda bu dosyaya dokunma. Dosyaya bağlı paneller:
- (Otomatik: `nav_q` → quotes.py, `nav_h` → market.py, `trade` → evds.py.) `nav_q.txt`: `get_quote` market=us, `BDRY, BWET, ZIM, MATX, DAC, SBLK, FRO`. Çıktıyı olduğu gibi yaz.
- `nav_h.txt`: `get_historical_data` market=us, aynı semboller, period=1y (aylık barlar döner). `nav_h.txt` mevcut biçiminde yaz: `symbol start_date end_date data data_points bar_interval`; `data` = `[{"date": "YYYY-MM-DD", "close": x}, ...]` (tarihin ilk 10 karakteri, kapanış en fazla 4 basamak).
- `trade.txt`: EVDS `get_series_data` `TP.IHRACATBEC.9999-TP.ITHALATBEC.9999`, aylık; son 3 ayı iste ve bölüm 3'teki gibi dosyaya birleştir (TÜİK verisi ayın sonunda bir önceki ay için yayımlanır).

## 4. Kontrol ve gönderim
1. `python3 build.py` → "index.html built" yazmalı.
2. Script sözdizimi testi + (varsa) headless Chrome ile sayfayı aç, konsol hatası olmamalı.
3. `git add -A && git commit -m "Data update ..." && git push origin HEAD:main`.
4. Kısa özet: hangi dosyalar güncellendi, hangileri atlandı ve neden; öne çıkan hareketler (USD/TRY, BIST 100, TLREF, fonlama maliyeti, rezerv).

