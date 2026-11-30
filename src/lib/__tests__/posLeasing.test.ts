import { describe, it, expect } from 'vitest';
import { computePosLeasing, compactLeasingConditions, isLeasableTerm } from '../posLeasing';
import { buildCopierOffer, computeGrenkeLeasing, GRENKE } from '../copierOffer';
import { SHARP } from '../../features/offers/data/catalogs';

describe('computePosLeasing — the lease term is the offer Laufzeit', () => {
  it('Laufzeit 60: one-time + monthly × 60 at the 60-month factor', () => {
    const r = computePosLeasing({ termMonths: 60, onceNet: 2000, monthlyNet: 49 });
    expect(r.available).toBe(true);
    expect(r.assetBase).toBe(2000 + 49 * 60); // 4940
    expect(r.financedBase).toBe(4940);
    expect(r.leasing.termMonths).toBe(60);
    expect(r.leasing.factor).toBe(GRENKE.factorByTerm[60]);
    expect(r.leasing.rate).toBe(97.81); // 4940 × 1,98%
    expect(r.leasing.restwert).toBe(247); // 5%
    expect(r.leasing.vertragsgebuehr).toBe(49.4); // 1%
    expect(r.leasing.bearbeitungsgebuehr).toBe(75);
  });

  it('Laufzeit 36: monthly × 36 and the 36-month factor', () => {
    const r = computePosLeasing({ termMonths: 36, onceNet: 2000, monthlyNet: 49 });
    expect(r.available).toBe(true);
    expect(r.assetBase).toBe(2000 + 49 * 36); // 3764
    expect(r.leasing.factor).toBe(GRENKE.factorByTerm[36]);
    expect(r.leasing.rate).toBe(118.57); // 3764 × 3,15%
  });

  it('matches the screenshot case: €6.533 once + €89/mo at 60 → €11.873 → €235,09', () => {
    const r = computePosLeasing({ termMonths: 60, onceNet: 6533, monthlyNet: 89 });
    expect(r.financedBase).toBe(11873);
    expect(r.leasing.rate).toBe(235.09);
  });

  it.each([12, 24, 48, 72, 0])('Laufzeit %i is not a Grenke term → not available', (term) => {
    expect(computePosLeasing({ termMonths: term, onceNet: 2000, monthlyNet: 49 }).available).toBe(false);
  });

  it('ignores a term stored in the conditions — the Laufzeit wins', () => {
    const r = computePosLeasing({ termMonths: 60, onceNet: 1000, monthlyNet: 10 }, { leasingTermMonths: 36 });
    expect(r.leasing.termMonths).toBe(60);
    expect(r.assetBase).toBe(1600);
  });

  it('includes the yearly Wartung for the lease years (yearly × term / 12)', () => {
    const r60 = computePosLeasing({ termMonths: 60, onceNet: 2000, monthlyNet: 49, yearlyNet: 120 });
    expect(r60.assetBase).toBe(2000 + 49 * 60 + 120 * 5); // 5540
    const r36 = computePosLeasing({ termMonths: 36, onceNet: 2000, monthlyNet: 49, yearlyNet: 120 });
    expect(r36.assetBase).toBe(2000 + 49 * 36 + 120 * 3); // 4124
    expect(r36.leasing.rate).toBe(129.91); // 4124 × 3,15%
  });

  it('one-time-only offers finance just the one-time costs', () => {
    expect(computePosLeasing({ termMonths: 60, onceNet: 1500, monthlyNet: 0 }).financedBase).toBe(1500);
  });

  it('applies 2% Rabatt, then Hardware-Rücknahme, then Mietsonderzahlung', () => {
    const r = computePosLeasing(
      { termMonths: 60, onceNet: 1000, monthlyNet: 0, rabattActive: true, takeBack: 100 },
      { mietsonderzahlung: 80 },
    );
    expect(r.assetBase).toBe(1000);
    expect(r.financedBase).toBe(1000 * 0.98 - 100 - 80); // 800
    expect(r.leasing.mietsonderzahlung).toBe(80);
  });

  it('never goes below zero and ignores negative/NaN inputs', () => {
    expect(computePosLeasing({ termMonths: 60, onceNet: 100, monthlyNet: 0, takeBack: 500 }).financedBase).toBe(0);
    expect(computePosLeasing({ termMonths: 60, onceNet: NaN, monthlyNet: -5 }).financedBase).toBe(0);
  });

  it('honours factor, Restwert, Bearbeitungsgebühr and rate overrides', () => {
    const r = computePosLeasing(
      { termMonths: 60, onceNet: 1000, monthlyNet: 0 },
      { leasingFactorOverride: 0.02, restwertPercentOverride: 10, bearbeitungsgebuehrOverride: 0 },
    );
    expect(r.leasing.rate).toBe(20);
    expect(r.leasing.restwert).toBe(100);
    expect(r.leasing.restwertPercent).toBe(10);
    expect(r.leasing.bearbeitungsgebuehr).toBe(0);

    const manual = computePosLeasing({ termMonths: 60, onceNet: 1000, monthlyNet: 0 }, { leasingRateOverride: 33.333 });
    expect(manual.leasing.rate).toBe(33.33);
    expect(manual.leasing.rateOverridden).toBe(true);
  });
});

describe('isLeasableTerm', () => {
  it('accepts only the validated Grenke terms', () => {
    expect(isLeasableTerm(36)).toBe(true);
    expect(isLeasableTerm(60)).toBe(true);
    expect(isLeasableTerm(12)).toBe(false);
    expect(isLeasableTerm(null)).toBe(false);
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
    expect(computePosLeasing({ termMonths: 60, onceNet: 3594.73, monthlyNet: 0 }).leasing.rate).toBe(71.18);
    expect(computePosLeasing({ termMonths: 36, onceNet: 3594.73, monthlyNet: 0 }).leasing.rate).toBe(113.23);
  });
});

describe('compactLeasingConditions', () => {
  it('drops undefined fields and the term (it comes from the Laufzeit)', () => {
    expect(compactLeasingConditions(null)).toBeNull();
    expect(compactLeasingConditions({ leasingFactorOverride: undefined })).toBeNull();
    expect(compactLeasingConditions({ leasingTermMonths: 36 })).toBeNull();
    expect(compactLeasingConditions({ leasingTermMonths: 36, mietsonderzahlung: 200 })).toEqual({ mietsonderzahlung: 200 });
  });
});
