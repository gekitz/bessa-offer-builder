import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import OfferView from '../OfferView';
import { computePosLeasing } from '../../../../lib/posLeasing';

// PoS offer: €2.000 one-time + €49/month. The Grenke lease (Option 3 in
// Finanzierungsoptionen) finances one-time + monthly × lease term, where the
// lease term is the offer Laufzeit (totals.maxMonths) — only 36 or 60.
const totals = { monthly: 49, once: 2000, yearly: 0, periodMonthly: 49 * 60, periodTotal: 49 * 60 + 2000, maxMonths: 60 };

const baseProps = {
  cart: {},
  copierOffer: { isCopierOffer: false },
  customer: { name: '', company: '', email: '', phone: '', address: '' },
  setCustomer: () => {},
  creator: 'gkitz',
  setCreator: () => {},
  notes: '',
  setNotes: () => {},
  briefing: '',
  setBriefing: () => {},
  totals,
  onPrint: () => {},
  onCopy: () => {},
  copied: false,
  onCopyLink: () => {},
  linkCopied: false,
  raten: 12,
  setRaten: () => {},
  pdfLoading: false,
  finanzOpen: true,
  setFinanzOpen: () => {},
  globalTier: '12mo',
  rabattActive: false,
  setRabattActive: () => {},
  skontoActive: false,
  setSkontoActive: () => {},
  serviceStartDate: '',
  setServiceStartDate: () => {},
  onSave: () => {},
  onSend: () => {},
  saving: false,
  sending: false,
  saveSuccess: false,
  currentOfferId: null,
  onSign: () => {},
  onAddCustom: () => {},
  cartOrder: [],
  onReorder: () => {},
  onRemoveItem: () => {},
  onEditItem: () => {},
};

let lastFinancingOptions: unknown = 'unset';
function Harness(props: Record<string, unknown>) {
  const [posLeasing, setPosLeasing] = useState<Record<string, number> | null>(null);
  const [financingOptions, setFinancingOptions] = useState<Record<string, boolean> | null>(
    (props.initialFinancing as Record<string, boolean>) ?? null,
  );
  lastFinancingOptions = financingOptions;
  return (
    <OfferView
      {...(baseProps as any)}
      {...props}
      posLeasing={posLeasing}
      setPosLeasing={setPosLeasing}
      financingOptions={financingOptions}
      setFinancingOptions={setFinancingOptions}
    />
  );
}

describe('OfferView — Grenke leasing on PoS offers', () => {
  it('shows Option 3 Leasing with the 60-month default (one-time + monthly × 60)', () => {
    render(<Harness />);
    const opt = screen.getByTestId('pos-leasing-option');
    expect(within(opt).getByText('Leasing – GRENKE (60 Monate)')).toBeInTheDocument();
    // 2000 + 49×60 = 4.940,00 → × 1,98% = 97,81
    expect(within(opt).getByText(/4.940,00/)).toBeInTheDocument();
    expect(within(opt).getByText(/97,81/)).toBeInTheDocument();
    expect(within(opt).getByText(/monatlich × 60/)).toBeInTheDocument();
  });

  it('follows a Laufzeit of 36 months (monthly × 36, 36-month factor)', () => {
    render(<Harness totals={{ ...totals, maxMonths: 36 }} />);
    const expected = computePosLeasing({ termMonths: 36, onceNet: 2000, monthlyNet: 49 });
    expect(expected.financedBase).toBe(3764);
    const opt = screen.getByTestId('pos-leasing-option');
    expect(within(opt).getByText('Leasing – GRENKE (36 Monate)')).toBeInTheDocument();
    expect(within(opt).getByText(/3.764,00/)).toBeInTheDocument();
    expect(within(opt).getByText(/118,57/)).toBeInTheDocument();
  });

  it.each([12, 24, 48])('Laufzeit %i: shows the 36/60 hint instead of a calculation', (months) => {
    render(<Harness totals={{ ...totals, maxMonths: months }} />);
    const opt = screen.getByTestId('pos-leasing-option');
    expect(within(opt).getByText('Laufzeit muss entweder 36 oder 60 Monate sein.')).toBeInTheDocument();
    expect(within(opt).queryByText('Monatliche Leasingrate')).not.toBeInTheDocument();
    expect(within(opt).queryByRole('button', { name: 'Konditionen' })).not.toBeInTheDocument();
  });

  it('Konditionen shows the term read-only (from the Laufzeit) and keeps other overrides', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Konditionen' }));
    expect(screen.queryByLabelText('Laufzeit')).not.toBeInTheDocument();
    expect(screen.getByTitle('Aus der Laufzeit des Angebots')).toHaveTextContent('60 Monate');
    const ms = screen.getByLabelText('Mietsonderzahlung');
    await user.type(ms, '940');
    await user.click(screen.getByRole('button', { name: /Übernehmen/ }));
    // 4940 − 940 = 4.000,00 → × 1,98% = 79,20
    const opt = screen.getByTestId('pos-leasing-option');
    expect(within(opt).getByText(/4.000,00/)).toBeInTheDocument();
    expect(within(opt).getByText(/79,20/)).toBeInTheDocument();
  });

  it('the 2% Rabatt reduces the leased amount', () => {
    render(<Harness rabattActive />);
    const opt = screen.getByTestId('pos-leasing-option');
    // 4940 × 0,98 = 4.841,20
    expect(within(opt).getByText(/4.841,20/)).toBeInTheDocument();
  });

  it('includes yearly Wartung for the lease years', () => {
    render(<Harness totals={{ ...totals, yearly: 120, periodTotal: totals.periodTotal + 120 }} />);
    const opt = screen.getByTestId('pos-leasing-option');
    // 2000 + 49×60 + 120×5 = 5.540,00
    expect(within(opt).getByText(/5.540,00/)).toBeInTheDocument();
    expect(within(opt).getByText(/Wartung 5 Jahre/)).toBeInTheDocument();
  });

  it('is not offered on rental (Leihstellung) offers', () => {
    render(<Harness isRental offerType="rental" />);
    expect(screen.queryByTestId('pos-leasing-option')).not.toBeInTheDocument();
  });

  it('cannot be edited on a locked (signed/accepted) offer', () => {
    render(<Harness locked />);
    expect(screen.getByTestId('pos-leasing-option')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Konditionen' })).not.toBeInTheDocument();
  });
});

describe('OfferView — "Im Angebot" switches per financing variant', () => {
  it('all three are on by default', () => {
    render(<Harness />);
    for (const label of ['Ratenzahlung', 'Miete', 'Leasing']) {
      expect(screen.getByRole('switch', { name: `${label} im Angebot` })).toHaveAttribute('aria-checked', 'true');
    }
  });

  it('switching Miete off stores only { miete: false } and switching back clears it', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const miete = screen.getByRole('switch', { name: 'Miete im Angebot' });
    await user.click(miete);
    expect(miete).toHaveAttribute('aria-checked', 'false');
    expect(lastFinancingOptions).toEqual({ miete: false });
    await user.click(miete);
    expect(lastFinancingOptions).toBeNull();
  });

  it('a switched-off Leasing hides its Konditionen button', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('switch', { name: 'Leasing im Angebot' }));
    expect(screen.queryByRole('button', { name: 'Konditionen' })).not.toBeInTheDocument();
  });

  it('locked offers show a static "nicht im Angebot" badge instead of the switch', () => {
    render(<Harness locked initialFinancing={{ ratenzahlung: false }} />);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('financing-ratenzahlung')).getByText('nicht im Angebot')).toBeInTheDocument();
    expect(within(screen.getByTestId('financing-miete')).queryByText('nicht im Angebot')).not.toBeInTheDocument();
  });
});
