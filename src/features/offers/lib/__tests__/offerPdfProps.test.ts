import { describe, it, expect } from 'vitest';
import { buildOfferPdfProps } from '../offerPdfProps';
import { computeAutoTerms } from '../../../../data/autoTermRules';
import { ALL } from '../../data/catalogs';

const state = {
  catalog: ALL,
  cart: { 'bk-100': { qty: 1, discountQty: 0 }, 'does-not-exist': { qty: 1, discountQty: 0 } },
  cartOrder: ['bk-100'],
  customer: { name: 'Max' },
  creator: { name: 'Rep' },
  totals: { monthly: 0, once: 479, yearly: 71.85, periodTotal: 550.85, maxMonths: 12 },
  notes: '',
  raten: 6,
  amortMonths: 24,
  laufzeitMonths: 36,
  kaution: 750,
  rabattActive: true,
  skontoActive: true,
  takeBack: { name: 'Alte Kassa', value: 100 },
  posLeasing: { leasingTermMonths: 36 },
  financingOptions: { miete: false },
  finanzOpen: true,
  mandatsRef: '123',
  serviceStartDate: '2026-12-01',
  copierOffer: { isCopierOffer: false },
  offerType: 'pos',
  lieferung: '4',
  zahlungsziel: '30 Tage netto',
};

describe('buildOfferPdfProps — one set of PDF inputs for print, send and sign', () => {
  it('carries Rabatt, Skonto, Hardware-Rücknahme and leasing conditions (the signed PDF used to drop them)', () => {
    const p = buildOfferPdfProps(state as any);
    expect(p.rabattActive).toBe(true);
    expect(p.skontoActive).toBe(true);
    expect(p.takeBack).toEqual({ name: 'Alte Kassa', value: 100 });
    expect(p.posLeasing).toEqual({ leasingTermMonths: 36 });
    expect(p.showFinancing).toBe(true);
    expect(p.financingOptions).toEqual({ miete: false });
    expect(p.raten).toBe(6);
  });

  it('carries the Miete Laufzeit, amortisation and Kaution (the sent PDF used to drop them)', () => {
    const p = buildOfferPdfProps(state as any);
    expect(p.amortMonths).toBe(24);
    expect(p.laufzeitMonths).toBe(36);
    expect(p.kaution).toBe(750);
  });

  it('uses the offer-type delivery/payment terms (the signed PDF used the defaults)', () => {
    const p = buildOfferPdfProps(state as any);
    expect(p.autoTerms).toEqual(computeAutoTerms(state.cart, { offerType: 'pos', lieferung: '4', zahlungsziel: '30 Tage netto' }));
    expect(p.autoTerms).toContain('Zahlungsziel: 30 Tage netto');
  });

  it('builds line + Wartung items from known catalog entries only', () => {
    const p = buildOfferPdfProps(state as any);
    expect(p.onceItems.map((i: any) => i.code)).toEqual(['100']);
    expect(p.wartungItems).toHaveLength(1);
    expect(p.wartungItems[0]).toMatchObject({ id: 'bk-100', servicePercent: 15 });
  });

  it('flags rental offers', () => {
    expect(buildOfferPdfProps({ ...state, offerType: 'rental' } as any).isRental).toBe(true);
    expect(buildOfferPdfProps(state as any).isRental).toBe(false);
  });
});
