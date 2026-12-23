#!/usr/bin/env python3
"""Token-friendly data refresh for the TCMB page.

    python3 scripts/update.py plan    # prints the few EVDS calls to make (recent window only)
    python3 scripts/update.py fetch   # calls the EVDS web API directly (needs EVDS_API_KEY) and writes data/delta/
    python3 scripts/update.py merge   # merges data/delta/<id>.txt into data/<id>.txt, writes asof.txt

`fetch` is what the GitHub Actions workflow runs every weekday morning: no model in the loop, no tokens.

The scheduled task fetches only the last few weeks of each series, saves each EVDS answer
verbatim to data/delta/<id>.txt, then runs `merge`. Rows are matched on the date column;
a non-empty new value replaces the stored one, an empty new value never erases a stored one.
"""
import datetime as dt
import json
import os
import pathlib
import re
import sys
import time
import urllib.request
import zoneinfo

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data'
DELTA = DATA / 'delta'
TZ = zoneinfo.ZoneInfo('Europe/Istanbul')

# feeds whose weekly values must be end-of-week (balance sheet dated Friday, converted at Friday's USD/TRY)
LAST = {'cb_ab', 'cb_m'}
# id -> (series codes joined with '-', frequency, look-back days)
FEEDS = {
    'cb_ab': ('TP.AB.A02-TP.AB.A05-TP.AB.A06-TP.AB.A061-TP.AB.A07-TP.AB.A08-TP.AB.A10-TP.AB.A11-TP.AB.A14-TP.AB.A17-TP.AB.A19-TP.AB.A20-TP.AB.A21-TP.AB.A22-TP.AB.A24-TP.AB.A25-TP.DK.USD.A.YTL-TP.AB.N06-TP.AB.N07-TP.AB.N08', '3', 35, '2025-01-01'),
    'cb_res': ('TP.AB.TOPLAM-TP.AB.C1-TP.AB.C2-TP.SWAPTEKTAR.TOTALSTOKALIMYONLU-TP.SWAPTEKTAR.TOTALSTOKSATIMYONLU', '3', 35),
    'cb_liqd': ('TP.APIFON3', '', 14),
    'cb_irfcl': ('TP.REZVARPD.K3-TP.REZVARPD.K4-TP.REZVARPD.K8-TP.REZVARPD.K9-TP.REZVARPD.K10-TP.DOVVARNC.K14', '', 120),
    # month-end analytical balance sheet items and USD/TRY (last business day), to pair net reserves with IRFCL month-end data
    'cb_m': ('TP.AB.A02-TP.AB.A10-TP.DK.USD.A.YTL-TP.AB.N06', '5', 70, '2023-01-01'),
    # daily USD/TRY, EUR/TRY and gold (USD/oz, Borsa İstanbul close) to value the daily balance sheet in dollars
    'cb_fx': ('TP.DK.USD.A.YTL-TP.DK.EUR.A.YTL-TP.ALTINPIYASA.KAP03', '', 40, '2024-01-01'),
    # growth, employment, public finance (released monthly/quarterly; a short window catches revisions)
    'mc_gdp': ('TP.GSYIH20.CY.B1GQ-TP.GSYIH20.CY.P311-TP.GSYIH20.CY.P312-TP.GSYIH20.CY.P32-TP.GSYIH20.CY.P51G-TP.GSYIH20.CY.P6-TP.GSYIH20.CY.P7-TP.GSYIH30.HY.B1GQ-TP.GSYIH20.BY.B1GQ', '', 400),
    'mc_sec': ('TP.GSYIH40.IFC.B1GQ-TP.GSYIH40.IFC.A-TP.GSYIH40.IFC.BTE-TP.GSYIH40.IFC.C-TP.GSYIH40.IFC.F-TP.GSYIH40.IFC.GTI-TP.GSYIH40.IFC.J-TP.GSYIH40.IFC.K-TP.GSYIH40.IFC.L-TP.GSYIH40.IFC.MN-TP.GSYIH40.IFC.OTQ-TP.GSYIH40.IFC.RTU-TP.GSYIH40.IFC.D21X31', '', 400),
    'mc_lab': ('TP.MEA.TOPLAM.TIG03-TP.MEA.TOPLAM.TIG06-TP.MEA.TOPLAM.TIG07-TP.MEA.TOPLAM.TIG08-TP.MEA.KADIN.TIG06-TP.MEA.TOPLAM.08-TP.CLI2.A02-TP.CLI2.A03', '', 120),
    'mc_fis': ('TP.KB.GEN01-TP.KB.GEN02-TP.KB.GEN12-TP.KB.GEN13-TP.KB.GEN17-TP.KB.GEN34-TP.KB.GEN35-TP.KB.A09', '', 120),
    # balance of payments and external sector (BoP is revised for several months, so a longer window)
    'bp_ca': ('TP.ODANA6.Q01-TP.ODANA6.Q02-TP.ODANA6.Q03-TP.ODANA6.Q05-TP.ODANA6.Q06-TP.ODANA6.Q08-TP.ODANA6.Q09-TP.ODANA6.Q11-TP.ODANA6.Q12-TP.HARICCARIACIK.K4-TP.HARICCARIACIK.K7-TP.HARICCARIACIK.K10', '', 200),
    'bp_fin': ('TP.ODANA6.Q13-TP.ODANA6.Q14-TP.ODANA6.Q15-TP.ODANA6.Q16-TP.ODANA6.Q17-TP.ODANA6.Q18-TP.ODANA6.Q19-TP.ODANA6.Q20-TP.ODANA6.Q25-TP.ODANA6.Q26-TP.ODANA6.Q28-TP.ODANA6.Q29-TP.ODANA6.Q31-TP.ODANA6.Q33', '', 200),
    'bp_trd': ('TP.IHRACATBEC.9999-TP.IHRACATBEC.1-TP.IHRACATBEC.2-TP.IHRACATBEC.3-TP.ITHALATBEC.9999-TP.ITHALATBEC.1-TP.ITHALATBEC.2-TP.ITHALATBEC.3', '', 120),
    'bp_px': ('TP.DT.IH.FIY.D01.2010-TP.DT.IT.FIY.D01.2010-TP.DT.IH.MIK.D01.2010-TP.DT.IT.MIK.D01.2010-TP.TURIZMGELGIT.GK178635-TP.TURIZMGELGIT.GK178887-TP.ODEMGZS.GTOPLAM', '', 120),
    'bp_ext': ('TP.BRUTDBORCLU.G1-TP.BRUTDBORCLU.G2-TP.BRUTDBORCLU.G13-TP.BRUTDBORCLU.G14-TP.BRUTDBORCLU.G19-TP.BRUTDBORCLU.G37-TP.NETDISBORC.G1', '', 400),
    'bp_iip': ('TP.UYPUCAY.K1-TP.UYPUCAY.K2-TP.UYPUCAY.K3-TP.UYPUCAY.K6-TP.UYPUCAY.K15-TP.UYPUCAY.K32-TP.UYPUCAY.K88-TP.UYPUCAY.K40-TP.UYPUCAY.K41-TP.UYPUCAY.K44-TP.UYPUCAY.K58-TP.UYPUCAY.K89', '', 400),
    # the rest of EVDS category 40 (detail behind page 3); slow-moving, fetched over a revision window
    'bp_srv': ('TP.ODEAYRSUNUM6.Q20-TP.ODEAYRSUNUM6.Q23-TP.ODEAYRSUNUM6.Q26-TP.ODEAYRSUNUM6.Q29-TP.ODEAYRSUNUM6.Q41-TP.ODEAYRSUNUM6.Q44-TP.ODEAYRSUNUM6.Q47-TP.ODEAYRSUNUM6.Q50-TP.ODEAYRSUNUM6.Q56-TP.ODEAYRSUNUM6.Q59-TP.ODEAYRSUNUM6.Q62-TP.ODEAYRSUNUM6.Q65', '', 200),
    'bp_inc': ('TP.ODEAYRSUNUM6.Q68-TP.ODEAYRSUNUM6.Q74-TP.ODEAYRSUNUM6.Q84-TP.ODEAYRSUNUM6.Q85-TP.ODEAYRSUNUM6.Q96-TP.SGEGI.K1-TP.SGEGI.K3-TP.SGEGI.K4-TP.SGEGI.K11-TP.SGEGI.K12-TP.SGEGI.K13', '', 200),
    'bp_isx': ('TP.IHRISICREV4.TT-TP.IHRISICREV4.C-TP.IHRISICREV4.10-TP.IHRISICREV4.13-TP.IHRISICREV4.14-TP.IHRISICREV4.19-TP.IHRISICREV4.20-TP.IHRISICREV4.22-TP.IHRISICREV4.24-TP.IHRISICREV4.26-TP.IHRISICREV4.27-TP.IHRISICREV4.28-TP.IHRISICREV4.29', '', 120),
    'bp_ism': ('TP.ITHISICREV4.TT-TP.ITHISICREV4.A-TP.ITHISICREV4.B-TP.ITHISICREV4.C-TP.ITHISICREV4.19-TP.ITHISICREV4.20-TP.ITHISICREV4.21-TP.ITHISICREV4.22-TP.ITHISICREV4.24-TP.ITHISICREV4.26-TP.ITHISICREV4.27-TP.ITHISICREV4.28-TP.ITHISICREV4.29', '', 120),
    'bp_gold': ('TP.AUIHRULKE.ISVI-TP.AUIHRULKE.BIRL-TP.AUIHRULKE.IRAK-TP.AUIHRULKE.INGI-TP.AUITHULKE.ISVI-TP.AUITHULKE.BIRL-TP.AUITHULKE.RUSY-TP.AUITHULKE.GAFR-TP.METALIHR.G71-TP.METALIHR.G971-TP.METALITH.G71-TP.METALITH.G971', '', 120),
    'bp_und': ('TP.UNDNAKLIYERORO.TIHKARA-TP.UNDNAKLIYERORO.TIHRORO-TP.UNDNAKLIYERORO.TITKARA-TP.UNDNAKLIYERORO.TITRORO-TP.UNDNAKLIYERORO.YIHKARA-TP.UNDNAKLIYERORO.YIHRORO-TP.UNDNAKLIYERORO.YITKARA-TP.UNDNAKLIYERORO.YITRORO', '', 120),
    'tr_tou': ('TP.ODEMGZS.GTOPLAM-TP.ODEMGZS.RUSYA-TP.ODEMGZS.ALMANYA-TP.ODEMGZS.INGILTERE-TP.ODEMGZS.IRAN-TP.ODEMGZS.BULGARISTAN-TP.ODEMGZS.BELARUS-TP.TURIZMYZS.GK178629-TP.TURIZMYZS.GK178883', '', 120),
    'tr_touq': ('TP.TURIZMYZSY.GK378331476-TP.TURIZMYZSY.GK378331478-TP.TURIZMYZSY.GK378331489-TP.TURIZMYZSY.GK378331503-TP.TURIZMYZSY.GK378331499-TP.TURIZMYZSY.GK378331474-TP.TURIZMYZSY.GK378331475-TP.TURIZMYZSY.GK378331488', '', 400),
    'fdi_in': ('TP.YD01-TP.YD03-TP.YD05-TP.YD20-TP.YD22-TP.YD28-TP.YD33-TP.YD43-TP.YD109-TP.YD001-TP.YD002.DE-TP.YD011.NL-TP.YD077-TP.YD039.RU-TP.YD058-TP.YD060.US-TP.YD073-TP.YD043', '', 200),
    'fdi_out': ('TP.YI01-TP.YI03-TP.YI05-TP.YI22-TP.YI28-TP.YI33-TP.YI43-TP.YI109-TP.YI001-TP.YI011.NL-TP.YI073-TP.YI070.VG', '', 200),
    'fdi_stk': ('TP.YDYDYSEKTOR.YY1-TP.YDYDYSEKTOR.YY3-TP.YDYDYSEKTOR.YY22-TP.YDYDYSEKTOR.YY28-TP.YDYDYSEKTOR.YY44-TP.YDYDYULKE.TWR-TP.YDYDYULKE.EU-TP.YDYDYULKE.NL-TP.YDYDYULKE.ASI-TP.YIYDYSEKTOR.YY44-TP.YIYDYSEKTOR.YY22-TP.YIYDYULKE.TWR', '', 800),
    'fdi_ult': ('TP.YDYDYULKENIHAI.TWR-TP.YDYDYULKENIHAI.EU-TP.YDYDYULKENIHAI.TR-TP.YDYDYULKENIHAI.US-TP.YDYDYULKENIHAI.ASI-TP.YDYDYULKENIHAI.AM-TP.YIYDYULKE.EU-TP.YIYDYULKE.NL-TP.YIYDYULKE.US-TP.YIYDYULKE.ASI', '', 800),
    'prt': ('TP.PYASENS.K1-TP.PYASENS.K4-TP.PYASENS.K5-TP.PYASENS.K8-TP.PYASENS.K9-TP.PYASENS.K10-TP.PYASENS.K16-TP.PYASENS.K19-TP.PYASCOG.K7-TP.PYASCOG.K1-TP.PYASCOG.K3-TP.PYASCOG.K4-TP.PYASCOG.K14-TP.PYASCOG.K8-TP.PYASCOG.K10-TP.PYASCOG.K11', '', 400),
    'prt_eb': ('TP.ODEYDIEBS.A1-TP.ODEYDIEBS.A11-TP.ODEYDIEBS.A112-TP.ODEYDIEBS.A113-TP.ODEYDIEBS.A114-TP.ODEYDIEBS.A12-TP.ODEYDIEBS.A2-TP.ODEYDIEBS.A3', '', 200),
    'ed_cur': ('TP.BRUTDBDOVKOMP.G1-TP.BRUTDBDOVKOMP.G2-TP.BRUTDBDOVKOMP.G3-TP.BRUTDBDOVKOMP.G4-TP.BRUTDBDOVKOMP.G5-TP.BRUTDBDOVKOMP.G6-TP.BRUTDBDOVKOMP.G7', '', 400),
    'ed_ins': ('TP.BRUTDBSDDS.G5-TP.BRUTDBSDDS.G12-TP.BRUTDBSDDS.G33-TP.BRUTDBSDDS.G39-TP.BRUTDBSDDS.G46-TP.BRUTDBSDDS.G52-TP.BRUTDBSDDS.G6-TP.BRUTDBSDDS.G13-TP.BRUTDBSDDS.G34-TP.BRUTDBSDDS.G40-TP.BRUTDBSDDS.G47-TP.BRUTDBSDDS.G53-TP.BRUTDBSDDS.G48-TP.BRUTDBSDDS.G54', '', 400),
    'ed_crt': ('TP.BRUTDBALACAKLITP.G1-TP.BRUTDBALACAKLITP.G3-TP.BRUTDBALACAKLITP.G9-TP.BRUTDBALACAKLITP.G6-TP.BRUTDBALACAKLITP.G16-TP.BRUTDBALACAKLITP.G7-TP.BRUTDBALACAKLITP.G27-TP.BRUTDBALACAKLITP.G23-TP.BRUTDBALACAKLITP.G25', '', 400),
    'ed_crk': ('TP.BRUTDBALACAKLIKAMU.G1-TP.BRUTDBALACAKLIKAMU.G3-TP.BRUTDBALACAKLIKAMU.G9-TP.BRUTDBALACAKLIKAMU.G6-TP.BRUTDBALACAKLIKAMU.G16-TP.BRUTDBALACAKLIKAMU.G7-TP.BRUTDBALACAKLIKAMU.G27', '', 400),
    'ed_cro': ('TP.BRUTDBALACAKLIOZEL.G1-TP.BRUTDBALACAKLIOZEL.G3-TP.BRUTDBALACAKLIOZEL.G9-TP.BRUTDBALACAKLIOZEL.G6-TP.BRUTDBALACAKLIOZEL.G16-TP.BRUTDBALACAKLIOZEL.G7', '', 400),
    'ed_crc': ('TP.BRUTDBALACAKLITCMB.G1-TP.BRUTDBALACAKLITCMB.G3-TP.BRUTDBALACAKLITCMB.G9-TP.BRUTDBALACAKLITCMB.G6-TP.BRUTDBALACAKLITCMB.G16-TP.BRUTDBALACAKLITCMB.G7', '', 400),
    'ed_poz': ('TP.BRUTDBORCOZEL.G1-TP.BRUTDBORCOZEL.G3-TP.BRUTDBORCOZEL.G4-TP.BRUTDBORCOZEL.G5-TP.BRUTDBORCOZEL.G6-TP.BRUTDBORCOZEL.G10-TP.BRUTDBORCOZEL.G11-TP.BRUTDBORCOZEL.G12-TP.BRUTDBORCOZEL.G13-TP.BRUTDBORCOZEL.G14-TP.BRUTDBORCOZEL.G15-TP.BRUTDBORCOZEL.G28', '', 400),
    'ed_stm': ('TP.KVDB01-TP.KVDB06-TP.KVDB07-TP.KVDB08-TP.KVDB09-TP.KVDB10-TP.KVDB11-TP.KVDB12-TP.KVDB13-TP.KVDB14-TP.KVDB15-TP.KVDB16-TP.KVDB19-TP.KISAVADEBORC.1-TP.KISAVADEBORC.2-TP.KISAVADEBORC.13-TP.KISAVADEBORC.14', '', 120),
    'ed_rm': ('TP.KALVADBG.K1-TP.KALVADBG.K2-TP.KALVADBG.K7-TP.KALVADBG.K9-TP.KALVADBG.K12-TP.KALVADBG.K13-TP.KALVADBG.K15-TP.KALVADBG.K17-TP.KALVADBG.K18-TP.KVADEALACAKLI.OA-TP.KVADEALACAKLI.RESA-TP.KVADEALACAKLI.BORCSEN', '5', 400),
    'ed_ds': ('TP.TEVDSUV.A2-TP.TEVDSUV.A3-TP.TEVDSUV.A4-TP.TODEAPARA.A12-TP.TODEAPARA.A13-TP.TODEAPARA.A14-TP.TODEDFAIZ.A11-TP.TODEDFAIZ.A12-TP.TODEDFAIZ.A112-TP.TODEDFAIZ.A113-TP.TODEDFAIZ.A114', '', 120),
    'ed_wk': ('TP.D1TOP-TP.D2HAZ-TP.D3DIG-TP.D4TCMB-TP.D5IMF', '', 35),
    'rs_lr': ('TP.AB.B6-TP.AB.B4-TP.AB.B2-TP.AB.B1-TP.AB.B3-TP.RKDRK01', '5', 120),
    # backfilled by the workflow on first run (4th field = start of history)
    'und_tih': ('TP.UNDNAKLIYE.TIH.TOPLAM.ADET-TP.UNDNAKLIYE.TIH.DE.ADET-TP.UNDNAKLIYE.TIH.IQ.ADET-TP.UNDNAKLIYE.TIH.IT.ADET-TP.UNDNAKLIYE.TIH.RO.ADET-TP.UNDNAKLIYE.TIH.BG.ADET-TP.UNDNAKLIYE.TIH.RU.ADET-TP.UNDNAKLIYE.TIH.FR.ADET-TP.UNDNAKLIYE.TIH.GE.ADET-TP.UNDNAKLIYE.TIH.IR.ADET-TP.UNDNAKLIYE.TIH.AZ.ADET-TP.UNDNAKLIYE.TIH.BY.ADET', '', 120, '2015-01-01'),
    'und_tit': ('TP.UNDNAKLIYE.TIT.TOPLAM.ADET-TP.UNDNAKLIYE.TIT.DE.ADET-TP.UNDNAKLIYE.TIT.IQ.ADET-TP.UNDNAKLIYE.TIT.IT.ADET-TP.UNDNAKLIYE.TIT.RO.ADET-TP.UNDNAKLIYE.TIT.BG.ADET-TP.UNDNAKLIYE.TIT.RU.ADET-TP.UNDNAKLIYE.TIT.FR.ADET-TP.UNDNAKLIYE.TIT.GE.ADET-TP.UNDNAKLIYE.TIT.IR.ADET-TP.UNDNAKLIYE.TIT.AZ.ADET-TP.UNDNAKLIYE.TIT.BY.ADET', '', 120, '2015-01-01'),
    'und_yih': ('TP.UNDNAKLIYE.YIH.TOPLAM.ADET-TP.UNDNAKLIYE.YIH.DE.ADET-TP.UNDNAKLIYE.YIH.IQ.ADET-TP.UNDNAKLIYE.YIH.IT.ADET-TP.UNDNAKLIYE.YIH.RO.ADET-TP.UNDNAKLIYE.YIH.BG.ADET-TP.UNDNAKLIYE.YIH.RU.ADET-TP.UNDNAKLIYE.YIH.FR.ADET-TP.UNDNAKLIYE.YIH.GE.ADET-TP.UNDNAKLIYE.YIH.IR.ADET-TP.UNDNAKLIYE.YIH.AZ.ADET-TP.UNDNAKLIYE.YIH.BY.ADET', '', 120, '2015-01-01'),
    'und_yit': ('TP.UNDNAKLIYE.YIT.TOPLAM.ADET-TP.UNDNAKLIYE.YIT.DE.ADET-TP.UNDNAKLIYE.YIT.IQ.ADET-TP.UNDNAKLIYE.YIT.IT.ADET-TP.UNDNAKLIYE.YIT.RO.ADET-TP.UNDNAKLIYE.YIT.BG.ADET-TP.UNDNAKLIYE.YIT.RU.ADET-TP.UNDNAKLIYE.YIT.FR.ADET-TP.UNDNAKLIYE.YIT.GE.ADET-TP.UNDNAKLIYE.YIT.IR.ADET-TP.UNDNAKLIYE.YIT.AZ.ADET-TP.UNDNAKLIYE.YIT.BY.ADET', '', 120, '2015-01-01'),
    'und_tbg': ('TP.UNDNAKLIYE.TBG.TOPLAM.ADET-TP.UNDNAKLIYE.TBG.DE.ADET-TP.UNDNAKLIYE.TBG.IQ.ADET-TP.UNDNAKLIYE.TBG.IT.ADET-TP.UNDNAKLIYE.TBG.RO.ADET-TP.UNDNAKLIYE.TBG.BG.ADET-TP.UNDNAKLIYE.TBG.RU.ADET-TP.UNDNAKLIYE.TBG.FR.ADET-TP.UNDNAKLIYE.TBG.GE.ADET-TP.UNDNAKLIYE.TBG.IR.ADET-TP.UNDNAKLIYE.TBG.AZ.ADET-TP.UNDNAKLIYE.TBG.BY.ADET', '', 120, '2015-01-01'),
    'und_ybg': ('TP.UNDNAKLIYE.YBG.TOPLAM.ADET-TP.UNDNAKLIYE.YBG.DE.ADET-TP.UNDNAKLIYE.YBG.IQ.ADET-TP.UNDNAKLIYE.YBG.IT.ADET-TP.UNDNAKLIYE.YBG.RO.ADET-TP.UNDNAKLIYE.YBG.BG.ADET-TP.UNDNAKLIYE.YBG.RU.ADET-TP.UNDNAKLIYE.YBG.FR.ADET-TP.UNDNAKLIYE.YBG.GE.ADET-TP.UNDNAKLIYE.YBG.IR.ADET-TP.UNDNAKLIYE.YBG.AZ.ADET-TP.UNDNAKLIYE.YBG.BY.ADET', '', 120, '2015-01-01'),
    'tr_zyvs': ('TP.TURIZMZYVS.GK178885-TP.TURIZMZYVS.GK178889', '', 120, '2015-01-01'),
    'ed_kvdk': ('TP.KVADEDOVKOMP.USDTOPLAM-TP.KVADEDOVKOMP.USDEUR-TP.KVADEDOVKOMP.USDCHF-TP.KVADEDOVKOMP.USDGBP-TP.KVADEDOVKOMP.USDJPY-TP.KVADEDOVKOMP.USDTRY-TP.KVADEDOVKOMP.USDDIGER', '', 400, '2010-01-01'),
    'iip_dep': ('TP.PYAMEVD.KB1-TP.PYAMEVD.KB2-TP.PYAMEVD.KB3-TP.PYAMEVD.KB4-TP.PYAMEVD.KB5-TP.PYAMEVD.KB6-TP.PYAMEVD.KB7', '', 400, '2010-01-01'),
    'rs_irfcl': ('TP.REZVARPD.K1-TP.REZVARPD.K2-TP.REZVARPD.K3-TP.REZVARPD.K4-TP.REZVARPD.K5-TP.REZVARPD.K6-TP.REZVARPD.K7-TP.REZVARPD.K8-TP.REZVARPD.K9-TP.REZVARPD.K10-TP.REZVARPD.K11-TP.REZVARPD.K16-TP.DOVVARNC.K2-TP.DOVVARNC.K3-TP.DOVVARNC.K4-TP.DOVVARNC.K5-TP.DOVVARNC.K15-TP.DOVVARNC.K16-TP.DOVVARNC.K17-TP.DOVVARNC.K18-TP.DOVVARNC.K19-TP.DOVVARNC.K24-TP.DOVVARNC.K28-TP.DOVVARNC.K32', '', 120, '2012-01-01'),
    'bp_uv': ('TP.DT.IH.FIY.D02.2010-TP.DT.IH.FIY.D05.2010-TP.DT.IH.FIY.D12.2010-TP.DT.IH.MIK.D02.2010-TP.DT.IH.MIK.D05.2010-TP.DT.IH.MIK.D12.2010-TP.DT.IT.FIY.D02.2010-TP.DT.IT.FIY.D05.2010-TP.DT.IT.FIY.D12.2010-TP.DT.IT.MIK.D02.2010-TP.DT.IT.MIK.D05.2010-TP.DT.IT.MIK.D12.2010', '', 120, '2013-01-01'),
    # page 2: the rest of EVDS category 15 (backfilled on first run)
    'cli': ('TP.CLI2.A01-TP.CLI2.A02-TP.CLI2.A03', '', 120, '2000-01-01'),
    'fis_gen': ('TP.KB.GEN05-TP.KB.GEN14-TP.KB.GEN15-TP.KB.GEN16-TP.KB.GEN21-TP.KB.GEN30-TP.KB.GEN31-TP.KB.GEN32-TP.KB.GEN33-TP.KB.GEN39-TP.KB.GEN40-TP.KB.GEN41-TP.KB.GEN42-TP.KB.GEN45-TP.KB.GEN58', '', 120, '2010-01-01'),
    'fis_gel': ('TP.KB.GEL001-TP.KB.GEL002-TP.KB.GEL003-TP.KB.GEL004-TP.KB.GEL005-TP.KB.GEL010-TP.KB.GEL014-TP.KB.GEL017-TP.KB.GEL018-TP.KB.GEL021-TP.KB.GEL022-TP.KB.GEL028-TP.KB.GEL031-TP.KB.GEL033-TP.KB.GEL035-TP.KB.GEL036-TP.KB.GEL038-TP.KB.GEL061-TP.KB.GEL087', '', 120, '2010-01-01'),
    'fis_gid': ('TP.KB.GID001-TP.KB.GID002-TP.KB.GID003-TP.KB.GID008-TP.KB.GID014-TP.KB.GID019-TP.KB.GID026-TP.KB.GID033-TP.KB.GID061-TP.KB.GID067-TP.KB.GID087-TP.KB.GID096-TP.KB.GID110-TP.KB.GID116-TP.KB.GID131-TP.KB.GID142-TP.KB.GID152-TP.KB.GID153-TP.KB.GID160', '', 120, '2010-01-01'),
    'fis_debt': ('TP.KB.A01-TP.KB.A02-TP.KB.A03-TP.KB.A04-TP.KB.A05-TP.KB.A06-TP.KB.A07-TP.KB.A08-TP.KB.A09', '', 120, '2005-01-01'),
    'lab_sa': ('TP.MEA.TOPLAM.TIG01-TP.MEA.TOPLAM.TIG02-TP.MEA.TOPLAM.TIG03-TP.MEA.TOPLAM.TIG04-TP.MEA.TOPLAM.TIG05-TP.MEA.TOPLAM.TIG06-TP.MEA.TOPLAM.TIG07-TP.MEA.TOPLAM.TIG08-TP.MEA.KADIN.TIG01-TP.MEA.KADIN.TIG02-TP.MEA.KADIN.TIG03-TP.MEA.KADIN.TIG04-TP.MEA.KADIN.TIG05-TP.MEA.KADIN.TIG06-TP.MEA.KADIN.TIG07-TP.MEA.KADIN.TIG08-TP.MEA.ERKEK.TIG01-TP.MEA.ERKEK.TIG02-TP.MEA.ERKEK.TIG03-TP.MEA.ERKEK.TIG04-TP.MEA.ERKEK.TIG05-TP.MEA.ERKEK.TIG06-TP.MEA.ERKEK.TIG07-TP.MEA.ERKEK.TIG08', '', 120, '2014-01-01'),
    'lab_y': ('TP.MEA.TOPLAM.01-TP.MEA.TOPLAM.02-TP.MEA.TOPLAM.03-TP.MEA.TOPLAM.04-TP.MEA.TOPLAM.05-TP.MEA.TOPLAM.06-TP.MEA.TOPLAM.07-TP.MEA.TOPLAM.08-TP.MEA.KADIN.01-TP.MEA.KADIN.02-TP.MEA.KADIN.03-TP.MEA.KADIN.04-TP.MEA.KADIN.05-TP.MEA.KADIN.06-TP.MEA.KADIN.07-TP.MEA.KADIN.08-TP.MEA.ERKEK.01-TP.MEA.ERKEK.02-TP.MEA.ERKEK.03-TP.MEA.ERKEK.04-TP.MEA.ERKEK.05-TP.MEA.ERKEK.06-TP.MEA.ERKEK.07-TP.MEA.ERKEK.08', '', 120, '2014-01-01'),
    'lab_nsa': ('TP.TOPLAM.TIG01-TP.TOPLAM.TIG02-TP.TOPLAM.TIG03-TP.TOPLAM.TIG04-TP.TOPLAM.TIG05-TP.TOPLAM.TIG06-TP.TOPLAM.TIG07-TP.TOPLAM.TIG08-TP.KADIN.TIG01-TP.KADIN.TIG02-TP.KADIN.TIG03-TP.KADIN.TIG04-TP.KADIN.TIG05-TP.KADIN.TIG06-TP.KADIN.TIG07-TP.KADIN.TIG08-TP.ERKEK.TIG01-TP.ERKEK.TIG02-TP.ERKEK.TIG03-TP.ERKEK.TIG04-TP.ERKEK.TIG05-TP.ERKEK.TIG06-TP.ERKEK.TIG07-TP.ERKEK.TIG08', '', 120, '2014-01-01'),
    'lab_ynsa': ('TP.TOPLAM.01-TP.TOPLAM.02-TP.TOPLAM.03-TP.TOPLAM.04-TP.TOPLAM.05-TP.TOPLAM.06-TP.TOPLAM.07-TP.TOPLAM.08-TP.KADIN.01-TP.KADIN.02-TP.KADIN.03-TP.KADIN.04-TP.KADIN.05-TP.KADIN.06-TP.KADIN.07-TP.KADIN.08-TP.ERKEK.01-TP.ERKEK.02-TP.ERKEK.03-TP.ERKEK.04-TP.ERKEK.05-TP.ERKEK.06-TP.ERKEK.07-TP.ERKEK.08', '', 120, '2014-01-01'),
    'gdp_sa': ('TP.GSYIH30.HY.P311-TP.GSYIH30.HY.P32-TP.GSYIH30.HY.P51G-TP.GSYIH30.HY.P6-TP.GSYIH30.HY.P7-TP.GSYIH40.HY.B1GQ-TP.GSYIH50.HY.B1GQ-TP.GSYIH60.HY.B1GQ-TP.GSYIH20.HY.B1GQ-TP.GSYIH20.HY.P311-TP.GSYIH20.HY.P51G', '', 400, '2010-01-01'),
    'gdp_inc': ('TP.GSYIH30.AY.B1GQ-TP.GSYIH30.AY.D1-TP.GSYIH30.AY.D29X39-TP.GSYIH30.AY.B2A3G-TP.GSYIH30.AY.P51C-TP.GSYIH30.AY.B2N3N-TP.GSYIH30.AY.D21X31-TP.GSYIH70.HY.B1GQ-TP.GSYIH70.HY.D1-TP.GSYIH70.HY.B2A3G', '', 400, '2010-01-01'),
    'gdp_prod': ('TP.GSYIH040.IFK.B1GQ-TP.GSYIH040.IFK.A-TP.GSYIH040.IFK.BTE-TP.GSYIH040.IFK.C-TP.GSYIH040.IFK.F-TP.GSYIH040.IFK.GTI-TP.GSYIH040.IFK.J-TP.GSYIH040.IFK.K-TP.GSYIH040.IFK.L-TP.GSYIH040.IFK.MN-TP.GSYIH040.IFK.OTQ-TP.GSYIH040.IFK.RTU-TP.GSYIH040.IFK.D21X31-TP.GSYIH40.IFT.B1GQ', '', 400, '2010-01-01'),
    'gdp_prsa': ('TP.GSYIH40.IFTA.B1GQ-TP.GSYIH40.IFTA.A-TP.GSYIH40.IFTA.BTE-TP.GSYIH40.IFTA.C-TP.GSYIH40.IFTA.F-TP.GSYIH40.IFTA.GTI-TP.GSYIH40.IFTA.J-TP.GSYIH40.IFTA.K-TP.GSYIH40.IFTA.L-TP.GSYIH40.IFTA.MN-TP.GSYIH40.IFTA.OTQ-TP.GSYIH40.IFTA.RTU', '', 400, '2010-01-01'),
    'gdp_gfcf': ('TP.GSYIH80.HY.P51G-TP.GSYIH80.HY.P51G1-TP.GSYIH80.HY.P51G2-TP.GSYIH80.HY.P51G3-TP.GSYIH90.HY.P51G-TP.GSYIH90.HY.P51G1-TP.GSYIH90.HY.P51G2-TP.GSYIH90.HY.P51G3', '', 400, '2010-01-01'),
    'gdp_hh': ('TP.GSYIH100.HY.P31HNT-TP.GSYIH100.HY.P311-TP.GSYIH100.HY.P312-TP.GSYIH100.HY.P313-TP.GSYIH100.HY.P314', '', 400, '2010-01-01'),
    'gdpa_main': ('TP.GSYHKB.CF.TL-TP.GSYHKB.CF.USD-TP.GSYHFAL.CR.GSYH-TP.GSYHFAL.ZC.GSYH-TP.GSYHNIH.CF.CF-TP.GSYHNIH.ZCE.ZHE', '', 800, '1995-01-01'),
    'gdpa_a21': ('TP.GSYHFAL.CR.A-TP.GSYHFAL.CR.B-TP.GSYHFAL.CR.C-TP.GSYHFAL.CR.D-TP.GSYHFAL.CR.E-TP.GSYHFAL.CR.F-TP.GSYHFAL.CR.G-TP.GSYHFAL.CR.H-TP.GSYHFAL.CR.I-TP.GSYHFAL.CR.J-TP.GSYHFAL.CR.K-TP.GSYHFAL.CR.L-TP.GSYHFAL.CR.M-TP.GSYHFAL.CR.N-TP.GSYHFAL.CR.O-TP.GSYHFAL.CR.P-TP.GSYHFAL.CR.Q-TP.GSYHFAL.CR.R-TP.GSYHFAL.CR.S-TP.GSYHFAL.CR.T', '', 800, '2000-01-01'),
    'gdpa_a21z': ('TP.GSYHFAL.ZC.A-TP.GSYHFAL.ZC.B-TP.GSYHFAL.ZC.C-TP.GSYHFAL.ZC.D-TP.GSYHFAL.ZC.E-TP.GSYHFAL.ZC.F-TP.GSYHFAL.ZC.G-TP.GSYHFAL.ZC.H-TP.GSYHFAL.ZC.I-TP.GSYHFAL.ZC.J-TP.GSYHFAL.ZC.K-TP.GSYHFAL.ZC.L-TP.GSYHFAL.ZC.M-TP.GSYHFAL.ZC.N-TP.GSYHFAL.ZC.O-TP.GSYHFAL.ZC.P-TP.GSYHFAL.ZC.Q-TP.GSYHFAL.ZC.R-TP.GSYHFAL.ZC.S-TP.GSYHFAL.ZC.T', '', 800, '2000-01-01'),
    'gdpa_coi': ('TP.GSYHNIH.CF.01-TP.GSYHNIH.CF.02-TP.GSYHNIH.CF.03-TP.GSYHNIH.CF.04-TP.GSYHNIH.CF.05-TP.GSYHNIH.CF.06-TP.GSYHNIH.CF.07-TP.GSYHNIH.CF.08-TP.GSYHNIH.CF.09-TP.GSYHNIH.CF.10-TP.GSYHNIH.CF.11-TP.GSYHNIH.CF.12-TP.GSYHNIH.CF.13', '', 800, '2009-01-01'),
    'gdpa_coiz': ('TP.GSYHNIH.ZCE.01-TP.GSYHNIH.ZCE.02-TP.GSYHNIH.ZCE.03-TP.GSYHNIH.ZCE.04-TP.GSYHNIH.ZCE.05-TP.GSYHNIH.ZCE.06-TP.GSYHNIH.ZCE.07-TP.GSYHNIH.ZCE.08-TP.GSYHNIH.ZCE.09-TP.GSYHNIH.ZCE.10-TP.GSYHNIH.ZCE.11-TP.GSYHNIH.ZCE.12-TP.GSYHNIH.ZCE.13', '', 800, '2009-01-01'),
    'prv': ('TP.KB.O01.USD-TP.KB.O02.USD-TP.KB.O03.USD-TP.KB.O05.USD-TP.KB.O06.USD-TP.KB.O07.USD-TP.KB.O08.USD-TP.KB.O08.TRL', '', 800, '1986-01-01'),
    'bp_st': ('TP.KALANVADE.K20-TP.KALANVADE.K1-TP.KALANVADE.K4-TP.KALANVADE.K5-TP.KALANVADE.K12-TP.ODEROLL.K3-TP.ODEROLL.K4-TP.AB.TOPLAM', '5', 120),
}


def plan():
    today = dt.datetime.now(TZ).date()
    last_fri = today - dt.timedelta(days=(today.weekday() - 4) % 7)
    print('Call mcp__EVDS__get_series_data once per line (full_data=true), save each answer verbatim to data/delta/<id>.txt:')
    for i, (codes, freq, back, *_) in FEEDS.items():
        end = last_fri if freq == '3' else today
        start = end - dt.timedelta(days=back)
        args = f'series_code={codes} start_date={start} end_date={end} full_data=true'
        if freq:
            args += f' frequency={freq}'
        print(f'{i}: {args}')


API = os.environ.get('EVDS_API_URL', 'https://evds3.tcmb.gov.tr/igmevdsms-dis/')


def windows():
    today = dt.datetime.now(TZ).date()
    last_fri = today - dt.timedelta(days=(today.weekday() - 4) % 7)
    for i, (codes, freq, back, *since) in FEEDS.items():
        end = last_fri if freq == '3' else today
        start = end - dt.timedelta(days=back)
        if since and not (DATA / f'{i}.txt').exists():
            start = dt.date.fromisoformat(since[0])
        yield i, codes, freq, start, end


def norm_date(v, like):
    """API date string -> the format already used in data/<id>.txt (like = a stored key)."""
    v = str(v).strip()
    if re.fullmatch(r'\d{1,2}-\d{1,2}-\d{4}', v):                      # DD-MM-YYYY (daily/weekly)
        d, m, y = v.split('-')
        return f'{int(d):02d}-{int(m):02d}-{y}'
    m = re.fullmatch(r'(\d{4})-Q(\d)', v)
    if m:
        return v
    m = re.fullmatch(r'(\d{4})-(\d{1,2})', v) or re.fullmatch(r'(\d{1,2})-(\d{4})', v)
    if m:
        a, b = m.groups()
        y, mo = (a, int(b)) if len(a) == 4 else (b, int(a))
        if like and '-Q' in like:                                       # quarterly stored as YYYY-Qn
            return f'{y}-Q{mo}' if mo <= 3 else f'{y}-Q{(mo - 1) // 3 + 1}'   # quarter number or quarter's first month
        return f'{y}-{mo}'
    return v


def cell(v):
    if v is None or v == '' or str(v).lower() in ('null', 'nan', 'none'):
        return ''
    try:
        return repr(float(str(v).replace(',', '')))
    except ValueError:
        return ''


class Guard:
    """When EVDS is down every call runs into its time-out and the job is killed with nothing saved. Stop asking after 3 feeds
    in a row have failed or `minutes` have passed; what has arrived by then is merged and committed."""

    def __init__(self, minutes):
        self.t0, self.max, self.row, self.said = time.time(), minutes * 60, 0, False

    def stop(self):
        s = self.row >= 3 or time.time() - self.t0 > self.max
        if s and not self.said:
            self.said = True
            print('EVDS does not answer, the rest is left for the next run' if self.row >= 3 else 'time limit reached, the rest is left for the next run', flush=True)
        return s


def fetch():
    key = os.environ.get('EVDS_API_KEY', '').strip()
    if not key:
        sys.exit('EVDS_API_KEY is not set')
    DELTA.mkdir(exist_ok=True)
    ok = bad = 0
    log = []
    guard = Guard(15)
    for i, codes, freq, start, end in windows():
        if guard.stop():
            break
        target = DATA / f'{i}.txt'
        new_feed = not target.exists()
        if new_feed:
            head, like = None, ''
        else:
            _, head, rows, order = parse(target.read_text(encoding='utf-8'))
            like = order[-1] if order else ''
        q = f'series={codes}&startDate={start:%d-%m-%Y}&endDate={end:%d-%m-%Y}&type=json'
        if freq:
            q += f'&frequency={freq}'
            if i in LAST:   # end-of-period values (EVDS averages exchange rates by default)
                q += '&aggregationTypes=' + '-'.join(['last'] * len(codes.split('-')))
        items = None
        for attempt in range(3):
            try:
                req = urllib.request.Request(API + q, headers={'key': key, 'User-Agent': 'tl-terminal'})
                with urllib.request.urlopen(req, timeout=60) as r:
                    items = json.loads(r.read().decode('utf-8'))['items']
                break
            except Exception as e:  # noqa: BLE001
                err = f'{type(e).__name__}: {e}'
                time.sleep(3 * (attempt + 1))
        if items is None:
            bad += 1
            guard.row += 1
            log.append(f'{i}: FAILED {err}')
            print(log[-1], flush=True)
            continue
        guard.row = 0
        if new_feed:
            cols = [c.replace('.', '_') for c in codes.split('-')]
            head = ['Tarih'] + (['YEARWEEK'] if any('YEARWEEK' in it for it in items) else []) + ['TP_' + c[3:] if c.startswith('TP_') else c for c in cols]
        out = ['| ' + ' | '.join(head) + ' |', '| ' + ' | '.join(['---'] * len(head)) + ' |']
        n = 0
        for it in items:
            if not it.get('Tarih'):
                continue
            cells = []
            for h in head:
                if h == 'Tarih':
                    cells.append(norm_date(it['Tarih'], like))
                elif h == 'YEARWEEK':
                    cells.append(str(it.get('YEARWEEK', '') or ''))
                else:
                    cells.append(cell(it.get(h)))
            out.append('| ' + ' | '.join(cells) + ' |')
            n += 1
        if new_feed:
            target.write_text(dt.datetime.now(TZ).strftime('Bugünün tarihi: %d-%m-%Y') + '\n\n' + '\n'.join(out) + f'\n\n({n} satır.)\n', encoding='utf-8')
            log.append(f'{i}: NEW, {n} rows of history')
        else:
            (DELTA / f'{i}.txt').write_text('API\n\n' + '\n'.join(out) + '\n', encoding='utf-8')
            log.append(f'{i}: {n} rows')
        ok += 1
    print('\n'.join(log))
    print(f'fetched {ok} feeds, {bad} failed')
    (DATA / 'fetchlog.txt').write_text(dt.datetime.now(TZ).strftime('%d.%m.%Y %H:%M') + '\n' + '\n'.join(log) + '\n', encoding='utf-8')
    if ok == 0:
        sys.exit('every EVDS call failed')


def meta():
    """Series lists for the datagroups named in meta/request.txt -> meta/series.tsv (no-op without a request)."""
    req = ROOT / 'meta' / 'request.txt'
    if not req.exists():
        print('meta: no request')
        return
    key = os.environ.get('EVDS_API_KEY', '').strip()
    out, groups, dgs = [], [], []
    for line in [l.strip() for l in req.read_text(encoding='utf-8').splitlines() if l.strip()]:
        if not line.startswith('cat:'):
            dgs.append(line)
            continue
        if line == 'cat:all':   # category tree for reference
            try:
                r = urllib.request.Request(API + 'categories/type=json', headers={'key': key, 'User-Agent': 'tl-terminal'})
                with urllib.request.urlopen(r, timeout=60) as f:
                    cats = json.loads(f.read().decode('utf-8'))
                (ROOT / 'meta' / 'categories.tsv').write_text('\n'.join('\t'.join(str(c.get(k, '')) for k in ('CATEGORY_ID', 'TOPIC_TITLE_TR')) for c in cats) + '\n', encoding='utf-8')
            except Exception as e:  # noqa: BLE001
                (ROOT / 'meta' / 'categories.tsv').write_text(f'ERROR {e}\n', encoding='utf-8')
            line, mode = 'cat:', 0
        else:
            mode = 2
        try:   # whole category: list its datagroups first
            q = f'datagroups/mode={mode}&code={line[4:]}&type=json' if mode else 'datagroups/mode=0&type=json'
            r = urllib.request.Request(API + q, headers={'key': key, 'User-Agent': 'tl-terminal'})
            with urllib.request.urlopen(r, timeout=60) as f:
                got = json.loads(f.read().decode('utf-8'))
                groups.append(f'# {line} mode={mode}: {type(got).__name__} {len(got)}')
                for it in got:
                    if mode:
                        dgs.append(it.get('DATAGROUP_CODE'))
                    groups.append('\t'.join(str(it.get(k, '')) for k in ('CATEGORY_ID', 'DATAGROUP_CODE', 'DATAGROUP_NAME', 'FREQUENCY_STR', 'START_DATE', 'END_DATE')))
        except Exception as e:  # noqa: BLE001
            groups.append(f'{line}\tERROR\t{type(e).__name__}: {e}')
    if groups:
        (ROOT / 'meta' / 'datagroups.tsv').write_text('\n'.join(groups) + '\n', encoding='utf-8')
    for dg in dgs:
        try:
            r = urllib.request.Request(API + f'serieList/code={dg}&type=json', headers={'key': key, 'User-Agent': 'tl-terminal'})
            with urllib.request.urlopen(r, timeout=60) as f:
                items = json.loads(f.read().decode('utf-8'))
            for it in items:
                out.append('\t'.join([dg, str(it.get('SERIE_CODE', '')), str(it.get('SERIE_NAME', '')), str(it.get('FREQUENCY_STR', '')), str(it.get('START_DATE', '')), str(it.get('END_DATE', ''))]))
        except Exception as e:  # noqa: BLE001
            out.append(f'{dg}\tERROR\t{type(e).__name__}: {e}')
    (ROOT / 'meta' / 'series.tsv').write_text('\n'.join(out) + '\n', encoding='utf-8')
    req.unlink()
    print(f'meta: {len(out)} series')


DATA45 = ROOT / 'data45'
HEAVY = ('vade',)   # maturity-distribution groups have hundreds of weekly series: shorter history


def iso_date(v):
    v = str(v).strip()
    m = re.fullmatch(r'(\d{1,2})-(\d{1,2})-(\d{4})', v)
    if m:
        return f'{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}'
    m = re.fullmatch(r'(\d{4})-Q(\d)', v)
    if m:
        return f'{m.group(1)}-{(int(m.group(2)) - 1) * 3 + 1:02d}-01'
    m = re.fullmatch(r'(\d{4})-(\d{1,2})', v)
    if m:
        return f'{m.group(1)}-{int(m.group(2)):02d}-01'
    m = re.fullmatch(r'(\d{4})', v)
    if m:
        return f'{v}-01-01'
    return v


def num(v):
    if v is None or v == '' or str(v).lower() in ('null', 'nan', 'none'):
        return None
    try:
        x = float(str(v).replace(',', ''))
        return int(x) if x.is_integer() and abs(x) < 1e15 else round(x, 6)
    except ValueError:
        return None


def groups():
    """Whole EVDS datagroups (category 45) -> data45/<dg>.json, lazily loaded by page 4."""
    key = os.environ.get('EVDS_API_KEY', '').strip()
    if not key:
        sys.exit('EVDS_API_KEY is not set')
    names = {}
    sfile = DATA45 / 'series.tsv'
    for line in sfile.read_text(encoding='utf-8').splitlines():
        f = line.split('\t')
        if len(f) >= 3:
            names.setdefault(f[0], []).append((f[1], f[2]))
    # series lists for groups added to groups.tsv since the last run
    extra = []
    for line in (DATA45 / 'groups.tsv').read_text(encoding='utf-8').splitlines():
        dg = line.split('\t')[0]
        if not dg or dg in names:
            continue
        try:
            r = urllib.request.Request(API + f'serieList/code={dg}&type=json', headers={'key': key, 'User-Agent': 'tl-terminal'})
            with urllib.request.urlopen(r, timeout=60) as f:
                for it in json.loads(f.read().decode('utf-8')):
                    row = [dg, str(it.get('SERIE_CODE', '')), str(it.get('SERIE_NAME', '')), str(it.get('FREQUENCY_STR', '')), str(it.get('START_DATE', '')), str(it.get('END_DATE', ''))]
                    extra.append('\t'.join(x.replace('\t', ' ').replace('\n', ' ') for x in row))
                    names.setdefault(dg, []).append((row[1], row[2]))
        except Exception as e:  # noqa: BLE001
            print(f'serieList {dg}: {type(e).__name__}: {e}')
    if extra:
        with sfile.open('a', encoding='utf-8') as fh:
            fh.write('\n'.join(extra) + '\n')
    today = dt.datetime.now(TZ).date()
    log = []
    guard = Guard(28)
    for line in (DATA45 / 'groups.tsv').read_text(encoding='utf-8').splitlines():
        if guard.stop():
            break
        dg, cat, title, freq, first = (line.split('\t') + [''] * 5)[:5]
        path = DATA45 / f'{dg}.json'
        old = json.loads(path.read_text(encoding='utf-8')) if path.exists() else None
        f1 = 'G' if freq[:1] in 'Gİ' else freq[:1]   # İŞ GÜNÜ (business days) behaves like daily
        if old:
            back = {'G': 40, 'H': 70, 'A': 430}.get(f1, 800)
            start = today - dt.timedelta(days=back)
        else:
            dflt = '2021-01-01' if any(h in dg for h in HEAVY) else '2016-01-01' if f1 in 'GH' else '2000-01-01' if freq[:1] == 'Y' else '2005-01-01' if cat.startswith('50') else '2010-01-01'
            if cat.startswith(('10', '15', '20', '25', '40')):   # surveys, macro, prices, FX and metals: the whole history (the API caps a call at 1,000 rows)
                dflt = '2005-01-01' if f1 == 'G' else '1950-01-01'
            try:
                f0 = dt.datetime.strptime(first, '%d-%m-%Y').date()
            except ValueError:
                f0 = dt.date(2010, 1, 1)
            start = max(f0, dt.date.fromisoformat(dflt))
        # the API returns at most 1,000 rows per call: daily groups are backfilled in windows
        try:
            f0 = dt.datetime.strptime(first, '%d-%m-%Y').date()
        except ValueError:
            f0 = None
        # a daily group stored with a short history (from before windowing) is backfilled once, to 2016
        if f1 == 'G' and old and f0 and old['d'] and dt.date.fromisoformat(old['d'][0]) > max(f0, dt.date(2016, 1, 1)) + dt.timedelta(days=60):
            start = max(f0, dt.date(2016, 1, 1))
        wins, w0 = [], start
        while w0 <= today:
            w1 = min(today, w0 + dt.timedelta(days=900 if f1 == 'G' else 100000))
            wins.append((w0, w1)); w0 = w1 + dt.timedelta(days=1)
        items, err = [], ''
        # a window the server rejects (HTTP 500 on large requests) is retried in smaller pieces
        k, split = 0, False
        while k < len(wins):
            a, b = wins[k]; k += 1
            q = f'datagroup={dg}&startDate={a:%d-%m-%Y}&endDate={b:%d-%m-%Y}&type=json'
            got = None
            for attempt in range(1 if split else 3):
                try:
                    req = urllib.request.Request(API + q, headers={'key': key, 'User-Agent': 'tl-terminal'})
                    with urllib.request.urlopen(req, timeout=120) as r:
                        got = json.loads(r.read().decode('utf-8'))['items']
                    break
                except Exception as e:  # noqa: BLE001
                    err = f'{type(e).__name__}: {e}'
                    time.sleep(3 * (attempt + 1))
            if got is None and not split and (b - a).days > 60:   # one level of splitting, then give up
                split = True
                step = max(30, (b - a).days // 4)
                parts, c0 = [], a
                while c0 <= b:
                    c1 = min(b, c0 + dt.timedelta(days=step)); parts.append((c0, c1)); c0 = c1 + dt.timedelta(days=1)
                wins[k:k] = parts
                continue
            if got is None:
                items = None
                break
            items.extend(got)
        if items is None:
            if 'HTTP Error 4' not in err:   # a withdrawn group (400) says nothing about the server: three of them in a row used to stop every later group
                guard.row += 1
            log.append(f'{dg}: FAILED {err}')
            continue
        guard.row = 0
        codes = [c for c, _ in names.get(dg, [])]
        nm = dict(names.get(dg, []))
        seen = {k for it in items for k in it if k.startswith('TP_')}
        for k in sorted(seen):     # series that the list did not know about
            c = 'TP.' + k[3:].replace('_', '.')
            if k not in {x.replace('.', '_') for x in codes}:
                codes.append(c)
        keys = [c.replace('.', '_') for c in codes]
        table = {}
        if old:
            ok = {c: i for i, c in enumerate(old['c'])}
            for j, d in enumerate(old['d']):
                table[d] = [old['v'][ok[c]][j] if c in ok else None for c in codes]
        for it in items:
            if not it.get('Tarih'):
                continue
            d = iso_date(it['Tarih'])
            row = table.get(d, [None] * len(codes))
            for i, k in enumerate(keys):
                x = num(it.get(k))
                if x is not None:
                    row[i] = x
            table[d] = row
        dates = sorted(d for d, r in table.items() if any(x is not None for x in r))
        out = {'g': dg, 't': title, 'cat': cat, 'f': freq, 'c': codes, 'n': [nm.get(c, c) for c in codes], 'd': dates,
               'v': [[table[d][i] for d in dates] for i in range(len(codes))]}
        path.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
        log.append(f'{dg}: {len(items)} rows fetched, {len(dates)} stored' + ('' if old else ' (NEW)'))
    (DATA45 / 'log.txt').write_text(dt.datetime.now(TZ).strftime('%d.%m.%Y %H:%M') + '\n' + '\n'.join(log) + '\n', encoding='utf-8')
    print(f'groups: {sum("FAILED" not in l for l in log)} ok, {sum("FAILED" in l for l in log)} failed')


def parse(text):
    """-> (prefix lines, header cells, {key: cells}, key order)"""
    lines = text.splitlines()
    tab = [i for i, l in enumerate(lines) if l.strip().startswith('|')]
    if len(tab) < 2:
        raise ValueError('no table')
    head = [c.strip() for c in lines[tab[0]].strip().strip('|').split('|')]
    rows, order = {}, []
    for i in tab[2:]:
        cells = [c.strip() for c in lines[i].strip().strip('|').split('|')]
        if len(cells) != len(head):
            continue
        rows[cells[0]] = cells
        order.append(cells[0])
    return lines[:tab[0]], head, rows, order


def key_sort(k):
    p = k.split('-')
    if len(p) == 3:      # DD-MM-YYYY
        return (int(p[2]), int(p[1]), int(p[0]))
    if len(p) == 2 and p[1].startswith('Q'):   # YYYY-Qn (quarterly)
        return (int(p[0]), int(p[1][1:]) * 3 - 2, 0)
    if len(p) == 2:      # YYYY-M (monthly)
        return (int(p[0]), int(p[1]), 0)
    if len(p) == 1 and p[0].isdigit():   # YYYY (annual)
        return (int(p[0]), 0, 0)
    return (0, 0, 0)


def merge():
    if not DELTA.exists():
        sys.exit('no data/delta directory: nothing to merge')
    changed = 0
    for f in sorted(DELTA.glob('*.txt')):
        i = f.stem
        target = DATA / f'{i}.txt'
        if i not in FEEDS or not target.exists():
            sys.exit(f'{f.name}: unknown feed or missing data/{i}.txt')
        pre, head, rows, _ = parse(target.read_text(encoding='utf-8'))
        _, dhead, drows, dorder = parse(f.read_text(encoding='utf-8'))
        if dhead != head:
            sys.exit(f'{f.name}: columns {dhead} do not match stored {head}; not merging')
        n_new = n_upd = 0
        for k in dorder:
            new = drows[k]
            if all(c == '' for c in new[2 if head[1] == 'YEARWEEK' else 1:]):
                continue
            if k not in rows:
                rows[k] = new
                n_new += 1
                continue
            old = rows[k]
            merged = [n if n != '' else o for n, o in zip(new, old)]
            if merged != old:
                rows[k] = merged
                n_upd += 1
        keys = sorted(rows, key=key_sort)
        today = dt.datetime.now(TZ).strftime('%d-%m-%Y')
        out = [f'Bugünün tarihi: {today}', '', '| ' + ' | '.join(head) + ' |', '| ' + ' | '.join(['---'] * len(head)) + ' |']
        out += ['| ' + ' | '.join(rows[k]) + ' |' for k in keys]
        out += ['', f'({len(keys)} satır.)', '']
        target.write_text('\n'.join(out), encoding='utf-8')
        print(f'{i}: {n_new} new rows, {n_upd} updated rows, {len(keys)} total')
        changed += n_new + n_upd
        f.unlink()
    asof = dt.datetime.now(TZ).strftime('%d.%m.%Y %H:%M')
    (DATA / 'asof.txt').write_text(asof + '\n', encoding='utf-8')
    print('changed rows:', changed, '· asof', asof)


if __name__ == '__main__':
    {'plan': plan, 'fetch': fetch, 'merge': merge, 'meta': meta, 'groups': groups}.get(sys.argv[1] if len(sys.argv) > 1 else '', lambda: sys.exit(__doc__))()
