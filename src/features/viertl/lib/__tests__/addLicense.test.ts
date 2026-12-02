import { describe, it, expect } from 'vitest';

import { defaultHardwareNeeded, findExistingForKdnr, pickedToCreate } from '../addLicense';
import type { ViertlLicense } from '../../types';

function lic(over: Partial<ViertlLicense>): ViertlLicense {
  return {
    id: 'x', mesonicKdnr: '1', name: 'N', vendor: 'gastrotouch', deviceModel: null, source: null,
    contact: null, street: null, plz: null, ort: null, email: null, emailCheckedAt: null,
    gastrotouchVersion: null, lastUpdate: null, hardwareModel: null, hardwareNeeded: false,
    wartung: 'none', status: 'new', customerStatus: 'active', closedReason: null, closedAt: null,
    notes: null, linkedOfferId: null, linkedTicketId: null, updatedById: null, updatedByName: null,
    createdAt: '', updatedAt: '', ...over,
  };
}

describe('defaultHardwareNeeded', () => {
  it('card-swap vendors (Gastrotouch, ETRON) need no hardware', () => {
    expect(defaultHardwareNeeded('gastrotouch')).toBe(false);
    expect(defaultHardwareNeeded('etron')).toBe(false);
  });
  it('register vendors (Sharp, RCH, BHS) need replacement hardware', () => {
    expect(defaultHardwareNeeded('sharp')).toBe(true);
    expect(defaultHardwareNeeded('rch')).toBe(true);
    expect(defaultHardwareNeeded('bhs')).toBe(true);
  });
});

describe('findExistingForKdnr', () => {
  const rows = [
    lic({ id: 'a', mesonicKdnr: '271000', vendor: 'etron' }),
    lic({ id: 'b', mesonicKdnr: '271000', vendor: 'sharp' }),
    lic({ id: 'c', mesonicKdnr: '999', vendor: 'etron' }),
    lic({ id: 'd', mesonicKdnr: '', vendor: 'etron' }),
  ];
  it('splits hits into same list vs. other lists', () => {
    const r = findExistingForKdnr(rows, ' 271000 ', 'etron');
    expect(r.sameVendor.map((l) => l.id)).toEqual(['a']);
    expect(r.otherVendor.map((l) => l.id)).toEqual(['b']);
  });
  it('empty kdnr never matches the rows without a Kd.Nr.', () => {
    expect(findExistingForKdnr(rows, '', 'etron')).toEqual({ sameVendor: [], otherVendor: [] });
  });
});

describe('pickedToCreate', () => {
  it('maps the CustomerPicker payload (company = name, name = contact)', () => {
    const c = pickedToCreate(
      { company: 'Gasthof Post', name: 'Hr. Maier', email: 'a@b.at', street: 'Weg 1', zip: '9020', city: 'Klagenfurt', mesonicId: '271234' },
      { vendor: 'etron', hardwareNeeded: false, deviceModel: 'X', notes: 'n' },
    );
    expect(c).toEqual({
      mesonicKdnr: '271234', name: 'Gasthof Post', vendor: 'etron', hardwareNeeded: false,
      deviceModel: 'X', notes: 'n', contact: 'Hr. Maier', street: 'Weg 1', plz: '9020', ort: 'Klagenfurt', email: 'a@b.at',
    });
  });
  it('falls back to the contact name when Mesonic has no company name', () => {
    const c = pickedToCreate({ company: '', name: 'Kristina Zec', mesonicId: '5' }, { vendor: 'etron', hardwareNeeded: false });
    expect(c.name).toBe('Kristina Zec');
    expect(c.contact).toBeNull();
  });
});
