import { supabase } from './supabase';
import { compactFinancingOptions } from './financingOptions';

// Save or update an offer
export async function saveOffer({ id, customer, creator, creatorName, creatorEmail, cart, globalTier, notes, raten, amortMonths = null, laufzeitMonths = null, kaution = null, finanzOpen, rabattActive = false, skontoActive = false, takeBack = null, posLeasing = null, financingOptions = null, totalMonthly, totalOnce, totalPeriod, mandatsRef, customItems, cartOrder, serviceStartDate, briefing, offerType = 'pos', lieferung = undefined, zahlungsziel = undefined, rental = null, paymentEnabled = false, acceptSnapshot = undefined, lineSnapshot = undefined }) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  // offer_type lives in a top-level column (source of truth for the
  // list filter) but is also mirrored into offer_data so the share /
  // URL load path — which only reads offer_data — restores it too.
  const offerData = { cart, globalTier, notes, raten, finanzOpen, rabattActive: !!rabattActive, skontoActive: !!skontoActive, address: customer.address || '', mandatsRef: mandatsRef || '', offerType };
  // Internal Miete amortisation lever — only persisted when a value is set, so
  // untouched offers never carry it and price exactly as before.
  if (Number(amortMonths) > 0) offerData.amortMonths = Number(amortMonths);
  // Contract-term override (Laufzeit in months) — same "only when set" rule, so
  // offers using the tier default never carry it.
  if (Number(laufzeitMonths) > 0) offerData.laufzeitMonths = Number(laufzeitMonths);
  // Manual Miete Kaution override — only persisted when set, so offers using the
  // scaled default never carry it. 0 is a valid override (no deposit).
  if (kaution != null && Number.isFinite(Number(kaution)) && Number(kaution) >= 0) offerData.kaution = Number(kaution);
  // Hardware take-back (Hardware-Rücknahme) — a net credit for used hardware
  // handed back. Persisted only when set so untouched offers stay unchanged.
  if (takeBack && Number(takeBack.value) > 0) offerData.takeBack = { name: takeBack.name || '', value: Number(takeBack.value) };
  // PoS Grenke leasing conditions — only deviations from the GRENKE defaults.
  if (posLeasing && Object.keys(posLeasing).length > 0) offerData.posLeasing = posLeasing;
  // Financing variants the rep switched off (null = all offered). Read by the
  // PDF, the accept page and stripe-create-checkout.
  const financing = compactFinancingOptions(financingOptions);
  if (financing) offerData.financingOptions = financing;
  // Brother-only delivery/payment picks — persisted so the auto-terms restore
  // on reload. Omitted for other offer types (they use the fixed defaults).
  if (lieferung) offerData.lieferung = lieferung;
  if (zahlungsziel) offerData.zahlungsziel = zahlungsziel;
  // Leihstellung input state — persisted so the calculator can be re-edited on
  // reload (the priced line itself rides along as a custom item).
  if (rental) offerData.rental = rental;
  if (customItems && Object.keys(customItems).length > 0) offerData.customItems = customItems;
  if (cartOrder && cartOrder.length > 0) offerData.cartOrder = cartOrder;
  // Frozen accept-page totals, snapshotted at send so the customer's page
  // shows the quoted numbers even if catalog prices later change.
  if (acceptSnapshot) offerData.acceptSnapshot = acceptSnapshot;
  // Frozen priced line items for the Mesonic-Angebot export (Belegart 17) —
  // read server-side on acceptance where the product catalog is out of reach.
  if (lineSnapshot && lineSnapshot.length > 0) offerData.lineSnapshot = lineSnapshot;
  const row = {
    offer_type: offerType,
    customer_name: customer.name || null,
    customer_company: customer.company || null,
    customer_email: customer.email || null,
    customer_phone: customer.phone || null,
    customer_address: customer.address || null,
    customer_uid: customer.uid || null,
    mesonic_customer_id: customer.mesonicId || null,
    creator_id: creator,
    creator_name: creatorName,
    creator_email: creatorEmail || null,
    briefing: briefing && briefing.trim() ? briefing.trim() : null,
    offer_data: offerData,
    total_monthly: totalMonthly,
    total_once: totalOnce,
    total_period: totalPeriod,
    service_start_date: serviceStartDate || null,
    payment_enabled: !!paymentEnabled,
    updated_at: new Date().toISOString(),
  };

  if (id) {
    // Update existing
    const { data, error } = await supabase
      .from('offers')
      .update(row)
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  } else {
    // Insert new
    const { data, error } = await supabase
      .from('offers')
      .insert(row)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
}

// Patch the Mesonic linkage columns on an offer. Used by the CRM-note
// flow to persist the resolved WinLine Kd.-Nr. (mesonic_customer_id) and
// the created CRM Aktion key (mesonic_crm_key). Only the provided columns
// are written, so it never clobbers the other one on a partial update.
export async function updateOfferMesonic(id, { mesonicCustomerId, mesonicCrmKey } = {}) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const patch = {};
  if (mesonicCustomerId !== undefined) patch.mesonic_customer_id = mesonicCustomerId;
  if (mesonicCrmKey !== undefined) patch.mesonic_crm_key = mesonicCrmKey;
  if (Object.keys(patch).length === 0) return null;

  const { data, error } = await supabase
    .from('offers')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Persist the Mesonic-Angebot (Belegart 17) export result on an offer.
// Written by the client-side retry runner (runOfferAngebotExport) — the
// automatic acceptance path writes the same columns server-side in the
// export-offer-angebot edge function. Only the provided fields are patched.
// status: 'exported' | 'skipped_no_customer' | 'failed'
export async function updateOfferBeleg(id, { laufnummer, key, number, status, error } = {}) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const patch = {};
  if (laufnummer !== undefined) patch.mesonic_beleg_laufnummer = laufnummer;
  if (key !== undefined) patch.mesonic_beleg_key = key;
  if (number !== undefined) patch.mesonic_beleg_number = number;
  if (status !== undefined) patch.mesonic_beleg_status = status;
  if (error !== undefined) patch.mesonic_beleg_error = error;
  if (status === 'exported') patch.mesonic_beleg_created_at = new Date().toISOString();
  if (Object.keys(patch).length === 0) return null;

  const { data, error: dbErr } = await supabase
    .from('offers')
    .update(patch)
    .eq('id', id)
    .select()
    .single();
  if (dbErr) throw dbErr;
  return data;
}

// Merge a partial patch into an offer's offer_data JSONB (read-modify-write).
// Used by runOfferAngebotExport to persist a rebuilt lineSnapshot back onto an
// old accepted offer that never had one — Postgres can't shallow-merge JSONB
// without an RPC, so we fetch the current offer_data and write the merge.
export async function updateOfferData(id, patch) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');
  if (!patch || Object.keys(patch).length === 0) return null;

  const { data: cur, error: getErr } = await supabase
    .from('offers')
    .select('offer_data')
    .eq('id', id)
    .single();
  if (getErr) throw getErr;

  const merged = { ...(cur?.offer_data ?? {}), ...patch };
  const { data, error: dbErr } = await supabase
    .from('offers')
    .update({ offer_data: merged, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select()
    .single();
  if (dbErr) throw dbErr;
  return data;
}

// Look up an offer creator's Mesonic mapping (standort + Vertreternummer) by
// employee code (offers.creator_id → employees.code). Mirrors the server-side
// resolveCreatorMesonic in the export-offer-angebot edge function so the manual
// retry picks the same KL/WO pseudo-article. Non-fatal: returns null on error.
export async function getCreatorMesonic(creatorId) {
  if (!supabase || !creatorId) return null;
  const { data, error } = await supabase
    .from('employees')
    .select('standort_id, mesonic_rep_id')
    .eq('code', creatorId)
    .maybeSingle();
  if (error) return null;
  return data;
}

// List offer creators from the employees table — the single source of
// truth for rep name/email/phone/role. Every active employee is eligible
// to create (and therefore be filtered for) an offer.
//
// The id is the employee's team_slug when set, else their unique `code`.
// This keeps the 10 curated reps on their legacy TEAM slug (what existing
// offers.creator_id already stores, so old offers still resolve) while
// giving everyone else a stable id. Returns the same shape the old TEAM
// catalog exposed so the offer builder + PDF need no changes:
//   { id, name, role, phone, email, location }
export async function listOfferCreators() {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('employees')
    .select('team_slug, code, name, email, phone, job_title, standorte(name)')
    .eq('active', true)
    .order('name');
  if (error) throw error;

  return (data ?? []).map((row) => ({
    id: row.team_slug || row.code,
    name: row.name,
    role: row.job_title || '',
    phone: row.phone || '',
    email: row.email || '',
    location: row.standorte?.name || '',
  }));
}

// List all offers, newest first
export async function listOffers() {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offers')
    .select('id, status, stage, offer_type, customer_name, customer_company, customer_email, mesonic_customer_id, creator_id, creator_name, briefing, lost_reason, lost_reason_note, lost_at, total_monthly, total_once, total_period, created_at, updated_at, sent_at, opened_at, last_activity_at, next_followup_at')
    .order('updated_at', { ascending: false });

  if (error) throw error;
  return data;
}

// Get a single offer with full data
export async function getOffer(id) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offers')
    .select('*')
    .eq('id', id)
    .single();

  if (error) throw error;
  return data;
}

// Delete an offer
export async function deleteOffer(id) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { error } = await supabase
    .from('offers')
    .delete()
    .eq('id', id);

  if (error) throw error;
}

// Update CRM pipeline stage
export async function updateOfferStage(id, stage) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offers')
    .update({ stage })
    .eq('id', id)
    .select('id, stage')
    .single();

  if (error) throw error;
  return data;
}

// Mark an offer as lost together with a categorical reason and an
// optional free-text note. Atomic single-update so the offer never
// sits in a half-state ("stage=lost but no reason") that would
// poison the analytics. lost_at is set server-side via NOW() so it
// reflects the actual close moment, not the client clock.
export async function markOfferLost(id, { reason, note }) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const trimmedNote = note && note.trim() ? note.trim() : null;

  const { data, error } = await supabase
    .from('offers')
    .update({
      stage: 'lost',
      lost_reason: reason,
      lost_reason_note: trimmedNote,
      lost_at: new Date().toISOString(),
    })
    .eq('id', id)
    .select('id, stage, lost_reason, lost_reason_note, lost_at')
    .single();

  if (error) throw error;
  return data;
}

// Send offer via edge function
export async function sendOffer(offerId, pdfBase64, pdfFilename, emailText, opts = {}) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const body = { offerId, pdfBase64, pdfFilename };
  if (emailText) {
    body.emailSubject = emailText.subject;
    body.emailGreeting = emailText.greeting;
    body.emailBody = emailText.body;
    body.emailClosing = emailText.closing;
  }
  if (opts.includeAcceptLink) body.includeAcceptLink = true;

  const { data, error } = await supabase.functions.invoke('send-offer', {
    body,
    headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
  });

  if (error) throw error;
  return data;
}

// Set share code on an offer
export async function setShareCode(offerId, code) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offers')
    .update({ share_code: code })
    .eq('id', offerId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Get offer by share code
export async function getOfferByShareCode(code) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offers')
    .select('*')
    .eq('share_code', code)
    .single();

  if (error) throw error;
  return data;
}

// Sign offer: upload signed PDF to storage, update offer with signature data
export async function signOffer(offerId, signatureData, signedPdfBlob, pdfFilename) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  // Upload signed PDF to storage
  const storagePath = `offers/${offerId}/${pdfFilename}`;
  const { error: uploadError } = await supabase.storage
    .from('offer-pdfs')
    .upload(storagePath, signedPdfBlob, {
      contentType: 'application/pdf',
      upsert: true,
    });
  if (uploadError) throw uploadError;

  // Update offer row
  const { data, error } = await supabase
    .from('offers')
    .update({
      signature_data: signatureData,
      signed_at: new Date().toISOString(),
      signed_pdf_path: storagePath,
      stage: 'closed',
    })
    .eq('id', offerId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Customer accepts an offer by signature (no payment) from the public
// accept page. Records the signature + name and marks the offer accepted,
// which fires the DB trigger that creates the fulfillment ticket.
export async function acceptOfferWithSignature(shareCode, signatureData, signedByName) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');
  const now = new Date().toISOString();
  const { data, error } = await supabase
    .from('offers')
    .update({
      signature_data: signatureData,
      signed_by_name: signedByName || null,
      signed_at: now,
      accepted_at: now,
      status: 'accepted',
      updated_at: now,
    })
    .eq('share_code', shareCode)
    .select()
    .single();
  if (error) throw error;
  return data;
}

// Get public URL for a signed PDF from storage
export function getSignedPdfUrl(path) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');
  const { data } = supabase.storage.from('offer-pdfs').getPublicUrl(path);
  return data?.publicUrl || null;
}

// List activities (call/email/meeting/note log) for an offer, newest first
export async function listActivities(offerId) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('offer_activities')
    .select('*')
    .eq('offer_id', offerId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data;
}

// Log a new activity (call, email, meeting, note) on an offer.
// nextFollowupAt is an ISO timestamp string or null. The DB trigger
// mirrors the latest activity's next_followup_at onto the offer row.
export async function logActivity(offerId, { kind, outcome, note, nextFollowupAt, createdById, createdByName }) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const row = {
    offer_id: offerId,
    kind,
    outcome: outcome || null,
    note: note || null,
    next_followup_at: nextFollowupAt || null,
    created_by_id: createdById || null,
    created_by_name: createdByName || null,
  };

  const { data, error } = await supabase
    .from('offer_activities')
    .insert(row)
    .select()
    .single();

  if (error) throw error;
  return data;
}

// Delete an activity (e.g. logged by mistake). Trigger refreshes the
// offer's denormalized fields automatically.
export async function deleteActivity(activityId) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { error } = await supabase
    .from('offer_activities')
    .delete()
    .eq('id', activityId);

  if (error) throw error;
}

// Send a follow-up email via the send-followup edge function. The
// function logs an offer_activities row (kind=email) and an
// email_events row, threads the email into the original offer
// conversation, and optionally re-attaches the offer PDF.
export async function sendFollowup(offerId, payload) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase.functions.invoke('send-followup', {
    body: { offerId, ...payload },
    headers: { Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}` },
  });

  if (error) throw error;
  return data;
}

// Count recent 'opened' events per offer over the last `sinceDays`.
// Used to surface the "Heiße Spur" bucket — offers the customer has
// opened > 2 times in the last 7 days. Returns a Map<offerId, count>.
export async function getRecentOpenCounts(sinceDays = 7) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const since = new Date(Date.now() - sinceDays * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await supabase
    .from('email_events')
    .select('offer_id')
    .eq('event_type', 'opened')
    .gte('occurred_at', since);

  if (error) throw error;

  const counts = new Map();
  for (const row of data || []) {
    counts.set(row.offer_id, (counts.get(row.offer_id) || 0) + 1);
  }
  return counts;
}

// Get email events for an offer
export async function getEmailEvents(offerId) {
  if (!supabase) throw new Error('Supabase nicht konfiguriert');

  const { data, error } = await supabase
    .from('email_events')
    .select('*')
    .eq('offer_id', offerId)
    .order('occurred_at', { ascending: true });

  if (error) throw error;
  return data;
}
