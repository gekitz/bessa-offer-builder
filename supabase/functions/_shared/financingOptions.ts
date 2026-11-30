// Which financing variants an offer offers the customer — shared by the
// builder, the PDF, the accept page and stripe-create-checkout (so a variant
// the rep switched off can't be bought by calling the function directly).
//
// Stored on offer_data.financingOptions as the variants that are switched
// OFF ({ miete: false }); absent/true = offered. Legacy offers have no field
// → everything offered, exactly as before. Keep this file dependency-free:
// Deno resolves it by relative path (see planPricing.ts).

export type FinancingVariant = 'ratenzahlung' | 'miete' | 'leasing';

export const FINANCING_VARIANTS: readonly FinancingVariant[] = ['ratenzahlung', 'miete', 'leasing'];

export type FinancingOptions = Partial<Record<FinancingVariant, boolean>>;

/** Fully resolved on/off map (missing = on). */
export function enabledFinancing(opts: FinancingOptions | null | undefined): Record<FinancingVariant, boolean> {
  return {
    ratenzahlung: opts?.ratenzahlung !== false,
    miete: opts?.miete !== false,
    leasing: opts?.leasing !== false,
  };
}

/** Is this accept-page plan allowed for the offer? 'standard' always is. */
export function isPlanOffered(plan: string, opts: FinancingOptions | null | undefined): boolean {
  if (plan === 'standard') return true;
  if (plan === 'ratenzahlung' || plan === 'miete') return enabledFinancing(opts)[plan];
  return false;
}

/** Persisted form: only the switched-off variants, or null when all are on. */
export function compactFinancingOptions(opts: FinancingOptions | null | undefined): FinancingOptions | null {
  const on = enabledFinancing(opts);
  const out: FinancingOptions = {};
  for (const v of FINANCING_VARIANTS) if (!on[v]) out[v] = false;
  return Object.keys(out).length > 0 ? out : null;
}
