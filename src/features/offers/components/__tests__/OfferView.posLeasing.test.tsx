import { describe, it, expect } from 'vitest';
import { useState } from 'react';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import OfferView from '../OfferView';
import { computePosLeasing } from '../../../../lib/posLeasing';

// PoS offer: €2.000 one-time + €49/month. The Grenke lease (Option 3 in
// Finanzierungsoptionen) finances one-time + monthly × lease term.
const totals = { monthly: 49, once: 2000, yearly: 0, periodMonthly: 49 * 12, periodTotal: 49 * 12 + 2000, maxMonths: 12 };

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

function Harness(props: Record<string, unknown>) {
  const [posLeasing, setPosLeasing] = useState<Record<string, number> | null>(null);
  return <OfferView {...(baseProps as any)} {...props} posLeasing={posLeasing} setPosLeasing={setPosLeasing} />;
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

  it('switching to 36 months via Konditionen re-bases on monthly × 36', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Konditionen' }));
    await user.click(screen.getByLabelText('Laufzeit'));
    await user.click(screen.getByRole('option', { name: '36 Monate' }));
    await user.click(screen.getByRole('button', { name: /Übernehmen/ }));

    const expected = computePosLeasing({ onceNet: 2000, monthlyNet: 49 }, { leasingTermMonths: 36 });
    expect(expected.financedBase).toBe(3764);
    const opt = screen.getByTestId('pos-leasing-option');
    expect(within(opt).getByText('Leasing – GRENKE (36 Monate)')).toBeInTheDocument();
    expect(within(opt).getByText(/3.764,00/)).toBeInTheDocument();
    expect(within(opt).getByText(/118,57/)).toBeInTheDocument();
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
