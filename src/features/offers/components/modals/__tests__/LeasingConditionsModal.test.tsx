import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import LeasingConditionsModal from '../LeasingConditionsModal';
import { SHARP } from '../../../data/catalogs';
import { buildCopierOffer, type LeasingConditions } from '../../../../../lib/copierOffer';
import { computePosLeasing } from '../../../../../lib/posLeasing';

const device = SHARP.find((d) => d.code === 'BP51C26')!;
const copierPreview = (c: LeasingConditions) =>
  buildCopierOffer({ [device.id]: { qty: 1, saleMode: 'leasing', ...c } }, { [device.id]: device }).leasing;

describe('LeasingConditionsModal', () => {
  it('previews the standard 60-month rate and saves no overrides for defaults', () => {
    const onSave = vi.fn();
    const { container } = render(<LeasingConditionsModal conditions={{}} preview={copierPreview} onSave={onSave} onClose={() => {}} />);
    // Live preview shows the computed €71,18 (base 3.594,73 × 1,98%).
    expect(screen.getByText(/71,18/)).toBeInTheDocument();
    fireEvent.submit(container.querySelector('form')!);
    const patch = onSave.mock.calls[0][0];
    expect(patch.leasingTermMonths).toBe(60);
    // Untouched fields persist as undefined so config defaults still apply.
    expect(patch.leasingFactorOverride).toBeUndefined();
    expect(patch.restwertPercentOverride).toBeUndefined();
    expect(patch.bearbeitungsgebuehrOverride).toBeUndefined();
  });

  it('stores deviations as explicit overrides', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const { container } = render(<LeasingConditionsModal conditions={{}} preview={copierPreview} onSave={onSave} onClose={() => {}} />);
    const restwert = screen.getByLabelText('Restwert');
    await user.clear(restwert);
    await user.type(restwert, '10');
    fireEvent.submit(container.querySelector('form')!);
    expect(onSave.mock.calls[0][0].restwertPercentOverride).toBe(10);
  });

  it('works for PoS offers: previews the rate off the PoS base and saves the term', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn();
    const basis = { onceNet: 1000, monthlyNet: 50 };
    const { container } = render(
      <LeasingConditionsModal conditions={null} preview={(c) => computePosLeasing(basis, c).leasing} onSave={onSave} onClose={() => {}} />,
    );
    // 60 mo default: (1000 + 50×60) × 1,98% = 79,20
    expect(screen.getByText(/79,20/)).toBeInTheDocument();
    // Switch to 36 months → (1000 + 50×36) × 3,15% = 88,20
    await user.click(screen.getByLabelText('Laufzeit'));
    await user.click(screen.getByRole('option', { name: '36 Monate' }));
    expect(screen.getByText(/88,20/)).toBeInTheDocument();
    fireEvent.submit(container.querySelector('form')!);
    expect(onSave.mock.calls[0][0].leasingTermMonths).toBe(36);
    expect(onSave.mock.calls[0][0].leasingFactorOverride).toBeUndefined();
  });
});
