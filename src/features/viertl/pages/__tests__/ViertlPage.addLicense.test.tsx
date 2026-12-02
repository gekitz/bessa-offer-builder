import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { ViertlLicense } from '../../types';

// Bestehender ETRON-Eintrag mit Kd. 272765 → Duplikat-Warnung.
const LICENSE: ViertlLicense = {
  id: 'lic-1',
  mesonicKdnr: '272765',
  name: 'Gasthaus Alpenblick',
  vendor: 'etron',
  deviceModel: null,
  source: 'viertl_excel',
  contact: 'Maria Huber',
  street: 'Dorfstraße 5',
  plz: '5020',
  ort: 'Salzburg',
  email: 'office@alpenblick.at',
  emailCheckedAt: '2026-09-01T00:00:00Z',
  gastrotouchVersion: '3.2',
  lastUpdate: '2026-08-01',
  hardwareModel: null,
  hardwareNeeded: false,
  wartung: 'sww',
  status: 'new',
  customerStatus: 'active',
  closedReason: null,
  closedAt: null,
  notes: null,
  linkedOfferId: null,
  linkedTicketId: null,
  updatedById: null,
  updatedByName: null,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};


vi.mock('../../api/viertlApi', () => ({
  listLicenses: vi.fn(() => Promise.resolve([LICENSE])),
  listEvents: vi.fn(() => Promise.resolve([])),
  createLicense: vi.fn(),
  updateLicense: vi.fn(),
  addNote: vi.fn(),
  linkOffer: vi.fn(),
  unlinkOffer: vi.fn(),
  linkTicket: vi.fn(),
  unlinkTicket: vi.fn(),
  notifyViertlClosure: vi.fn(),
  recordMesonicLookup: vi.fn(),
}));

// Mesonic-Suche ersetzt: ein Knopf liefert den Picker-Payload.
vi.mock('../../../../components/CustomerPicker', () => ({
  default: ({ onSelect }: { onSelect: (c: unknown) => void }) => (
    <div>
      <button onClick={() => onSelect({
        company: 'Gasthof Post', name: 'Hr. Maier', email: 'post@x.at',
        street: 'Weg 1', zip: '9020', city: 'Klagenfurt', mesonicId: '271234',
      })}>pick-post</button>
      <button onClick={() => onSelect({ company: 'Alpenblick 2', mesonicId: '272765' })}>pick-dup</button>
    </div>
  ),
}));

vi.mock('../../lib/mesonicContact', () => ({ fetchMesonicContact: vi.fn() }));
vi.mock('../../lib/offerLink', () => ({
  getOfferSummary: vi.fn(() => Promise.resolve(null)),
  offerImpliesStatus: vi.fn(() => null),
  suggestOffersForLicense: vi.fn(() => Promise.resolve([])),
}));
vi.mock('../../lib/ticketLink', () => ({ getTicketSummary: vi.fn(() => Promise.resolve(null)) }));
vi.mock('../../components/BelegePanel', () => ({ default: () => null }));
vi.mock('../../../../lib/auth', () => ({
  useAuth: () => ({ profile: { id: 'u1', display_name: 'Tester' }, isAdmin: false }),
}));

import ViertlPage from '../ViertlPage';
import { createLicense } from '../../api/viertlApi';

beforeEach(() => { vi.mocked(createLicense).mockReset(); });

async function openAdd() {
  const user = userEvent.setup();
  render(<ViertlPage />);
  await screen.findByText('Gasthaus Alpenblick');
  await user.click(screen.getByRole('button', { name: /Kunde hinzufügen/ }));
  return user;
}

describe('ViertlPage — Kunde hinzufügen', () => {
  it('Mesonic-Kunde wählen → Liste wählen → anlegen; Detail öffnet sich', async () => {
    vi.mocked(createLicense).mockImplementation(async (input) => ({
      ...LICENSE, id: 'new-1', mesonicKdnr: input.mesonicKdnr, name: input.name, vendor: input.vendor,
      hardwareNeeded: input.hardwareNeeded, source: 'manual',
    }));
    const user = await openAdd();
    await user.click(screen.getByText('pick-post'));

    const dialog = screen.getByRole('dialog', { name: 'Kunde hinzufügen' });
    expect(within(dialog).getByText('Gasthof Post')).toBeTruthy();
    expect(within(dialog).getByText(/Weg 1, 9020 Klagenfurt/)).toBeTruthy();

    // Default-Liste Gastrotouch → auf Sharp wechseln: HW-Default springt mit.
    await user.click(within(dialog).getByRole('button', { name: 'Hersteller' }));
    await user.click(screen.getByRole('option', { name: 'Sharp' }));
    expect((within(dialog).getByRole('checkbox') as HTMLInputElement).checked).toBe(true);

    await user.click(within(dialog).getByRole('button', { name: /Zur Sharp-Liste hinzufügen/ }));

    expect(createLicense).toHaveBeenCalledWith(
      expect.objectContaining({
        mesonicKdnr: '271234', name: 'Gasthof Post', vendor: 'sharp', hardwareNeeded: true,
        contact: 'Hr. Maier', street: 'Weg 1', plz: '9020', ort: 'Klagenfurt', email: 'post@x.at',
      }),
      { id: 'u1', name: 'Tester' },
    );
    expect(screen.queryByRole('dialog', { name: 'Kunde hinzufügen' })).toBeNull();
    // Neue Zeile ist in der Tabelle (Name erscheint auch im Detail-Panel).
    expect((await screen.findAllByText('Gasthof Post')).length).toBeGreaterThan(0);
  });

  it('warnt, wenn die Kd.Nr. in derselben Liste schon existiert', async () => {
    const user = await openAdd();
    await user.click(screen.getByText('pick-dup'));
    const dialog = screen.getByRole('dialog', { name: 'Kunde hinzufügen' });
    // Default Gastrotouch: nur Hinweis „Auch in: ETRON"
    expect(within(dialog).getByText(/Auch in: ETRON/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Hersteller' }));
    await user.click(screen.getByRole('option', { name: 'ETRON' }));
    expect(within(dialog).getByText(/in der ETRON-Liste bereits 1× vorhanden/)).toBeTruthy();
  });

  it('zeigt Fehler beim Anlegen und lässt den Dialog offen', async () => {
    vi.mocked(createLicense).mockRejectedValue(new Error('Netzwerkfehler'));
    const user = await openAdd();
    await user.click(screen.getByText('pick-post'));
    const dialog = screen.getByRole('dialog', { name: 'Kunde hinzufügen' });
    await user.click(within(dialog).getByRole('button', { name: /Liste hinzufügen/ }));
    expect(await within(dialog).findByText('Netzwerkfehler')).toBeTruthy();
  });
});
