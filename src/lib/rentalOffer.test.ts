import { describe, it, expect } from 'vitest';
import {
  buildRentalOffer,
  softwareUnitPrice,
  rentalTerm,
  rentalLineFields,
  rentalLineName,
  rentalNetto,
  hasNettoOverride,
  emptyRentalState,
  RENTAL_TERMS,
  RENTAL_HARDWARE,
  RENTAL_SERVICES,
  RENTAL_SOFTWARE_IDS,
  RENTAL_LINE_ID,
  type RentalState,
  type RentalTermKey,
} from './rentalOffer';
import { ALL } from '../features/offers/data/catalogs';
import { computeTotals, type Cart } from './totals';
import { buildCopierOffer } from './copierOffer';

// bessa ids used across the tests (see RENTAL_SOFTWARE_IDS).
const MOBILE_KASSA = '3942f638-1abb-4be9-85a5-d3bf442aa3d8'; // code 100, p:{y:19,s:25,m:30,e:38}
const KARTENZAHLUNG = '65e7e1a8-23b3-444f-8b18-c5ca7312cf28'; // code 040, p:{y:12,s:15,m:18,e:24}
const KLEINER_HANDEL = 'cb003c42-11dc-48c9-a5de-68a2c998501a'; // code 110, p:{y:24,s:30,m:40,e:48}
const GASTRO_KIOSK = 'd2c207cf-3c6f-41f6-a1df-739e8e48d4bb'; // code 203, p:{y:99,s:125}
const STANDALONE_MOBILE = 'standalone-mobile'; // Einstand 259

// The scenario captured in the source spreadsheet:
//   Hardware:  Standalone Mobile Kasse ×2 (Einstand 259) → Summe Hardware 518
//   Services:  Fiskalisierung ×2 (190), Arbeitszeit ×2 (120) → 620
//   Software:  Mobile Kasse ×2, Kreditkartenmodul ×2
function sheetState(term: RentalTermKey): RentalState {
  return {
    term,
    hardware: { [STANDALONE_MOBILE]: 2 },
    services: { fiskalisierung: 2, arbeitszeit: 2 },
    software: { [MOBILE_KASSA]: 2, [KARTENZAHLUNG]: 2 },
  };
}

describe('rental catalog integrity', () => {
  it('every software id resolves to a known bessa item', () => {
    for (const id of RENTAL_SOFTWARE_IDS) {
      expect(ALL[id], `software id ${id}`).toBeDefined();
    }
  });

  it('has the four timespans with the documented break-even factors', () => {
    expect(RENTAL_TERMS.map((t) => t.key)).toEqual(['1-3d', '2mo', '6mo', '12mo']);
    expect(RENTAL_TERMS.map((t) => t.breakEven)).toEqual([5, 2, 1, 1]);
    expect(RENTAL_TERMS.map((t) => t.months)).toEqual([1, 2, 6, 12]);
    expect(RENTAL_TERMS.map((t) => t.tier)).toEqual(['event', '2mo', '6mo', '12mo']);
  });

  it('hardware Einstand table matches the sheet', () => {
    const byId = Object.fromEntries(RENTAL_HARDWARE.map((h) => [h.id, h.einstand]));
    expect(byId['hauptkasse']).toBe(470);
    expect(byId['standalone-mobile']).toBe(259);
    expect(byId['kassenlade']).toBe(80);
    expect(byId['kuechenmonitor']).toBe(1190);
  });

  it('offers the Kleiner Handelsbetrieb licence among the software', () => {
    expect(RENTAL_SOFTWARE_IDS).toContain(KLEINER_HANDEL);
    expect(ALL[KLEINER_HANDEL]?.name).toBe('Kleiner Handelsbetrieb');
  });

  it('offers the bessa Gastro Kiosk licence among the software', () => {
    expect(RENTAL_SOFTWARE_IDS).toContain(GASTRO_KIOSK);
    expect(ALL[GASTRO_KIOSK]?.name).toBe('Gastro-Kiosk-Bestellungen');
  });

  it('services are fixed prices', () => {
    const byId = Object.fromEntries(RENTAL_SERVICES.map((s) => [s.id, s.price]));
    expect(byId['fiskalisierung']).toBe(190);
    expect(byId['arbeitszeit']).toBe(120);
  });

  it('offers a "Reinigung Leihstellung" service priced at 2h Arbeitszeit', () => {
    const reinigung = RENTAL_SERVICES.find((s) => s.id === 'reinigung')!;
    const arbeitszeit = RENTAL_SERVICES.find((s) => s.id === 'arbeitszeit')!;
    expect(reinigung.name).toBe('Reinigung Leihstellung');
    expect(reinigung.price).toBe(2 * arbeitszeit.price);
    // Carries the return-condition text as its calculator hint.
    expect(reinigung.hint).toMatch(/gesäubert zu retounieren/);
    expect(reinigung.hint).toMatch(/Reinigungspauschale verrechnet/);
  });
});

describe('software pricing derives from the bessa tiers', () => {
  it('1–3 Tage uses the flat event price (×1)', () => {
    const term = rentalTerm('1-3d');
    expect(softwareUnitPrice(MOBILE_KASSA, term)).toBe(38); // p.e
    expect(softwareUnitPrice(KARTENZAHLUNG, term)).toBe(24); // p.e
  });

  it('2 Monate uses the 2-Monats price × 2', () => {
    const term = rentalTerm('2mo');
    expect(softwareUnitPrice(MOBILE_KASSA, term)).toBe(60); // 30 × 2
    expect(softwareUnitPrice(KARTENZAHLUNG, term)).toBe(36); // 18 × 2
  });

  it('6 Monate uses the 6-Monats price × 6', () => {
    const term = rentalTerm('6mo');
    expect(softwareUnitPrice(MOBILE_KASSA, term)).toBe(150); // 25 × 6
    expect(softwareUnitPrice(KARTENZAHLUNG, term)).toBe(90); // 15 × 6
  });

  it('12 Monate uses the 12-Monats price × 12', () => {
    const term = rentalTerm('12mo');
    expect(softwareUnitPrice(MOBILE_KASSA, term)).toBe(ALL[MOBILE_KASSA]!.p!.y! * 12);
    expect(softwareUnitPrice(KLEINER_HANDEL, term)).toBe(ALL[KLEINER_HANDEL]!.p!.y! * 12);
  });

  it('tracks the live catalog price rather than a hard-coded number', () => {
    // Sanity: the unit price is exactly the catalog tier price × months.
    const item = ALL[MOBILE_KASSA]!;
    expect(softwareUnitPrice(MOBILE_KASSA, rentalTerm('6mo'))).toBe(item.p!.s! * 6);
  });

  it('prices the Kleiner Handelsbetrieb licence off its tiers', () => {
    expect(softwareUnitPrice(KLEINER_HANDEL, rentalTerm('1-3d'))).toBe(48); // p.e × 1
    expect(softwareUnitPrice(KLEINER_HANDEL, rentalTerm('2mo'))).toBe(80); // p.m 40 × 2
    expect(softwareUnitPrice(KLEINER_HANDEL, rentalTerm('6mo'))).toBe(180); // p.s 30 × 6
  });

  it('prices the bessa Gastro Kiosk licence off its tiers', () => {
    // Only the 12-/6-Monats tiers exist on code 203 (p:{y:99,s:125}).
    expect(softwareUnitPrice(GASTRO_KIOSK, rentalTerm('6mo'))).toBe(750); // p.s 125 × 6
    expect(softwareUnitPrice(GASTRO_KIOSK, rentalTerm('12mo'))).toBe(1188); // p.y 99 × 12
    // No 2-Monats/Event tier, so shorter terms fall back to the 12-Monats
    // rate (99). NOTE: this makes the short terms cheaper per unit than the
    // 6-month tier — add p.m/p.e to code 203 if a proper short-term rate is
    // wanted.
    expect(softwareUnitPrice(GASTRO_KIOSK, rentalTerm('2mo'))).toBe(198); // 99 × 2 (fallback)
    expect(softwareUnitPrice(GASTRO_KIOSK, rentalTerm('1-3d'))).toBe(99); // 99 × 1 (fallback)
  });
});

describe('Kassenlade hardware', () => {
  const withDrawer = (term: RentalTermKey): RentalState => ({
    term,
    hardware: { kassenlade: 1 },
    services: {},
    software: {},
  });

  it('pools the 80 € Einstand and divides by the break-even factor', () => {
    expect(buildRentalOffer(withDrawer('1-3d')).hardwareRental).toBeCloseTo(16, 2); // 80 / 5
    expect(buildRentalOffer(withDrawer('2mo')).hardwareRental).toBe(40); // 80 / 2
    expect(buildRentalOffer(withDrawer('6mo')).hardwareRental).toBe(80); // 80 / 1
    expect(buildRentalOffer(withDrawer('12mo')).hardwareRental).toBe(80); // 80 / 1
  });
});

describe('buildRentalOffer reproduces the spreadsheet totals', () => {
  const cases: Array<{ term: RentalTermKey; netto: number; brutto: number }> = [
    { term: '1-3d', netto: 847.6, brutto: 1017.12 },
    { term: '2mo', netto: 1071, brutto: 1285.2 },
    { term: '6mo', netto: 1618, brutto: 1941.6 },
  ];

  for (const c of cases) {
    it(`${c.term} → Netto ${c.netto} / Brutto ${c.brutto}`, () => {
      const r = buildRentalOffer(sheetState(c.term));
      expect(r.netto).toBeCloseTo(c.netto, 2);
      expect(r.brutto).toBeCloseTo(c.brutto, 2);
    });
  }

  it('pools hardware then divides by the break-even factor', () => {
    expect(buildRentalOffer(sheetState('1-3d')).hardwareSum).toBe(518);
    expect(buildRentalOffer(sheetState('1-3d')).hardwareRental).toBeCloseTo(103.6, 2); // 518 / 5
    expect(buildRentalOffer(sheetState('2mo')).hardwareRental).toBe(259); // 518 / 2
    expect(buildRentalOffer(sheetState('6mo')).hardwareRental).toBe(518); // 518 / 1
  });

  it('services are the same across every timespan', () => {
    expect(buildRentalOffer(sheetState('1-3d')).servicesSum).toBe(620);
    expect(buildRentalOffer(sheetState('2mo')).servicesSum).toBe(620);
    expect(buildRentalOffer(sheetState('6mo')).servicesSum).toBe(620);
  });

  it('software totals scale with the timespan', () => {
    expect(buildRentalOffer(sheetState('1-3d')).softwareSum).toBe(124); // 76 + 48
    expect(buildRentalOffer(sheetState('2mo')).softwareSum).toBe(192); // 120 + 72
    expect(buildRentalOffer(sheetState('6mo')).softwareSum).toBe(480); // 300 + 180
  });

  it('only includes lines with a quantity', () => {
    const r = buildRentalOffer(sheetState('6mo'));
    expect(r.hardwareLines).toHaveLength(1);
    expect(r.serviceLines).toHaveLength(2);
    expect(r.softwareLines).toHaveLength(2);
    expect(r.hardwareLines[0]!.id).toBe(STANDALONE_MOBILE);
  });
});

describe('rentalLineFields — the single offer line', () => {
  it('returns null for a rental with nothing selected', () => {
    expect(
      rentalLineFields({ term: '6mo', hardware: {}, services: {}, software: {} }),
    ).toBeNull();
  });

  it('pre-adds the cleaning service to a fresh rental', () => {
    const line = rentalLineFields(emptyRentalState())!;
    expect(line).not.toBeNull();
    expect(line.description).toContain('1× Reinigung Leihstellung');
    expect(line.price).toBe(240); // 2h Arbeitszeit, nothing else selected
  });

  it('names the line with the timespan and prices it at the netto', () => {
    const line = rentalLineFields(sheetState('6mo'))!;
    expect(line.id).toBe(RENTAL_LINE_ID);
    expect(line.name).toBe('Leihstellung POS, Laufzeit 6 Monate');
    expect(line.price).toBeCloseTo(1618, 2);
  });

  it('uses a free-text label override for the title without touching the price', () => {
    const base = sheetState('2mo');
    const line = rentalLineFields({ ...base, labelOverride: 'Leihstellung POS, Laufzeit 1 Woche' })!;
    expect(line.name).toBe('Leihstellung POS, Laufzeit 1 Woche');
    // Price stays the chosen (2-Monats) package net — the override is text only.
    expect(line.price).toBeCloseTo(rentalLineFields(base)!.price, 2);
  });

  it('falls back to the auto timespan title when the override is blank', () => {
    expect(rentalLineName({ ...sheetState('2mo'), labelOverride: '   ' })).toBe(
      'Leihstellung POS, Laufzeit 2 Monate',
    );
    expect(rentalLineName(sheetState('6mo'))).toBe('Leihstellung POS, Laufzeit 6 Monate');
    expect(rentalLineName(sheetState('12mo'))).toBe('Leihstellung POS, Laufzeit 12 Monate');
  });

  it('enumerates every item grouped by bucket in the description', () => {
    const line = rentalLineFields(sheetState('6mo'))!;
    expect(line.description).toBe(
      [
        'Hardware:',
        '2× Standalone Mobile Kasse',
        'Dienstleistung:',
        '2× Fiskalisierung pro Hauptkasse',
        '2× Arbeitszeit',
        'Software:',
        '2× Mobile Kassa',
        '2× Anbindung Kartenzahlungsterminal',
      ].join('\n'),
    );
  });
});

describe('manual net override', () => {
  it('hasNettoOverride only accepts a finite value ≥ 0', () => {
    expect(hasNettoOverride(sheetState('6mo'))).toBe(false);
    expect(hasNettoOverride({ ...sheetState('6mo'), nettoOverride: 1500 })).toBe(true);
    expect(hasNettoOverride({ ...sheetState('6mo'), nettoOverride: 0 })).toBe(true);
    expect(hasNettoOverride({ ...sheetState('6mo'), nettoOverride: -5 })).toBe(false);
    expect(hasNettoOverride({ ...sheetState('6mo'), nettoOverride: NaN })).toBe(false);
    expect(hasNettoOverride({ ...sheetState('6mo'), nettoOverride: Infinity })).toBe(false);
  });

  it('rentalNetto returns the calculated netto when no override is set', () => {
    expect(rentalNetto(sheetState('6mo'))).toBeCloseTo(1618, 2);
  });

  it('rentalNetto returns the override when set', () => {
    expect(rentalNetto({ ...sheetState('6mo'), nettoOverride: 1500 })).toBe(1500);
    expect(rentalNetto({ ...sheetState('6mo'), nettoOverride: 1500.555 })).toBe(1500.56); // round2
  });

  it('prices the offer line at the override, keeping name and description', () => {
    const base = sheetState('6mo');
    const line = rentalLineFields({ ...base, nettoOverride: 1500 })!;
    expect(line.price).toBe(1500);
    // Everything else is untouched — same title and item breakdown.
    expect(line.name).toBe(rentalLineFields(base)!.name);
    expect(line.description).toBe(rentalLineFields(base)!.description);
  });

  it('the override, not the calculation, drives the offer totals', () => {
    const fields = rentalLineFields({ ...sheetState('6mo'), nettoOverride: 1500 })!;
    ALL[RENTAL_LINE_ID] = { id: RENTAL_LINE_ID, name: fields.name, price: fields.price, t: 'o' } as never;
    const cart: Cart = {
      [RENTAL_LINE_ID]: { qty: 1, discountQty: 0, priceOverride: fields.price },
    };
    try {
      expect(computeTotals(cart, ALL).once).toBeCloseTo(1500, 2);
    } finally {
      delete ALL[RENTAL_LINE_ID];
    }
  });

  it('still returns null for an empty rental even with an override set', () => {
    // The override only prices an actual rental; nothing selected → no line.
    expect(
      rentalLineFields({ term: '6mo', hardware: {}, services: {}, software: {}, nettoOverride: 1500 }),
    ).toBeNull();
  });
});

describe('rental line drives the offer totals (regression)', () => {
  // Bug: the "Leihstellung POS" line showed one price while the EINMALIGE
  // KOSTEN summary showed another. Cause: the net was stashed only on the
  // mutable ALL entry, but the totals memo is keyed on `cart`, so it never
  // recomputed when the calculator changed. The fix carries the net on the
  // cart line (priceOverride) so line + totals stay in sync. Here we set a
  // deliberately WRONG price on the ALL entry so the test fails if the totals
  // ever read it instead of the price carried on the cart line.
  const terms: RentalTermKey[] = ['1-3d', '2mo', '6mo', '12mo'];
  for (const term of terms) {
    it(`${term}: summary once-total equals the rental line price`, () => {
      const fields = rentalLineFields(sheetState(term))!;
      ALL[RENTAL_LINE_ID] = { id: RENTAL_LINE_ID, name: fields.name, price: 999999, t: 'o' } as never;
      const cart: Cart = {
        [RENTAL_LINE_ID]: { qty: 1, discountQty: 0, priceOverride: fields.price },
      };
      try {
        expect(computeTotals(cart, ALL).once).toBeCloseTo(fields.price, 2);
      } finally {
        delete ALL[RENTAL_LINE_ID];
      }
    });
  }
});

describe('email total matches the PDF total (regression)', () => {
  // The PDF renders `totals.once`; the email's summary box shows the DB column
  // `total_once`, which is saved as `persistTotals.once`. For a rental (never a
  // copier offer) persistTotals === totals, so both must be the same number.
  // This models both sources — the real persistTotals branch + copier
  // detection — so it fails if a rental ever diverges the two.
  const terms: RentalTermKey[] = ['1-3d', '2mo', '6mo', '12mo'];
  for (const term of terms) {
    it(`${term}: email total_once equals PDF totals.once equals the line net`, () => {
      const fields = rentalLineFields(sheetState(term))!;
      ALL[RENTAL_LINE_ID] = { id: RENTAL_LINE_ID, name: fields.name, price: fields.price, t: 'o' } as never;
      const cart: Cart = {
        [RENTAL_LINE_ID]: { qty: 1, discountQty: 0, priceOverride: fields.price },
      };
      try {
        const totals = computeTotals(cart, ALL); // → the PDF's totals prop
        const copierOffer = buildCopierOffer(cart, ALL);
        // Mirrors OfferBuilderPage.persistTotals, whose `.once` is saved as the
        // DB total_once that the send-offer email summary renders.
        const persistTotals = copierOffer.isCopierOffer ? { ...totals } : totals;
        const emailTotalOnce = persistTotals.once;

        expect(copierOffer.isCopierOffer).toBe(false);
        expect(emailTotalOnce).toBeCloseTo(totals.once, 2); // email == PDF
        expect(emailTotalOnce).toBeCloseTo(fields.price, 2); // == shown line net
      } finally {
        delete ALL[RENTAL_LINE_ID];
      }
    });
  }
});

describe('edge cases', () => {
  it('a rental with nothing selected is all zeros', () => {
    const r = buildRentalOffer({ term: '6mo', hardware: {}, services: {}, software: {} });
    expect(r.hardwareSum).toBe(0);
    expect(r.hardwareRental).toBe(0);
    expect(r.netto).toBe(0);
    expect(r.brutto).toBe(0);
    expect(r.hardwareLines).toHaveLength(0);
  });

  it('brutto is always netto × 1.2', () => {
    const r = buildRentalOffer(sheetState('6mo'));
    expect(r.brutto).toBeCloseTo(r.netto * 1.2, 2);
  });
});
