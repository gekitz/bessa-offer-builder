import { describe, it, expect } from 'vitest';
import { computePosLeasing, compactLeasingConditions } from '../posLeasing';
import { buildCopierOffer, computeGrenkeLeasing, GRENKE } from '../copierOffer';
import { SHARP } from '../../features/offers/data/catalogs';

describe('computePosLeasing', () => {
  it('finances one-time + monthly × 60 by default at the 60-month factor', () => {
    const r = computePosLeasing({ onceNet: 2000, monthlyNet: 49 });
    expect(r.assetBase).toBe(2000 + 49 * 60); // 4940
    expect(r.financedBase).toBe(4940);
    expect(r.leasing.termMonths).toBe(60);
    expect(r.leasing.factor).toBe(GRENKE.factorByTerm[60]);
    expect(r.leasing.rate).toBe(97.81); // 4940 × 1,98%
    expect(r.leasing.restwert).toBe(247); // 5%
    expect(r.leasing.vertragsgebuehr).toBe(49.4); // 1%
    expect(r.leasing.bearbeitungsgebuehr).toBe(75);
  });

  it('a 36-month lease takes monthly × 36 and the 36-month factor', () => {
    const r = computePosLeasing({ onceNet: 2000, monthlyNet: 49 }, { leasingTermMonths: 36 });
    expect(r.assetBase).toBe(2000 + 49 * 36); // 3764
    expect(r.leasing.factor).toBe(GRENKE.factorByTerm[36]);
    expect(r.leasing.rate).toBe(118.57); // 3764 × 3,15%
  });

  it('includes the yearly Wartung for the lease years (yearly × term / 12)', () => {
    const r60 = computePosLeasing({ onceNet: 2000, monthlyNet: 49, yearlyNet: 120 });
    expect(r60.assetBase).toBe(2000 + 49 * 60 + 120 * 5); // 5540
    const r36 = computePosLeasing({ onceNet: 2000, monthlyNet: 49, yearlyNet: 120 }, { leasingTermMonths: 36 });
    expect(r36.assetBase).toBe(2000 + 49 * 36 + 120 * 3); // 4124
    expect(r36.leasing.rate).toBe(129.91); // 4124 × 3,15%
  });

  it('one-time-only offers finance just the one-time costs', () => {
    const r = computePosLeasing({ onceNet: 1500, monthlyNet: 0 });
    expect(r.financedBase).toBe(1500);
  });

  it('applies 2% Rabatt, then Hardware-Rücknahme, then Mietsonderzahlung', () => {
    const r = computePosLeasing(
      { onceNet: 1000, monthlyNet: 0, rabattActive: true, takeBack: 100 },
      { mietsonderzahlung: 80 },
    );
    expect(r.assetBase).toBe(1000);
    expect(r.financedBase).toBe(1000 * 0.98 - 100 - 80); // 800
    expect(r.leasing.mietsonderzahlung).toBe(80);
  });

  it('never goes below zero and ignores negative/NaN inputs', () => {
    expect(computePosLeasing({ onceNet: 100, monthlyNet: 0, takeBack: 500 }).financedBase).toBe(0);
    expect(computePosLeasing({ onceNet: NaN, monthlyNet: -5 }).financedBase).toBe(0);
  });

  it('honours factor, Restwert, Bearbeitungsgebühr and rate overrides', () => {
    const r = computePosLeasing(
      { onceNet: 1000, monthlyNet: 0 },
      { leasingFactorOverride: 0.02, restwertPercentOverride: 10, bearbeitungsgebuehrOverride: 0 },
    );
    expect(r.leasing.rate).toBe(20);
    expect(r.leasing.restwert).toBe(100);
    expect(r.leasing.restwertPercent).toBe(10);
    expect(r.leasing.bearbeitungsgebuehr).toBe(0);

    const manual = computePosLeasing({ onceNet: 1000, monthlyNet: 0 }, { leasingRateOverride: 33.333 });
    expect(manual.leasing.rate).toBe(33.33);
    expect(manual.leasing.rateOverridden).toBe(true);
  });
});

describe('computeGrenkeLeasing is the one engine for copier and PoS', () => {
  it('copier leasing still matches the validated Grenke quote (€3.594,73 → €71,18)', () => {
    const device = SHARP.find((d) => d.code === 'BP51C26')!;
    const offer = buildCopierOffer({ [device.id]: { qty: 1, saleMode: 'leasing' } }, { [device.id]: device });
    expect(offer.financedBase).toBe(3594.73);
    expect(offer.leasing.rate).toBe(71.18);
    expect(offer.leasing).toEqual(computeGrenkeLeasing(offer.financedBase, {}));
  });

  it('PoS leasing on the same base yields the same rate as the copier engine', () => {
    expect(computePosLeasing({ onceNet: 3594.73, monthlyNet: 0 }).leasing.rate).toBe(71.18);
    expect(computePosLeasing({ onceNet: 3594.73, monthlyNet: 0 }, { leasingTermMonths: 36 }).leasing.rate).toBe(113.23);
  });
});

describe('compactLeasingConditions', () => {
  it('drops undefined fields and returns null when nothing is set', () => {
    expect(compactLeasingConditions(null)).toBeNull();
    expect(compactLeasingConditions({ leasingFactorOverride: undefined })).toBeNull();
    expect(compactLeasingConditions({ leasingTermMonths: 36, mietsonderzahlung: undefined })).toEqual({ leasingTermMonths: 36 });
  });
});
