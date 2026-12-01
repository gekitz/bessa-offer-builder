-- ════════════════════════════════════════════════════════════════════
-- Signaturtausch: Hersteller ETRON zulassen
--
-- ETRON-Kunden (ETRON Win / onRetail, Abos über my.etron.info) brauchen
-- wie Gastrotouch nur eine neue Signaturkarte, keine neue Hardware
-- (→ Kampagne Type A). Die Kundenliste selbst kommt als eigener Seed
-- (20261201143714_seed_etron_signaturtausch.sql).
-- ════════════════════════════════════════════════════════════════════

ALTER TABLE viertl_licenses DROP CONSTRAINT IF EXISTS viertl_licenses_vendor_check;
ALTER TABLE viertl_licenses ADD CONSTRAINT viertl_licenses_vendor_check
  CHECK (vendor IN ('gastrotouch','sharp','rch','bhs','etron'));
