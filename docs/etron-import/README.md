# ETRON customer list — Signaturtausch import source

Durable record of the ETRON (`vendor=etron`) rows in `viertl_licenses` (the Signaturtausch register).

## Source
- **my.etron.info → Abonnements** (KITZ reseller portal), read 2026-12-01: 72 subscriptions
  (list + each detail page: Referenz, Start/Ende, Lieferadresse = end customer, Produkte).
- Billing address is always KITZ → all are our resale customers.

## Files
- `etron_subscriptions_raw.txt` — raw extract (one line per subscription).
- `etron_subscriptions.csv` — cleaned: name, street/PLZ/Ort split, product line, plan, dates, net €/year, products.
- `kdnr_mapping.csv` — ETRON customer → Mesonic Kontonummer (name search + PLZ/street check; ambiguous
  ones decided by hand, see `match_note`). 10 customers had no Mesonic hit.

## Import (migration `20261201143714_seed_etron_signaturtausch.sql`, applied 2026-12-01)
- One row per Mesonic account (subscriptions of the same customer merged; details in `notes`).
- `hardware_needed=false` → new signature card (campaign Type A), `status=new`, `source=etron_portal`.
- `customer_status`: `active` if any subscription is „Laufend", else `closed` (closed_at = last end date).
- Result: **60 rows — 48 active, 12 closed**; 10 with empty `mesonic_kdnr` (assign in the detail view;
  `email_checked_at` pre-set so the Mesonic backfill skips them).
