// Grenke leasing as a financing option on ordinary (PoS) offers — the third
// option in "Finanzierungsoptionen" next to Ratenzahlung and Miete.
//
// Uses the exact Grenke computation the Sharp copier offers use
// (computeGrenkeLeasing in copierOffer.ts). Only the base differs: a PoS
// offer mixes one-time hardware/services with monthly software, so Grenke
// finances ALL one-time costs + the monthly costs × the lease term (36 months
// → monthly × 36) + the yearly Wartung for the lease's years (× term / 12).
//
// Like the Ratenzahlung/Miete base, the 2% Rabatt reduces the leased amount
// and a Hardware-Rücknahme is credited after it; the Mietsonderzahlung (down
// payment) comes off last.
//
// Leasing is informational only (builder + PDF): it needs a Grenke
// Bonitätsprüfung, so it's never offered on the self-service accept page or
// charged through Stripe. Not offered on rental (Leihstellung) offers.

import { RABATT_PCT } from './planPricing';
import { computeGrenkeLeasing, leasingTermOf, type LeasingConditions, type LeasingTerms } from './copierOffer';

export interface PosLeasingBasis {
  monthlyNet: number;
  onceNet: number;
  /** Yearly Wartung (service) net — financed pro rata over the term. */
  yearlyNet?: number;
  rabattActive?: boolean;
  /** Hardware-Rücknahme net credit. */
  takeBack?: number;
}

export interface PosLeasing {
  /** once + monthly × term + yearly × term/12, before Rabatt / take-back / Mietsonderzahlung. */
  assetBase: number;
  /** The net amount Grenke finances (the rate is computed from this). */
  financedBase: number;
  leasing: LeasingTerms;
}

const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100;
const pos = (n: number | undefined | null): number => (n != null && Number.isFinite(n) && n > 0 ? n : 0);

export function computePosLeasing(basis: PosLeasingBasis, conditions?: LeasingConditions | null): PosLeasing {
  const term = leasingTermOf(conditions);
  const assetBase = round2(pos(basis.onceNet) + pos(basis.monthlyNet) * term + (pos(basis.yearlyNet) * term) / 12);
  const afterRabatt = basis.rabattActive ? assetBase * (1 - RABATT_PCT) : assetBase;
  const financedBase = round2(Math.max(0, afterRabatt - pos(basis.takeBack) - pos(conditions?.mietsonderzahlung)));
  return { assetBase, financedBase, leasing: computeGrenkeLeasing(financedBase, conditions) };
}

/** Strip undefined/blank fields so only real deviations get persisted. Returns
 *  null when nothing deviates from the GRENKE defaults. */
export function compactLeasingConditions(c: LeasingConditions | null | undefined): LeasingConditions | null {
  if (!c) return null;
  const out: LeasingConditions = {};
  for (const [k, v] of Object.entries(c)) {
    if (typeof v === 'number' && Number.isFinite(v)) (out as Record<string, number>)[k] = v;
  }
  return Object.keys(out).length > 0 ? out : null;
}
