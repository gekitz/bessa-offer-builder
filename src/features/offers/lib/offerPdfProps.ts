// The offer PDF's inputs, built in ONE place for every PDF the builder makes
// (Drucken, Senden, Unterschreiben). The three paths used to list the props by
// hand and the signing path drifted: the signed PDF dropped Rabatt, Skonto,
// Hardware-Rücknahme and the offer-type delivery/payment terms, and the sent
// PDF dropped the Miete Laufzeit/amortisation/Kaution — so the PDFs could
// show different figures than the builder.
// Callers add only what genuinely differs per path (accept QR, signatures).

import { computeAutoTerms } from '../../../data/autoTermRules';
import { orderedCartEntries } from '../../../lib/cartOrder';
import { buildLineItems } from '../../../lib/offerLineItems';
import { countedIds } from '../../../lib/optionGroups';
import { yearlyServicePerUnit, type Catalog } from '../../../lib/pricing';
import type { Cart } from '../../../lib/totals';
import type { LeasingConditions } from '../../../lib/copierOffer';
import type { FinancingOptions } from '../../../lib/financingOptions';

export interface OfferPdfState {
  catalog: Catalog;
  cart: Cart;
  cartOrder: string[];
  customer: unknown;
  creator: unknown;
  totals: { monthly: number; once: number; yearly: number; periodTotal: number; maxMonths: number; [k: string]: unknown };
  notes: string;
  raten: number;
  /** Miete hardware-amortisation months (null = default). */
  amortMonths?: number | null;
  /** Offer-level Laufzeit override (null = tier-derived). */
  laufzeitMonths?: number | null;
  /** Miete Kaution override (null = scaled default). */
  kaution?: number | null;
  rabattActive: boolean;
  skontoActive: boolean;
  takeBack: { name?: string; value?: number } | null;
  posLeasing: LeasingConditions | null;
  /** Switched-off financing variants (null = all offered). */
  financingOptions?: FinancingOptions | null;
  finanzOpen: boolean;
  mandatsRef: string;
  serviceStartDate: string | null;
  copierOffer: unknown;
  offerType: string;
  lieferung?: string;
  zahlungsziel?: string;
}

/** Wartung rows for the PDF. Only the counted member of an option group
 *  contributes its yearly Wartung, matching computeTotals. */
export function buildWartungItems(entries: [string, Cart[string]][], catalog: Catalog) {
  const counted = countedIds(Object.fromEntries(entries));
  return entries
    .filter(([id]) => (catalog[id]?.servicePercent ?? 0) > 0 && counted.has(id))
    .map(([id, c]) => {
      const item = catalog[id]!;
      const fullQty = c.qty || 0;
      const discQty = c.discountQty || 0;
      const unit = yearlyServicePerUnit(item);
      return {
        id,
        qty: fullQty,
        discountQty: discQty,
        code: item.code || '',
        name: item.name,
        servicePercent: item.servicePercent,
        wartungUnit: unit,
        wartungLine: unit * (fullQty + discQty),
      };
    });
}

export function buildOfferPdfProps(s: OfferPdfState) {
  const entries = orderedCartEntries(s.cart, s.cartOrder).filter(([id]) => s.catalog[id]) as [string, Cart[string]][];
  const { monthlyItems, onceItems } = buildLineItems(entries, s.catalog);
  return {
    customer: s.customer,
    creator: s.creator,
    monthlyItems,
    onceItems,
    wartungItems: buildWartungItems(entries, s.catalog),
    autoTerms: computeAutoTerms(s.cart, { offerType: s.offerType, lieferung: s.lieferung, zahlungsziel: s.zahlungsziel }),
    totals: s.totals,
    notes: s.notes,
    raten: s.raten,
    amortMonths: s.amortMonths ?? null,
    laufzeitMonths: s.laufzeitMonths ?? null,
    kaution: s.kaution ?? null,
    rabattActive: s.rabattActive,
    skontoActive: s.skontoActive,
    takeBack: s.takeBack,
    posLeasing: s.posLeasing,
    financingOptions: s.financingOptions ?? null,
    showFinancing: s.finanzOpen,
    mandatsRef: s.mandatsRef,
    serviceStartDate: s.serviceStartDate,
    copierOffer: s.copierOffer,
    isRental: s.offerType === 'rental',
    offerType: s.offerType,
  };
}
