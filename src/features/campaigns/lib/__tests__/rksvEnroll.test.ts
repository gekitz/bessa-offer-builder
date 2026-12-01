import { describe, it, expect } from 'vitest';

import { filterLicensesForSegment, licenseToEnrollSubject } from '../rksvEnroll';
import type { ViertlLicense } from '../../../viertl/types';

function lic(over: Partial<ViertlLicense> = {}): ViertlLicense {
  return {
    id: 'l1',
    mesonicKdnr: '12345',
    name: 'Haus am Wald',
    vendor: 'gastrotouch',
    deviceModel: null,
    source: null,
    contact: null,
    street: null,
    plz: '4020',
    ort: 'Linz',
    email: 'a@b.at',
    emailCheckedAt: null,
    gastrotouchVersion: '67.25',
    lastUpdate: null,
    hardwareModel: null,
    hardwareNeeded: false,
    wartung: 'none',
    status: 'new',
    customerStatus: 'active',
    closedReason: null,
    closedAt: null,
    notes: null,
    linkedOfferId: null,
    linkedTicketId: null,
    updatedById: null,
    updatedByName: null,
    createdAt: '',
    updatedAt: '',
    ...over,
  };
}

describe('licenseToEnrollSubject — snapshot semantics (M1 crux)', () => {
  it('snapshots knownHardwareNeeded from the boolean column', () => {
    expect(licenseToEnrollSubject(lic({ hardwareNeeded: true }), 'w1').payload.knownHardwareNeeded).toBe(true);
    expect(licenseToEnrollSubject(lic({ hardwareNeeded: false }), 'w1').payload.knownHardwareNeeded).toBe(false);
  });

  it('versionOk=true for version >= 67.25 (same parse as the wizard)', () => {
    expect(licenseToEnrollSubject(lic({ gastrotouchVersion: '67.25' }), 'w1').payload.versionOk).toBe(true);
    expect(licenseToEnrollSubject(lic({ gastrotouchVersion: '68.00' }), 'w1').payload.versionOk).toBe(true);
  });

  it('versionOk=false for a parseable version < 67.25', () => {
    expect(licenseToEnrollSubject(lic({ gastrotouchVersion: '67.24' }), 'w1').payload.versionOk).toBe(false);
  });

  it('versionOk is ABSENT (undefined, not false) for null/junk version', () => {
    const nullVer = licenseToEnrollSubject(lic({ gastrotouchVersion: null }), 'w1');
    expect(nullVer.payload.versionOk).toBeUndefined();
    expect('versionOk' in nullVer.payload).toBe(false); // key not stamped (C1)

    const junk = licenseToEnrollSubject(lic({ gastrotouchVersion: 'kaputt' }), 'w1');
    expect(junk.payload.versionOk).toBeUndefined();
    expect('versionOk' in junk.payload).toBe(false);
  });

  it('passes through id (write-back key), name, email and batch', () => {
    const s = licenseToEnrollSubject(lic({ id: 'lic-uuid', name: 'X', email: null }), 'welle-2026');
    expect(s.subjectType).toBe('viertl_license');
    expect(s.subjectId).toBe('lic-uuid');
    expect(s.name).toBe('X');
    expect(s.email).toBeNull();
    expect(s.batch).toBe('welle-2026');
  });
});

describe('filterLicensesForSegment', () => {
  const licenses = [
    lic({ id: '1', name: 'Alpha', customerStatus: 'active', hardwareNeeded: true, email: 'a@x.at', ort: 'Wien' }),
    lic({ id: '2', name: 'Beta', customerStatus: 'closed', hardwareNeeded: false, email: null, ort: 'Graz' }),
    lic({ id: '3', name: 'Gamma', customerStatus: 'active', hardwareNeeded: false, email: null, ort: 'Linz', contact: 'Frau Müller' }),
  ];

  it('empty filter returns all', () => {
    expect(filterLicensesForSegment(licenses, {})).toHaveLength(3);
  });

  it('customerStatus filters (drops non-matching)', () => {
    const active = filterLicensesForSegment(licenses, { customerStatus: 'active' });
    expect(active.map((l) => l.id)).toEqual(['1', '3']);
  });

  it('hardwareNeeded-only keeps only licenses needing hardware', () => {
    const hw = filterLicensesForSegment(licenses, { hardwareNeeded: true });
    expect(hw.map((l) => l.id)).toEqual(['1']);
  });

  it('withEmailOnly excludes null-email licenses; default keeps them (print segment, C3)', () => {
    expect(filterLicensesForSegment(licenses, { withEmailOnly: true }).map((l) => l.id)).toEqual(['1']);
    // default (false / absent) keeps no-email licenses
    expect(filterLicensesForSegment(licenses, {}).map((l) => l.id)).toEqual(['1', '2', '3']);
  });

  it('search matches over name / ort / kdnr / contact (ViertlPage haystack)', () => {
    expect(filterLicensesForSegment(licenses, { search: 'gamma' }).map((l) => l.id)).toEqual(['3']);
    expect(filterLicensesForSegment(licenses, { search: 'graz' }).map((l) => l.id)).toEqual(['2']);
    expect(filterLicensesForSegment(licenses, { search: 'müller' }).map((l) => l.id)).toEqual(['3']);
    expect(filterLicensesForSegment(licenses, { search: '12345' })).toHaveLength(3); // shared kdnr
  });

  it('combines predicates (active + with-email)', () => {
    expect(
      filterLicensesForSegment(licenses, { customerStatus: 'active', withEmailOnly: true }).map((l) => l.id),
    ).toEqual(['1']);
  });

  it('status filters to a single pipeline stage (e.g. mailed / "Versendet")', () => {
    const rows = [
      lic({ id: 'a', status: 'mailed' }),
      lic({ id: 'b', status: 'mailed' }),
      lic({ id: 'c', status: 'new' }),
      lic({ id: 'd', status: 'replied' }),
    ];
    expect(filterLicensesForSegment(rows, { status: 'mailed' }).map((l) => l.id)).toEqual(['a', 'b']);
    // 'all' (or absent) does not filter by status
    expect(filterLicensesForSegment(rows, { status: 'all' })).toHaveLength(4);
    expect(filterLicensesForSegment(rows, {})).toHaveLength(4);
  });

  it('status combines with other predicates (mailed + active + with-email)', () => {
    const rows = [
      lic({ id: 'a', status: 'mailed', customerStatus: 'active', email: 'a@x.at' }),
      lic({ id: 'b', status: 'mailed', customerStatus: 'active', email: null }),
      lic({ id: 'c', status: 'mailed', customerStatus: 'closed', email: 'c@x.at' }),
    ];
    expect(
      filterLicensesForSegment(rows, { status: 'mailed', customerStatus: 'active', withEmailOnly: true }).map((l) => l.id),
    ).toEqual(['a']);
  });

  describe('vendor filter (Signaturtausch Phase A)', () => {
    const rows = [
      lic({ id: '1', vendor: 'gastrotouch' }),
      lic({ id: '2', vendor: 'sharp' }),
      lic({ id: '3', vendor: 'rch' }),
    ];

    it('narrows to a single vendor', () => {
      expect(filterLicensesForSegment(rows, { vendor: 'sharp' }).map((l) => l.id)).toEqual(['2']);
    });

    it("'all' (or absent) does not filter by vendor", () => {
      expect(filterLicensesForSegment(rows, { vendor: 'all' }).map((l) => l.id)).toEqual(['1', '2', '3']);
      expect(filterLicensesForSegment(rows, {}).map((l) => l.id)).toEqual(['1', '2', '3']);
    });

    it('combines with other predicates (sharp + active drops a closed sharp row)', () => {
      const mixed = [
        lic({ id: 's-active', vendor: 'sharp', customerStatus: 'active' }),
        lic({ id: 's-closed', vendor: 'sharp', customerStatus: 'closed' }),
        lic({ id: 'g-active', vendor: 'gastrotouch', customerStatus: 'active' }),
      ];
      expect(
        filterLicensesForSegment(mixed, { vendor: 'sharp', customerStatus: 'active' }).map((l) => l.id),
      ).toEqual(['s-active']);
    });

    it('segments ETRON card-swap customers (active only, no hardware)', () => {
      const mixed = [
        lic({ id: 'e-active', vendor: 'etron', customerStatus: 'active', hardwareNeeded: false }),
        lic({ id: 'e-closed', vendor: 'etron', customerStatus: 'closed', hardwareNeeded: false }),
        lic({ id: 's-active', vendor: 'sharp', customerStatus: 'active', hardwareNeeded: true }),
      ];
      expect(
        filterLicensesForSegment(mixed, { vendor: 'etron', customerStatus: 'active' }).map((l) => l.id),
      ).toEqual(['e-active']);
    });
  });
});
