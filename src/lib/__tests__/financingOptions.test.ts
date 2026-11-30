import { describe, it, expect } from 'vitest';
import { enabledFinancing, isPlanOffered, compactFinancingOptions } from '../financingOptions';

describe('financing variant selection', () => {
  it('legacy offers (no field) offer everything', () => {
    expect(enabledFinancing(undefined)).toEqual({ ratenzahlung: true, miete: true, leasing: true });
    expect(enabledFinancing(null)).toEqual({ ratenzahlung: true, miete: true, leasing: true });
  });

  it('only an explicit false switches a variant off', () => {
    expect(enabledFinancing({ miete: false })).toEqual({ ratenzahlung: true, miete: false, leasing: true });
  });

  it('isPlanOffered: standard always, switched-off plans and unknown plans never', () => {
    expect(isPlanOffered('standard', { ratenzahlung: false, miete: false })).toBe(true);
    expect(isPlanOffered('ratenzahlung', undefined)).toBe(true);
    expect(isPlanOffered('ratenzahlung', { ratenzahlung: false })).toBe(false);
    expect(isPlanOffered('miete', { miete: false })).toBe(false);
    expect(isPlanOffered('leasing', undefined)).toBe(false); // never self-service
    expect(isPlanOffered('bogus', undefined)).toBe(false);
  });

  it('compactFinancingOptions persists only the switched-off variants', () => {
    expect(compactFinancingOptions({ ratenzahlung: true, miete: true, leasing: true })).toBeNull();
    expect(compactFinancingOptions(null)).toBeNull();
    expect(compactFinancingOptions({ ratenzahlung: true, miete: false, leasing: false })).toEqual({ miete: false, leasing: false });
  });
});
