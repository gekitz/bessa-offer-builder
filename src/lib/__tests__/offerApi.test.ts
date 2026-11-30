import { describe, it, expect, vi, beforeEach } from 'vitest';

// Builder mock: every chain method returns the same builder, awaiting it
// resolves to the configured response. Mirrors how supabase-js postgrest
// queries behave (the builder is itself a thenable).
function makeChain(response: { data: unknown; error: unknown }) {
  const builder: Record<string, unknown> = {};
  const passthrough = ['select', 'insert', 'update', 'delete', 'eq', 'order', 'gte', 'lte', 'not'];
  for (const m of passthrough) builder[m] = vi.fn(() => builder);
  builder.single = vi.fn(() => Promise.resolve(response));
  builder.then = (resolve: (v: unknown) => void) => Promise.resolve(response).then(resolve);
  return builder as { [key: string]: ReturnType<typeof vi.fn> } & PromiseLike<unknown>;
}

type AnyFn = (...args: unknown[]) => unknown;

const fromMock = vi.fn<AnyFn>();
const invokeMock = vi.fn<AnyFn>();
const uploadMock = vi.fn<AnyFn>();
const getPublicUrlMock = vi.fn<AnyFn>();
const storageFromMock = vi.fn<AnyFn>(() => ({ upload: uploadMock, getPublicUrl: getPublicUrlMock }));

vi.mock('../supabase', () => ({
  supabase: {
    from: (...args: unknown[]) => fromMock(...args),
    functions: { invoke: (...args: unknown[]) => invokeMock(...args) },
    storage: { from: (...args: unknown[]) => storageFromMock(...args) },
  },
}));

// Import AFTER vi.mock so the mock is wired in.
import {
  saveOffer,
  listOffers,
  listOfferCreators,
  getOffer,
  deleteOffer,
  updateOfferStage,
  markOfferLost,
  sendOffer,
  sendFollowup,
  getRecentOpenCounts,
  setShareCode,
  getOfferByShareCode,
  signOffer,
  getSignedPdfUrl,
  getEmailEvents,
  listActivities,
  logActivity,
  deleteActivity,
} from '../offerApi';

beforeEach(() => {
  fromMock.mockReset();
  invokeMock.mockReset();
  uploadMock.mockReset();
  getPublicUrlMock.mockReset();
  storageFromMock.mockClear();
});

const baseOfferArgs = {
  id: undefined as string | undefined,
  customer: { name: 'Max', company: 'ACME', email: 'm@a.at', phone: '+43 1', address: '' },
  creator: 'gk',
  creatorName: 'Georg Kitz',
  creatorEmail: 'g.kitz@kitz.co.at',
  briefing: 'Kunde sucht 3 Kassen für neuen Standort, Eröffnung Juli',
  cart: { kassa: { qty: 1, tier: '12mo' } },
  globalTier: '12mo',
  notes: '',
  raten: false,
  finanzOpen: false,
  totalMonthly: 30,
  totalOnce: 0,
  totalPeriod: 360,
  mandatsRef: '',
  customItems: {},
  cartOrder: [],
  serviceStartDate: null,
};

describe('saveOffer', () => {
  it('inserts a new row when no id is given', async () => {
    const chain = makeChain({ data: { id: 'new-uuid' }, error: null });
    fromMock.mockReturnValue(chain);

    const result = await saveOffer(baseOfferArgs);

    expect(fromMock).toHaveBeenCalledWith('offers');
    expect(chain.insert).toHaveBeenCalledTimes(1);
    expect(chain.update).not.toHaveBeenCalled();
    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.creator_id).toBe('gk');
    expect(inserted.creator_email).toBe('g.kitz@kitz.co.at');
    expect(inserted.briefing).toBe('Kunde sucht 3 Kassen für neuen Standort, Eröffnung Juli');
    expect(inserted.customer_company).toBe('ACME');
    expect(inserted.customer_uid).toBeNull();
    expect(inserted.total_monthly).toBe(30);
    expect(inserted.offer_data.cart).toEqual({ kassa: { qty: 1, tier: '12mo' } });
    expect(result).toEqual({ id: 'new-uuid' });
  });

  it('persists amortMonths into offer_data only when set', async () => {
    // Unset (default) → the key is omitted, so the offer prices exactly as before.
    let chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    await saveOffer(baseOfferArgs);
    expect(chain.insert.mock.calls[0][0].offer_data).not.toHaveProperty('amortMonths');

    // A rep-chosen value is stored as a number.
    chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    // amortMonths' JS default (= null) pins its inferred param type to null, so
    // cast past checkJs — the runtime persistence path is what this asserts.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveOffer({ ...baseOfferArgs, amortMonths: 16 } as any);
    expect(chain.insert.mock.calls[0][0].offer_data.amortMonths).toBe(16);
  });

  it('persists only the switched-off financing variants', async () => {
    let chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    await saveOffer(baseOfferArgs);
    expect(chain.insert.mock.calls[0][0].offer_data).not.toHaveProperty('financingOptions');

    chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveOffer({ ...baseOfferArgs, financingOptions: { ratenzahlung: true, miete: false, leasing: true } } as any);
    expect(chain.insert.mock.calls[0][0].offer_data.financingOptions).toEqual({ miete: false });
  });

  it('persists laufzeitMonths (contract-term override) only when set', async () => {
    let chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    await saveOffer(baseOfferArgs);
    expect(chain.insert.mock.calls[0][0].offer_data).not.toHaveProperty('laufzeitMonths');

    chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveOffer({ ...baseOfferArgs, laufzeitMonths: 36 } as any);
    expect(chain.insert.mock.calls[0][0].offer_data.laufzeitMonths).toBe(36);
  });

  it('persists a manual Kaution only when set (0 is a valid override)', async () => {
    let chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    await saveOffer(baseOfferArgs);
    expect(chain.insert.mock.calls[0][0].offer_data).not.toHaveProperty('kaution');

    chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveOffer({ ...baseOfferArgs, kaution: 3000 } as any);
    expect(chain.insert.mock.calls[0][0].offer_data.kaution).toBe(3000);

    chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await saveOffer({ ...baseOfferArgs, kaution: 0 } as any);
    expect(chain.insert.mock.calls[0][0].offer_data.kaution).toBe(0);
  });

  it('persists the customer UID-Nummer', async () => {
    const chain = makeChain({ data: { id: 'uid-uuid' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer({ ...baseOfferArgs, customer: { ...baseOfferArgs.customer, uid: 'ATU12345678' } });

    expect(chain.insert.mock.calls[0][0].customer_uid).toBe('ATU12345678');
  });

  it('trims whitespace from briefing and writes null when empty', async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);
    await saveOffer({ ...baseOfferArgs, briefing: '   ' });
    expect(chain.insert.mock.calls[0][0].briefing).toBeNull();

    fromMock.mockReturnValue(makeChain({ data: { id: 'x' }, error: null }));
    await saveOffer({ ...baseOfferArgs, briefing: '  hello  ' });
    // The second call uses a different chain instance from the new mock return
    expect(fromMock).toHaveBeenCalledTimes(2);
  });

  it('writes null when creatorEmail is missing (e.g. unknown rep)', async () => {
    const chain = makeChain({ data: { id: 'new-uuid' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer({ ...baseOfferArgs, creatorEmail: undefined });

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.creator_email).toBeNull();
  });

  it('updates an existing row when id is given', async () => {
    const chain = makeChain({ data: { id: 'existing-uuid' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer({ ...baseOfferArgs, id: 'existing-uuid' });

    expect(chain.update).toHaveBeenCalledTimes(1);
    expect(chain.eq).toHaveBeenCalledWith('id', 'existing-uuid');
    expect(chain.insert).not.toHaveBeenCalled();
  });

  it('throws when supabase returns an error', async () => {
    fromMock.mockReturnValue(makeChain({ data: null, error: new Error('rls denied') }));
    await expect(saveOffer(baseOfferArgs)).rejects.toThrow('rls denied');
  });

  it("defaults offer_type to 'pos' when not provided, in column and offer_data", async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer(baseOfferArgs);

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.offer_type).toBe('pos');
    // Mirrored into offer_data so the share/URL load path restores it.
    expect(inserted.offer_data.offerType).toBe('pos');
  });

  it('passes an explicit offerType through to the column and offer_data', async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer({ ...baseOfferArgs, offerType: 'sharp' });

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.offer_type).toBe('sharp');
    expect(inserted.offer_data.offerType).toBe('sharp');
  });

  it('persists Brother lieferung + zahlungsziel into offer_data so they restore on reload', async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer({
      ...baseOfferArgs,
      offerType: 'brother',
      lieferung: 'ruecksprache',
      zahlungsziel: 'wie vereinbart',
    });

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.offer_data.lieferung).toBe('ruecksprache');
    expect(inserted.offer_data.zahlungsziel).toBe('wie vereinbart');
  });

  it('omits lieferung/zahlungsziel from offer_data when not provided', async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);

    await saveOffer(baseOfferArgs);

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.offer_data).not.toHaveProperty('lieferung');
    expect(inserted.offer_data).not.toHaveProperty('zahlungsziel');
  });
});

describe('listOffers', () => {
  it('queries the offers table ordered by updated_at desc', async () => {
    const rows = [{ id: 'a' }, { id: 'b' }];
    const chain = makeChain({ data: rows, error: null });
    fromMock.mockReturnValue(chain);

    const result = await listOffers();

    expect(fromMock).toHaveBeenCalledWith('offers');
    expect(chain.order).toHaveBeenCalledWith('updated_at', { ascending: false });
    expect(result).toEqual(rows);
  });

  it('selects offer_type so the list can filter by product family', async () => {
    const chain = makeChain({ data: [], error: null });
    fromMock.mockReturnValue(chain);

    await listOffers();

    expect(chain.select.mock.calls[0][0]).toContain('offer_type');
  });
});

describe('listOfferCreators', () => {
  it('queries all active employees and maps them to the creator shape', async () => {
    const rows = [
      // Curated rep: id comes from team_slug (matches what old offers store).
      { team_slug: 'gkitz', code: 'gkitz', name: 'Georg Kitz', email: 'g.kitz@kitz.co.at', phone: '+43 1', job_title: 'Geschäftsführung', standorte: { name: 'Klagenfurt' } },
      // Curated rep whose team_slug differs from code — team_slug wins.
      { team_slug: 'thuber', code: 'ahuber', name: 'Anton Huber', email: 'a.huber@kitz.co.at', phone: null, job_title: 'Support', standorte: null },
      // Non-curated employee: no team_slug, so the id falls back to code.
      { team_slug: null, code: 'mgraf', name: 'Mario Graf', email: null, phone: null, job_title: null, standorte: { name: 'Villach' } },
    ];
    const chain = makeChain({ data: rows, error: null });
    fromMock.mockReturnValue(chain);

    const result = await listOfferCreators();

    expect(fromMock).toHaveBeenCalledWith('employees');
    // All active employees now — no team_slug subset filter.
    expect(chain.not).not.toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith('active', true);
    expect(result).toEqual([
      { id: 'gkitz', name: 'Georg Kitz', role: 'Geschäftsführung', phone: '+43 1', email: 'g.kitz@kitz.co.at', location: 'Klagenfurt' },
      { id: 'thuber', name: 'Anton Huber', role: 'Support', phone: '', email: 'a.huber@kitz.co.at', location: '' },
      { id: 'mgraf', name: 'Mario Graf', role: '', phone: '', email: '', location: 'Villach' },
    ]);
  });

  it('throws when supabase returns an error', async () => {
    fromMock.mockReturnValue(makeChain({ data: null, error: new Error('rls denied') }));
    await expect(listOfferCreators()).rejects.toThrow('rls denied');
  });
});

describe('getOffer', () => {
  it('selects the offer by id', async () => {
    const chain = makeChain({ data: { id: 'abc' }, error: null });
    fromMock.mockReturnValue(chain);

    const result = await getOffer('abc');

    expect(chain.eq).toHaveBeenCalledWith('id', 'abc');
    expect(chain.single).toHaveBeenCalled();
    expect(result).toEqual({ id: 'abc' });
  });
});

describe('deleteOffer', () => {
  it('deletes by id', async () => {
    const chain = makeChain({ data: null, error: null });
    fromMock.mockReturnValue(chain);

    await deleteOffer('abc');

    expect(chain.delete).toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith('id', 'abc');
  });
});

describe('updateOfferStage', () => {
  it('updates only the stage column', async () => {
    const chain = makeChain({ data: { id: 'a', stage: 'won' }, error: null });
    fromMock.mockReturnValue(chain);

    const result = await updateOfferStage('a', 'won');

    expect(chain.update).toHaveBeenCalledWith({ stage: 'won' });
    expect(chain.eq).toHaveBeenCalledWith('id', 'a');
    expect(result).toEqual({ id: 'a', stage: 'won' });
  });
});

describe('sendOffer', () => {
  it('invokes the send-offer edge function with the pdf payload', async () => {
    invokeMock.mockResolvedValue({ data: { sent: true }, error: null });

    const result = await sendOffer('off-1', 'BASE64', 'angebot.pdf');

    expect(invokeMock).toHaveBeenCalledTimes(1);
    const [name, opts] = invokeMock.mock.calls[0] as [string, { body: unknown; headers: { Authorization: string } }];
    expect(name).toBe('send-offer');
    expect(opts.body).toEqual({
      offerId: 'off-1',
      pdfBase64: 'BASE64',
      pdfFilename: 'angebot.pdf',
    });
    expect(opts.headers.Authorization).toMatch(/^Bearer /);
    expect(result).toEqual({ sent: true });
  });

  it('passes through emailText fields and includeAcceptLink option', async () => {
    invokeMock.mockResolvedValue({ data: {}, error: null });
    const emailText = { subject: 'Hi', greeting: 'Sehr', body: 'Body', closing: 'LG' };

    await sendOffer('off-1', 'X', 'a.pdf', emailText, { includeAcceptLink: true });

    const opts = invokeMock.mock.calls[0][1] as { body: Record<string, unknown> };
    expect(opts.body.emailSubject).toBe('Hi');
    expect(opts.body.emailGreeting).toBe('Sehr');
    expect(opts.body.emailBody).toBe('Body');
    expect(opts.body.emailClosing).toBe('LG');
    expect(opts.body.includeAcceptLink).toBe(true);
  });
});

describe('markOfferLost', () => {
  it('writes stage=lost together with reason, trimmed note, and lost_at in one update', async () => {
    const chain = makeChain({
      data: { id: 'a', stage: 'lost', lost_reason: 'price', lost_reason_note: 'zu teuer', lost_at: '2026-05-06T10:00:00Z' },
      error: null,
    });
    fromMock.mockReturnValue(chain);

    const result = await markOfferLost('a', { reason: 'price', note: '  zu teuer  ' });

    expect(fromMock).toHaveBeenCalledWith('offers');
    const updateArg = chain.update.mock.calls[0][0];
    expect(updateArg.stage).toBe('lost');
    expect(updateArg.lost_reason).toBe('price');
    expect(updateArg.lost_reason_note).toBe('zu teuer');
    expect(typeof updateArg.lost_at).toBe('string');
    expect(chain.eq).toHaveBeenCalledWith('id', 'a');
    expect(result.lost_reason).toBe('price');
  });

  it('writes null when the note is empty or whitespace-only', async () => {
    const chain = makeChain({ data: { id: 'a' }, error: null });
    fromMock.mockReturnValue(chain);

    await markOfferLost('a', { reason: 'other', note: '   ' });
    expect(chain.update.mock.calls[0][0].lost_reason_note).toBeNull();
  });

  it('writes null when the note is undefined', async () => {
    const chain = makeChain({ data: { id: 'a' }, error: null });
    fromMock.mockReturnValue(chain);

    await markOfferLost('a', { reason: 'no_response' });
    expect(chain.update.mock.calls[0][0].lost_reason_note).toBeNull();
    expect(chain.update.mock.calls[0][0].lost_reason).toBe('no_response');
  });

  it('throws when supabase returns an error (no partial state on the offer)', async () => {
    fromMock.mockReturnValue(makeChain({ data: null, error: new Error('check constraint') }));
    await expect(markOfferLost('a', { reason: 'price' })).rejects.toThrow('check constraint');
  });
});

describe('sendFollowup', () => {
  it('invokes send-followup with the merged payload', async () => {
    invokeMock.mockResolvedValue({ data: { success: true, activityId: 'act-99' }, error: null });

    const result = await sendFollowup('off-1', {
      templateId: 'breakup',
      subject: 'Re: Ihr Angebot',
      body: 'Body text',
      attachPdf: true,
      includeAcceptLink: false,
      createdById: 'gk',
      createdByName: 'Georg',
    });

    expect(invokeMock).toHaveBeenCalledTimes(1);
    const [name, opts] = invokeMock.mock.calls[0] as [string, { body: Record<string, unknown> }];
    expect(name).toBe('send-followup');
    expect(opts.body).toEqual({
      offerId: 'off-1',
      templateId: 'breakup',
      subject: 'Re: Ihr Angebot',
      body: 'Body text',
      attachPdf: true,
      includeAcceptLink: false,
      createdById: 'gk',
      createdByName: 'Georg',
    });
    expect(result).toEqual({ success: true, activityId: 'act-99' });
  });

  it('throws when the edge function returns an error', async () => {
    invokeMock.mockResolvedValue({ data: null, error: new Error('email failed') });
    await expect(sendFollowup('off-1', { subject: 's', body: 'b' })).rejects.toThrow('email failed');
  });
});

describe('getRecentOpenCounts', () => {
  it('aggregates open events into a Map<offerId, count>', async () => {
    const rows = [
      { offer_id: 'a' },
      { offer_id: 'a' },
      { offer_id: 'a' },
      { offer_id: 'b' },
    ];
    const chain = makeChain({ data: rows, error: null });
    fromMock.mockReturnValue(chain);

    const counts = await getRecentOpenCounts(7);

    expect(fromMock).toHaveBeenCalledWith('email_events');
    expect(chain.eq).toHaveBeenCalledWith('event_type', 'opened');
    expect(chain.gte).toHaveBeenCalledTimes(1);
    expect(chain.gte.mock.calls[0][0]).toBe('occurred_at');
    expect(counts.get('a')).toBe(3);
    expect(counts.get('b')).toBe(1);
    expect(counts.size).toBe(2);
  });

  it('returns an empty Map when no events match', async () => {
    fromMock.mockReturnValue(makeChain({ data: [], error: null }));
    const counts = await getRecentOpenCounts(7);
    expect(counts.size).toBe(0);
  });

  it('throws when supabase returns an error', async () => {
    fromMock.mockReturnValue(makeChain({ data: null, error: new Error('rls denied') }));
    await expect(getRecentOpenCounts(7)).rejects.toThrow('rls denied');
  });
});

describe('setShareCode / getOfferByShareCode', () => {
  it('updates share_code by id', async () => {
    const chain = makeChain({ data: { id: 'a', share_code: 'XYZ' }, error: null });
    fromMock.mockReturnValue(chain);

    await setShareCode('a', 'XYZ');

    expect(chain.update).toHaveBeenCalledWith({ share_code: 'XYZ' });
    expect(chain.eq).toHaveBeenCalledWith('id', 'a');
  });

  it('looks up an offer by share_code', async () => {
    const chain = makeChain({ data: { id: 'a' }, error: null });
    fromMock.mockReturnValue(chain);

    await getOfferByShareCode('XYZ');

    expect(chain.eq).toHaveBeenCalledWith('share_code', 'XYZ');
    expect(chain.single).toHaveBeenCalled();
  });
});

describe('signOffer', () => {
  it('uploads the signed pdf and updates the offer row', async () => {
    uploadMock.mockResolvedValue({ error: null });
    const chain = makeChain({ data: { id: 'off-1', stage: 'closed' }, error: null });
    fromMock.mockReturnValue(chain);

    const blob = new Blob(['pdf-bytes'], { type: 'application/pdf' });
    const result = await signOffer('off-1', { dataUrl: 'data:image/png;base64,X' }, blob, 'angebot-signed.pdf');

    expect(storageFromMock).toHaveBeenCalledWith('offer-pdfs');
    expect(uploadMock).toHaveBeenCalledTimes(1);
    const [path, file, opts] = uploadMock.mock.calls[0];
    expect(path).toBe('offers/off-1/angebot-signed.pdf');
    expect(file).toBe(blob);
    expect(opts).toEqual({ contentType: 'application/pdf', upsert: true });

    const updateArg = chain.update.mock.calls[0][0];
    expect(updateArg.stage).toBe('closed');
    expect(updateArg.signed_pdf_path).toBe('offers/off-1/angebot-signed.pdf');
    expect(updateArg.signature_data).toEqual({ dataUrl: 'data:image/png;base64,X' });
    expect(typeof updateArg.signed_at).toBe('string');
    expect(result).toEqual({ id: 'off-1', stage: 'closed' });
  });

  it('throws if the upload fails (does not touch the offer row)', async () => {
    uploadMock.mockResolvedValue({ error: new Error('upload denied') });

    await expect(
      signOffer('off-1', {}, new Blob(['x']), 'a.pdf'),
    ).rejects.toThrow('upload denied');
    expect(fromMock).not.toHaveBeenCalled();
  });
});

describe('getSignedPdfUrl', () => {
  it('returns the public URL string', () => {
    getPublicUrlMock.mockReturnValue({ data: { publicUrl: 'https://files.example/x.pdf' } });
    expect(getSignedPdfUrl('offers/x/a.pdf')).toBe('https://files.example/x.pdf');
  });

  it('returns null when supabase yields no url', () => {
    getPublicUrlMock.mockReturnValue({ data: null });
    expect(getSignedPdfUrl('offers/x/a.pdf')).toBeNull();
  });
});

describe('getEmailEvents', () => {
  it('queries email_events for the offer in chronological order', async () => {
    const events = [{ id: 1 }, { id: 2 }];
    const chain = makeChain({ data: events, error: null });
    fromMock.mockReturnValue(chain);

    const result = await getEmailEvents('off-1');

    expect(fromMock).toHaveBeenCalledWith('email_events');
    expect(chain.eq).toHaveBeenCalledWith('offer_id', 'off-1');
    expect(chain.order).toHaveBeenCalledWith('occurred_at', { ascending: true });
    expect(result).toEqual(events);
  });
});

describe('listActivities', () => {
  it('queries offer_activities for the offer, newest first', async () => {
    const acts = [{ id: 'a' }, { id: 'b' }];
    const chain = makeChain({ data: acts, error: null });
    fromMock.mockReturnValue(chain);

    const result = await listActivities('off-1');

    expect(fromMock).toHaveBeenCalledWith('offer_activities');
    expect(chain.eq).toHaveBeenCalledWith('offer_id', 'off-1');
    expect(chain.order).toHaveBeenCalledWith('created_at', { ascending: false });
    expect(result).toEqual(acts);
  });
});

describe('logActivity', () => {
  it('inserts an activity row and returns the created record', async () => {
    const created = { id: 'act-1', offer_id: 'off-1' };
    const chain = makeChain({ data: created, error: null });
    fromMock.mockReturnValue(chain);

    const result = await logActivity('off-1', {
      kind: 'call',
      outcome: 'no_answer',
      note: 'tried mobile',
      nextFollowupAt: '2026-05-08T08:00:00.000Z',
      createdById: 'gk',
      createdByName: 'Georg',
    });

    expect(fromMock).toHaveBeenCalledWith('offer_activities');
    expect(chain.insert).toHaveBeenCalledTimes(1);
    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted).toEqual({
      offer_id: 'off-1',
      kind: 'call',
      outcome: 'no_answer',
      note: 'tried mobile',
      next_followup_at: '2026-05-08T08:00:00.000Z',
      created_by_id: 'gk',
      created_by_name: 'Georg',
    });
    expect(result).toEqual(created);
  });

  it('coerces empty optional fields to null so the DB sees explicit NULLs', async () => {
    const chain = makeChain({ data: { id: 'x' }, error: null });
    fromMock.mockReturnValue(chain);

    await logActivity('off-1', {
      kind: 'note',
      outcome: '',
      note: '',
      nextFollowupAt: '',
      createdById: '',
      createdByName: '',
    });

    const inserted = chain.insert.mock.calls[0][0];
    expect(inserted.outcome).toBeNull();
    expect(inserted.note).toBeNull();
    expect(inserted.next_followup_at).toBeNull();
    expect(inserted.created_by_id).toBeNull();
    expect(inserted.created_by_name).toBeNull();
    expect(inserted.kind).toBe('note');
  });

  it('throws when supabase returns an error', async () => {
    fromMock.mockReturnValue(makeChain({ data: null, error: new Error('rls denied') }));
    await expect(logActivity('off-1', {
      kind: 'call', outcome: undefined, note: undefined,
      nextFollowupAt: undefined, createdById: undefined, createdByName: undefined,
    })).rejects.toThrow('rls denied');
  });
});

describe('deleteActivity', () => {
  it('deletes the activity by id', async () => {
    const chain = makeChain({ data: null, error: null });
    fromMock.mockReturnValue(chain);

    await deleteActivity('act-1');

    expect(fromMock).toHaveBeenCalledWith('offer_activities');
    expect(chain.delete).toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith('id', 'act-1');
  });
});
