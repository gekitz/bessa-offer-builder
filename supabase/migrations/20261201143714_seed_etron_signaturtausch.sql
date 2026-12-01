-- ════════════════════════════════════════════════════════════════════
-- Signaturtausch: ETRON-Kundenliste importieren (vendor='etron')
--
-- Quelle: my.etron.info → Abonnements (72 Abos, Stand 2026-12-01),
-- aufbereitet in docs/etron-import/. Eine Zeile je Mesonic-Konto
-- (Abos desselben Kunden zusammengeführt, Details in notes).
--   • hardware_needed = FALSE → neue Signaturkarte (Kampagne Type A)
--   • customer_status: aktiv, wenn mind. ein Abo „Laufend“; sonst
--     'closed' mit closed_at = letztes Abo-Enddatum
--   • 10 Kunden ohne Mesonic-Treffer: mesonic_kdnr = '' (im
--     Detail nachtragbar), email_checked_at gesetzt, damit der
--     Mesonic-Backfill sie überspringt
-- 48 aktiv · 12 geschlossen · 60 Zeilen gesamt.
-- Idempotent: läuft nur, wenn noch keine ETRON-Zeilen existieren.
-- ════════════════════════════════════════════════════════════════════

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM viertl_licenses WHERE vendor = 'etron') THEN
    RAISE NOTICE 'ETRON-Zeilen existieren bereits — Seed übersprungen';
    RETURN;
  END IF;

  INSERT INTO viertl_licenses
    (mesonic_kdnr, name, street, plz, ort, device_model, vendor, source,
     hardware_needed, status, customer_status, closed_reason, closed_at,
     email_checked_at, notes)
  VALUES
  ('', 'Zec Kristina', 'Kramergasse 3', '9020', 'Klagenfurt', 'ETRON onRetail V2', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600546 (laufend, EoR V2 (Auto), 787,97 € netto/J., Start 2022-04-13, nächste Rechnung 2027-04-13): onRetail V2 MIGV1TV2 Paket Kasse & WaWi onRetail V2 RKSV onRetail V2 EC-Bezahlterminal-Schnittstelle ZVT (pro Kassenplatz)
- V2200860 (abgeschlossen, EoR V1 (Auto), 787,97 € netto/J., Start 2022-04-13, Ende 2026-07-21): onRetail Paket Kasse & WaWi onRetail RKSV Sorglos RKSV Modul pro Kasse onRetail ZVT Bezahlterminal-Schnittstelle (pro Kassenplatz)
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('27691', 'Harald Ragossnig Heimo', 'Unterer Markt 10', '9334', 'Guttaring', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600497 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2026-07-07, nächste Rechnung 2027-07-07): Win Care L1 SRplus Einzelplatz'),
  ('271801', 'Forstverwaltung Hollenburg', 'Hollenburg 1', '9161', 'Maria Rain', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600024 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2026-01-13, nächste Rechnung 2027-01-13): Win Care L1 SRplus Einzelplatz'),
  ('271697', 'Jürgen Posratschnig Polstermöbel Reparatur', 'Anton-Kolig-Gasse 3', '9170', 'Ferlach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500808 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-09-10, nächste Rechnung 2027-10-01): Win Care L1 SRplus Einzelplatz'),
  ('238493', 'Tischlerei Pajnik KG', 'Magdalensberg 188', '9473', 'Lavamünd', 'ETRON onRetail V2', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600084 (laufend, EoR V2 (Auto), 95,20 € netto/J., Start 2026-02-04, nächste Rechnung 2027-02-04): onRetail V2 RKSV RKSV Modul pro Instanz AT
- V2501157 (laufend, EoR V2 (Auto), 121,74 € netto/J., Start 2022-08-04, nächste Rechnung 2027-02-04): onRetail V2/24 Paket Kasse Start
- V2200933 (abgeschlossen, EoR V1 (Auto), 209,80 € netto/J., Start 2022-08-04, Ende 2025-06-17): onRetail Start S onRetail RKSV Sorglos RKSV Modul pro Kasse'),
  ('236001', 'Ferienwohnungen Bundschuh', 'Seecorso 90', '9220', 'Velden Am Wörthersee', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2501093 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2025-06-05, nächste Rechnung 2027-06-05): Win Care L1 SRplus Einzelplatz
Mesonic-Zuordnung: SEEAPPARTEMENTS BUNDSCHUH (alternativ 273636 Strandcafe Heimathafen)'),
  ('271732', 'Moving Diamonds Juweliere GmbH', 'Toppelsdorf 32', '9161', 'Maria Rain', 'ETRON onRetail V2', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2501054 (laufend, EoR V2 (Auto), 204,96 € netto/J., Start 2020-07-06, nächste Rechnung 2027-07-06): onRetail V2/24 Paket Kasse Start onRetail V2 RKSV
- V2200605 (abgeschlossen, EoR V1 (Auto), 197,08 € netto/J., Start 2020-07-06, Ende 2025-05-29): onRetail Start S onRetail RKSV Sorglos RKSV Modul pro Kasse'),
  ('', 'Golf-Pro-Shop Dellach', 'Golfstraße 3', '9082', 'Maria Wörth', 'ETRON Win', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600295 (laufend, EWin Care L1 (Auto), 226,67 € netto/J., Start 2026-04-21, nächste Rechnung 2027-04-21): —
- V2401862 (abgeschlossen, EWin Care L1 (Auto), 420,98 € netto/J., Start 2024-12-27, Ende 2025-12-31): Win Care L1 Light Einzelplatz Win Care L1 FIBU Schnittst. Einzelb. Win Care L1 Schnittstelle PayOne/Tim
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('235358', 'Roland Stepek', 'Moritz-von-Schwind-Str. 10b', '4651', 'Stadl-Paura', 'ETRON Win', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600294 (laufend, EWin Care L1 (Auto), 226,67 € netto/J., Start 2026-04-21, nächste Rechnung 2027-04-21): —
- V2401987 (abgeschlossen, EWin Care L1 (Auto), 420,98 € netto/J., Start 2024-12-30, Ende 2025-12-31): Win Care L1 Light Einzelplatz Win Care L1 Schnittstelle PayOne/Tim Win Care L1 FIBU Schnittst. Einzelb.'),
  ('271503', 'Body Care', 'Pischeldorfer Straße 270', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500083 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2025-01-31, nächste Rechnung 2027-02-01): Win Care L1 SRplus Einzelplatz
Mesonic-Zuordnung: BODYCARE Ebentaler Str. 57 (andere Adresse)'),
  ('', 'LBI Lavanttaler Beschäftigungsinitiative', 'Offnerplatzl 1', '9400', 'Wolfsberg', 'ETRON Win V5', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402358 (laufend, EWin Care L1 (Auto), 440,50 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 V5 Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('271754', 'Stausee Camping', 'L124', '9100', 'Völkermarkt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402357 (laufend, EWin Care L1 (Auto), 253,47 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst. Win Care L1 Terminal für ZVT'),
  ('21096', 'Karl Ruthard Motormäher- und Sägen', 'St. Thomaser Straße 12', '9400', 'Wolfsberg', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2501683 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2025-11-21, nächste Rechnung 2027-11-21): Win Care L1 SRplus Einzelplatz
Mesonic-Zuordnung: RUTHARDT - INH. SABRINA RUTHARDT'),
  ('271850', '1a RIO BETON GesmbH & Co KG', 'Oberwuchel 1', '9131', 'Grafenstein', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402271 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('271566', 'Dr. Med Univ Christian Kieberl', 'Hausergasse 5', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402251 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
Mesonic-Zuordnung: Mesonic-Adresse Unterlatschach 6'),
  ('271773', 'Paul Hartwig Videospiele Hartwig', 'St. Veiter Straße 91', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500891 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-09-10, nächste Rechnung 2027-11-01): Win Care L1 SRplus Einzelplatz
- V2500893 (abgeschlossen, EWin Care L1 (Auto), 126,94 € netto/J., Start 2024-09-10, Ende 2025-11-18): Win Care L1 SRplus Einzelplatz'),
  ('271572', 'Elektro Dreschnig e.U.', 'Osterwitzgasse 10', '9020', 'Klagenfurt Am Wörthersee', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500774 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-10-31, nächste Rechnung 2027-09-01): Win Care L1 SRplus Einzelplatz'),
  ('237136', 'KFZ Werkstätte by NOVIS', 'Alois Schader Straße 4', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500769 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-10-31, nächste Rechnung 2027-08-10): Win Care L1 SRplus Einzelplatz'),
  ('34114', 'Flaggl Gerald - Sanitätshaus', 'Johann Offner Straße 19', '9400', 'Wolfsberg', 'ETRON onRetail V2', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2501134 (laufend, EoR V2 (Auto), 197,73 € netto/J., Start 2020-09-15, nächste Rechnung 2027-09-15): onRetail V2/24 Paket Kasse Start onRetail V2 RKSV
- V2501401 (abgeschlossen, EoR V2 (Auto), 120,00 € netto/J., Start 2025-09-16, Ende 2026-10-01): onRetail V2 Helpdesk micro hy1
- V2200622 (abgeschlossen, EoR V1 (Auto), 190,12 € netto/J., Start 2020-09-15, Ende 2025-06-17): onRetail Start S onRetail RKSV Sorglos RKSV Modul pro Kasse'),
  ('234016', 'MN KFZ Technik Gmbh.', 'Bahnhofstraße 27', '9470', 'St. Paul Im Lavanttal', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402016 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz'),
  ('273374', 'Vinzenz Samitsch', 'Kleindiex 39', '9113', 'Ruden', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500839 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-09-10, nächste Rechnung 2027-11-01): Win Care L1 SRplus Einzelplatz'),
  ('236252', 'Erschen Naturprodukte KG', 'St. Stefan 10', '9142', 'Globasnitz', 'ETRON Win V5', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500694 (laufend, EWin Care L1 (Auto), 440,50 € netto/J., Start 2024-10-31, nächste Rechnung 2027-06-01): Win Care L1 V5 Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz'),
  ('237593', 'Sali Markt Salibasic Almadina', 'Ossiachersee Süduferstrasse 75', '9523', 'Landsrkon', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500693 (laufend, EWin Care L1 (Auto), 209,26 € netto/J., Start 2024-10-31, nächste Rechnung 2027-05-16): Win Care L1 SRplus Einzelplatz Win Care L1 Waage Checkout Dialog6'),
  ('27094', 'Universität Klagenfurt', 'Universitätsstraße 65-67', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401955 (laufend, EWin Care L1 (Auto), 320,06 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz 2,00 Stk. Win Care L1 Schnittstelle PayOne/Tim'),
  ('271765', 'Bruno Mitterberger Hotel Garni Buchenhof', 'Sternberg Straße 40', '9220', 'Velden Am Wörther See', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401925 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('', 'LBI - Lavanttaler Beschäftigungsinitiative - St.', 'Offnerplatzl 1', '9400', 'Wolfsberg', 'ETRON Win V5', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500418 (laufend, EWin Care L1 (Auto), 440,50 € netto/J., Start 2025-03-12, nächste Rechnung 2027-04-01): Win Care L1 V5 Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('', 'Kalkjovic Muhamed', 'Sebastian-Isepp-Gasse 12', '9170', 'Ferlach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402264 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('236560', 'Daniel Moschik Optik am Domplatz', 'Domplatz 1', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402196 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz'),
  ('23824', 'Peter Tripolt Gmbh', 'Obdacher Straße 577', '9462', 'Bad St. Leonhard', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402338 (laufend, EWin Care L1 (Auto), 249,71 € netto/J., Start 2024-12-30, Ende 2026-12-31, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 Kassendatenaustausch Modul Win Care L1 RKSV Fonwebser. Schnittst.
Mesonic-Zuordnung: TRIPOLT KFZ-LANDTECHNIK GMBH'),
  ('237110', 'SP Hydraulik GmbH', 'Wirtschaftspark 9', '9130', 'Poggersdorf', 'ETRON Win V5 Basis Filialbetrieb', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402305 (laufend, EWin Care L1 (Auto), 958,03 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 V5 Basis Filialbetrieb Win Care L1 V5 1 Filiale i.d.Zentrale Win Care L1 Terminal für ZVT 2,00 Stk. Win Care L1 zusätzlicher Arbeitsplatz 3,00 Stk. Win Care L1 Offline-Modul Kasse'),
  ('271774', '1a Schotter Moritz GMBH', 'Oberwuchel 1', '9131', 'Grafenstein', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402274 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('271640', 'Scheiring GmbH', 'Klagenfurter Straße 19', '9170', 'Ferlach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402273 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('271564', 'Petra Anna Valentin', 'Bacchusweg 12', '9064', 'Pischeldorf', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402269 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('', 'Karawankensport OG', 'Edling 37', '9072', 'Ludmannsdorf', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402265 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('26053', 'eurocars AutohandelsgesmbH', 'Leutschacher Straße 9', '9020', 'Klagenfurt Am Wörthersee', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402255 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('237349', 'Pension Haus Luca', 'Winklernerstraße 41', '9210', 'Pörtschach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401681 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-07-23, nächste Rechnung 2027-05-01): Win Care L1 SRplus Einzelplatz'),
  ('271577', 'Daniela Segner Imkerei Segner', 'Gailtalstrasse 31', '9620', 'Hermagor', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402080 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz'),
  ('271733', 'Coiffeur Karin Karin Mochorko', 'Klopeinerstrasse 4', '9131', 'Grafenstein', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402013 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz'),
  ('236501', 'Stress-und Gesundheitsmanagem ent', 'Hausergasse 5', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401976 (laufend, EWin Care L1 (Auto), 180,49 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
Mesonic-Zuordnung: Mesonic-Adresse Unterlatschach 6'),
  ('', 'Tibet-Center-Beratung', 'Bozenergasse 21', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401964 (laufend, EWin Care L1 (Auto), 192,62 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('', 'TransLog Terminkurier GmbH', 'Rosentaler Straße 189', '9020', 'Klagenfurt Am Wörthersee', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401959 (laufend, EWin Care L1 (Auto), 204,99 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz Win Care L1 Schnittst. Six/Payone
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('271539', 'Brandschutz Rosental', 'Tallach 41', '9182', 'Maria Elend', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401919 (laufend, EWin Care L1 (Auto), 540,30 € netto/J., Start 2024-12-30, nächste Rechnung 2027-01-01): Win Care L1 Light Einzelplatz Win Care L1 Offline-Modul Kasse 2,00 Stk. Win Care L1 zusätzlicher Arbeitsplatz 4,00 Stk.'),
  ('271523', 'Fotoatelier Tollinger', 'Alter Platz 32/2', '9020', 'Klagenfurt', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401847 (laufend, EWin Care L1 (Auto), 372,29 € netto/J., Start 2024-12-17, nächste Rechnung 2027-01-01): Win Care L1 Light Einzelplatz Win Care L1 Terminal für ZVT Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('273764', 'Volkskino Klagenfurt', 'Kinoplatz3', '9020', 'Klagenfurt', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401832 (laufend, EWin Care L1 (Auto), 299,31 € netto/J., Start 2024-12-17, Ende 2026-12-31, nächste Rechnung 2027-01-01): Win Care L1 Light Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst.
Mesonic-Zuordnung: NEUES VOLKSKINO (Dublette 270384)'),
  ('236600', 'Werner Berg Museum', '10. Oktober Platz 1', '9150', 'Bleiburg', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401818 (laufend, EWin Care L1 (Auto), 356,84 € netto/J., Start 2024-12-17, nächste Rechnung 2027-01-01): Win Care L1 Light Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('25771', 'Werner Geiger Zoohandel Geiger', 'Am Gewerbepark 4', '9413', 'St. Gertraud', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401817 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2024-12-17, nächste Rechnung 2027-01-01): Win Care L1 SRplus Einzelplatz'),
  ('271811', 'AMT DER KÄRNTNER LANDESREGIERUNG Abteilung 6', 'Burggasse 8', '9020', 'Klagenfurt', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2401783 (laufend, EWin Care L1 (Auto), 356,84 € netto/J., Start 2024-12-17, nächste Rechnung 2027-01-01): Win Care L1 Light Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst. Win Care L1 zusätzlicher Arbeitsplatz'),
  ('', 'DAS LEDERHAUS Pflügerl Albert', '10. Oktoberstraße 8', '9020', 'Klagenfurt', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'active', NULL, NULL, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2600877 (laufend, EWin Care L1 (Auto), 132,02 € netto/J., Start 2026-11-25, nächste Rechnung 2027-11-25): Win Care L1 SRplus Einzelplatz
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('271886', 'Penz Crane GmbH', 'Bundesstraße 8', '8753', 'Fohnsdorf', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (31.12.2025)', '2025-12-31'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402363 (abgeschlossen, EWin Care L1 (Auto), 249,71 € netto/J., Start 2024-12-30, Ende 2025-12-31): Win Care L1 SRplus Einzelplatz Win Care L1 Kassendatenaustausch Modul Win Care L1 RKSV Fonwebser. Schnittst.'),
  ('22892', 'Johann Steinkellner', 'Grazer Straße 16', '9400', 'Wolfsberg', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (31.05.2026)', '2026-05-31'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500863 (abgeschlossen, EWin Care L1 (Bestätigen), 205,00 € netto/J., Start 2024-09-10, Ende 2026-05-31): Win Care L1 SRplus Einzelplatz Win Care L1 Schnittstelle PayOne/Tim
- V2500864 (abgeschlossen, EWin Care L1 (Bestätigen), 205,00 € netto/J., Start 2024-09-10, Ende 2026-05-31): Win Care L1 SRplus Einzelplatz Win Care L1 Schnittstelle PayOne/Tim
Mesonic-Zuordnung: STEINKELLNER MIETFAHRZEUGE (Dublette 34230)'),
  ('', 'Wohnideeen in Holz', 'Feistritz ob Bleiburg 109', '9143', 'Feistritz Ob Bleiburg', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (31.05.2026)', '2026-05-31'::timestamptz, NOW(), 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500862 (abgeschlossen, EWin Care L1 (Bestätigen), 132,02 € netto/J., Start 2024-09-10, Ende 2026-05-31): Win Care L1 SRplus Einzelplatz
⚠ Mesonic-Kd.Nr. nicht gefunden — bitte zuordnen.'),
  ('271587', 'Kelih Mirjam', 'Zell-Pfarre 67', '9170', 'Ferlach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (31.12.2025)', '2025-12-31'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2402347 (abgeschlossen, EWin Care L1 (Auto), 238,01 € netto/J., Start 2024-12-30, Ende 2025-12-31): Win Care L1 SRplus Einzelplatz Win Care L1 RKSV Fonwebser. Schnittst. Win Care L1 DSGVO Einzelbetrieb
Mesonic-Zuordnung: Mesonic-Adresse Viktring'),
  ('29890', 'Genussland Rosental Ferlacher Kommunal GmbH', 'Sponheimerplatz 1', '9170', 'Ferlach', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (30.11.2025)', '2025-11-30'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500710 (abgeschlossen, EWin Care L1 (Auto), 126,94 € netto/J., Start 2024-10-31, Ende 2025-06-05): Win Care L1 SRplus Einzelplatz
- V2500879 (abgeschlossen, EWin Care L1 (Auto), 493,73 € netto/J., Start 2024-09-10, Ende 2025-11-30): Win Care L1 V5 Einzelplatz Win Care L1 zusätzlicher Arbeitsplatz Win Care L1 Terminal für ZVT
Mesonic-Zuordnung: FERLACHER KOMMUNAL GMBH Kirchgasse 5'),
  ('237048', 'P&B Pools & Bikes GmbH', 'Alte Straße 2', '9431', 'St. Stefan', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (05.06.2025)', '2025-06-05'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500679 (abgeschlossen, EWin Care L1 (Auto), 241,19 € netto/J., Start 2024-10-31, Ende 2025-06-05): Win Care L1 Light Einzelplatz
Mesonic-Zuordnung: P&B POOLS AND MORE GMBH Völkermarkt'),
  ('236869', 'Scharf Karin Masseurin', 'Forellenweg 2', '9412', 'St.Margareten', 'ETRON onRetail V1', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (06.06.2025)', '2025-06-06'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2200560 (abgeschlossen, EoR V1 (Auto), 197,08 € netto/J., Start 2019-06-06, Ende 2025-05-29): onRetail Start S onRetail RKSV Sorglos RKSV Modul pro Kasse
- V2501050 (abgeschlossen, EoR V2 (Auto), 197,08 € netto/J., Start 2019-06-06, Ende 2025-06-06): onRetail V2/24 Paket Kasse Start onRetail V2 RKSV'),
  ('238320', 'Gebetsroither Turnersee Resort GmbH', 'Unternarrach 21', '9122', 'St. Kanzian am Klopeiner See', 'ETRON Win Light', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (27.03.2025)', '2025-03-27'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500474 (abgeschlossen, EWin Care L1 (Auto), 311,36 € netto/J., Start 2025-03-25, Ende 2025-03-27): Win Care L1 Light Einzelplatz Win Care L1 Schnittstelle PayOne/Tim'),
  ('237259', 'Neumann Katharina', 'Dieselgasse 3', '9020', 'Klagenfurt', 'ETRON onRetail V1', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (16.11.2022)', '2022-11-16'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2200686 (abgeschlossen, EoR V1 (Auto), 180,38 € netto/J., Start 2021-01-12, Ende 2022-11-16): onRetail Start S onRetail RKSV Sorglos RKSV Modul pro Kasse'),
  ('237217', 'Motec', 'Feldweg 7', '9400', 'Wolfsberg', 'ETRON onRetail V1', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (29.09.2022)', '2022-09-29'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2200681 (abgeschlossen, EoR V1 (Auto), 323,55 € netto/J., Start 2020-11-20, Ende 2022-09-29): onRetail Start S onRetail Erweiterung auf max. 1.000 Produkte onRetail RKSV Sorglos RKSV Modul pro Kasse onRetail zus. Kasse für Kasse Start S'),
  ('237120', 'Bäckerei Conny Cafe', 'Hauptplatz 36', '9462', 'Bad St. Leonhard', 'ETRON onRetail V1', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (20.12.2022)', '2022-12-20'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2200672 (abgeschlossen, EoR V1 (Auto), 223,32 € netto/J., Start 2020-07-06, Ende 2022-12-20): onRetail Start S onRetail Erweiterung auf max. 1.000 Produkte onRetail RKSV Sorglos RKSV Modul pro Kasse
Mesonic-Zuordnung: CONNY´S CAFE'),
  ('236774', 'Hairzlich - Frieseursalon mit Herz', 'Hauptstraße 16', '9431', 'St.Stefan', 'ETRON Win SRplus', 'etron', 'etron_portal', FALSE, 'new', 'closed', 'ETRON-Abo beendet (31.01.2026)', '2026-01-31'::timestamptz, NULL, 'ETRON-Abos (my.etron.info, Stand 2026-12-01):
- V2500094 (abgeschlossen, EWin Care L1 (Auto), 204,99 € netto/J., Start 2025-01-31, Ende 2026-01-31): Win Care L1 SRplus Einzelplatz Win Care L1 Schnittst. Six/Payone');
END $$;
