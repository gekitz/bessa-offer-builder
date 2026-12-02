// Manuelles Anlegen eines Signaturtausch-Eintrags: reine Helfer
// (unit-testbar) für den „Kunde hinzufügen"-Dialog.

import type { ViertlLicense, ViertlLicenseCreate, ViertlVendor } from '../types';

// Auswahl aus dem CustomerPicker (src/components/CustomerPicker.jsx).
export interface PickedCustomer {
  company?: string | null;
  name?: string | null;      // Ansprechpartner
  email?: string | null;
  street?: string | null;
  zip?: string | null;
  city?: string | null;
  mesonicId?: string | null; // Kontonummer
}

// Gastrotouch + ETRON brauchen nur eine neue Signaturkarte (Kampagne
// Type A); Sharp/RCH/BHS-Registrierkassen werden ersetzt (Type B).
export function defaultHardwareNeeded(vendor: ViertlVendor): boolean {
  return vendor === 'sharp' || vendor === 'rch' || vendor === 'bhs';
}

// Bestehende Einträge zur selben Kd.Nr. — gleiche Liste zuerst. Eine Kd.Nr.
// darf mehrfach vorkommen (mehrere Standorte/Kassen), daher nur Warnung.
export function findExistingForKdnr(
  licenses: ViertlLicense[],
  kdnr: string,
  vendor: ViertlVendor,
): { sameVendor: ViertlLicense[]; otherVendor: ViertlLicense[] } {
  const k = kdnr.trim();
  if (!k) return { sameVendor: [], otherVendor: [] };
  const hits = licenses.filter((l) => l.mesonicKdnr.trim() === k);
  return {
    sameVendor: hits.filter((l) => l.vendor === vendor),
    otherVendor: hits.filter((l) => l.vendor !== vendor),
  };
}

export function pickedToCreate(
  picked: PickedCustomer,
  opts: { vendor: ViertlVendor; hardwareNeeded: boolean; deviceModel?: string | null; notes?: string | null },
): ViertlLicenseCreate {
  const name = (picked.company ?? '').trim() || (picked.name ?? '').trim();
  return {
    mesonicKdnr: (picked.mesonicId ?? '').trim(),
    name,
    vendor: opts.vendor,
    hardwareNeeded: opts.hardwareNeeded,
    deviceModel: opts.deviceModel ?? null,
    notes: opts.notes ?? null,
    contact: picked.company ? picked.name ?? null : null,
    street: picked.street ?? null,
    plz: picked.zip ?? null,
    ort: picked.city ?? null,
    email: picked.email ?? null,
  };
}
