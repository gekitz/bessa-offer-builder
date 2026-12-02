import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowDown, ArrowUp, ArrowUpDown, CheckCircle2, Cpu, Download, ExternalLink, FileText, Loader2, Mail, Phone, Plus, RefreshCw, Search, Send, Wrench, X } from 'lucide-react';
import { useAuth } from '../../../lib/auth';
import Select from '../../../components/Select';
import MultiSelect from '../../../components/MultiSelect';
import { addNote, linkOffer, listEvents, listLicenses, notifyViertlClosure, recordMesonicLookup, unlinkOffer, unlinkTicket, updateLicense } from '../api/viertlApi';
import { fetchMesonicContact } from '../lib/mesonicContact';
import { getOfferSummary, offerImpliesStatus, suggestOffersForLicense, type OfferSummary } from '../lib/offerLink';
import { getTicketSummary, type TicketSummary } from '../lib/ticketLink';
import BelegePanel from '../components/BelegePanel';
import AddLicenseDialog from '../components/AddLicenseDialog';
import type {
  ViertlActor,
  ViertlCustomerStatus,
  ViertlEvent,
  ViertlLicense,
  ViertlStatus,
  ViertlVendor,
  ViertlWartung,
} from '../types';

// ─────────────────────────────────────────────────────────────────────
// Label-/Farb-Metadaten
// ─────────────────────────────────────────────────────────────────────

const STATUS_META: Record<ViertlStatus, { label: string; cls: string }> = {
  new:           { label: 'Neu',            cls: 'bg-slate-100 text-slate-600' },
  waiting:       { label: 'Wartet',         cls: 'bg-amber-100 text-amber-700' },
  offer_created: { label: 'Angebot',        cls: 'bg-indigo-100 text-indigo-700' },
  mailed:        { label: 'Versendet',      cls: 'bg-sky-100 text-sky-700' },
  replied:       { label: 'Retour',         cls: 'bg-violet-100 text-violet-700' },
  done:          { label: 'Neue A-Trust ✓', cls: 'bg-emerald-100 text-emerald-700' },
};

const CUSTOMER_META: Record<ViertlCustomerStatus, { label: string; cls: string }> = {
  active:  { label: 'Aktiv',       cls: 'bg-emerald-50 text-emerald-700' },
  closing: { label: 'Sperrt zu',   cls: 'bg-amber-50 text-amber-700' },
  closed:  { label: 'Geschlossen', cls: 'bg-rose-50 text-rose-700' },
};

const WARTUNG_LABEL: Record<ViertlWartung, string> = {
  none: '—',
  sww: 'SW-Wartung',
  sw_hww: 'SW+HW-Wartung',
  miete: 'Miete',
};

const STATUS_OPTIONS = (['new', 'waiting', 'offer_created', 'mailed', 'replied', 'done'] as ViertlStatus[])
  .map((v) => ({ value: v, label: STATUS_META[v].label }));
const CUSTOMER_OPTIONS = (['active', 'closing', 'closed'] as ViertlCustomerStatus[])
  .map((v) => ({ value: v, label: CUSTOMER_META[v].label }));
const WARTUNG_OPTIONS = (['none', 'sww', 'sw_hww', 'miete'] as ViertlWartung[])
  .map((v) => ({ value: v, label: WARTUNG_LABEL[v] }));

const VENDOR_LABEL: Record<ViertlVendor, string> = {
  gastrotouch: 'Gastrotouch',
  sharp: 'Sharp',
  rch: 'RCH',
  bhs: 'BHS',
  etron: 'ETRON',
};
const VENDOR_OPTIONS = (['gastrotouch', 'sharp', 'rch', 'bhs', 'etron'] as ViertlVendor[])
  .map((v) => ({ value: v, label: VENDOR_LABEL[v] }));

// Angebotsstatus (aus dem offers-System) → Label/Farbe für die Viertl-Ansicht.
function offerBadge(status: string): { label: string; cls: string } {
  switch (status) {
    case 'draft':     return { label: 'Entwurf',    cls: 'bg-slate-100 text-slate-600' };
    case 'sent':      return { label: 'Gesendet',   cls: 'bg-sky-100 text-sky-700' };
    case 'delivered': return { label: 'Zugestellt', cls: 'bg-sky-100 text-sky-700' };
    case 'opened':    return { label: 'Geöffnet',   cls: 'bg-violet-100 text-violet-700' };
    case 'accepted':  return { label: 'Angenommen', cls: 'bg-emerald-100 text-emerald-700' };
    case 'rejected':  return { label: 'Abgelehnt',  cls: 'bg-rose-100 text-rose-700' };
    case 'bounced':   return { label: 'Bounce',     cls: 'bg-rose-100 text-rose-700' };
    default:          return { label: status,       cls: 'bg-slate-100 text-slate-600' };
  }
}

function ticketBadge(status: string): { label: string; cls: string } {
  switch (status) {
    case 'open':        return { label: 'Offen',       cls: 'bg-blue-100 text-blue-700' };
    case 'in_progress': return { label: 'In Arbeit',   cls: 'bg-amber-100 text-amber-700' };
    case 'waiting':     return { label: 'Wartend',     cls: 'bg-slate-100 text-slate-600' };
    case 'review':      return { label: 'In Prüfung',  cls: 'bg-violet-100 text-violet-700' };
    case 'closed':      return { label: 'Geschlossen', cls: 'bg-emerald-100 text-emerald-700' };
    case 'cancelled':   return { label: 'Abgesagt',    cls: 'bg-rose-100 text-rose-700' };
    default:            return { label: status,        cls: 'bg-slate-100 text-slate-600' };
  }
}

// Schonender Mesonic-Backfill. Der Proxy loggt sich pro Isolate neu ein
// und die MDP-WebService-API hat KEINEN Logout (nur ~4–5 min Session-TTL,
// laut docs/Mesonic_API_Abfrage.md). Zu viele Aufrufe in kurzer Zeit
// erschöpfen den WinLine-Session-Pool und sperren ALLE Mesonic-Zugriffe
// (auch das CRM). Daher: drosseln, pro Lauf begrenzen, bei Fehlerserie
// abbrechen statt weiterzuhämmern.
// Nur zur Anzeige im Bestätigungsdialog. Der tatsächliche Versand nutzt
// das Server-Secret VIERTL_NOTIFY_EMAIL (in der Edge-Funktion) — diese
// Konstante muss mit dem Secret übereinstimmen.
const VIERTL_NOTIFY_EMAIL = 'elsaesser@viertl-edv.com';

const BACKFILL_DELAY_MS = 600;    // Pause zwischen zwei Abrufen
const BACKFILL_MAX_PER_RUN = 40;  // max. pro Lauf → einfach mehrfach starten
const BACKFILL_ABORT_AFTER = 5;   // Fehlerserie → Lockout-Schutz
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function eventActionLabel(type: string): string {
  switch (type) {
    case 'offer_attached':  return 'Angebot verknüpft';
    case 'email_sent':      return 'Info-Mail versendet';
    case 'email_opened':    return 'Info-Mail geöffnet';
    case 'viertl_notified': return 'Viertl informiert';
    default:                return type;
  }
}

function fieldLabel(field: string | null): string {
  switch (field) {
    case 'status': return 'Status';
    case 'customer_status': return 'Kundenstatus';
    case 'wartung': return 'Wartung';
    case 'gastrotouch_version': return 'Version';
    case 'hardware_model': return 'Hardware';
    case 'vendor': return 'Hersteller';
    case 'device_model': return 'Gerätemodell';
    case 'hardware_needed': return 'Neue Hardware nötig';
    case 'email': return 'E-Mail';
    case 'closed_reason': return 'Schließungsgrund';
    case 'notes': return 'Notizen';
    default: return field ?? '';
  }
}

function fmtDate(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('de-AT');
}

function fmtDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('de-AT', {
    day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

// ═══════════════════════════════════════════════════════════════════
// Viertl (Gastrotouch) Lizenz-Tracking — ersetzt die Excel-Liste.
// ═══════════════════════════════════════════════════════════════════
export default function ViertlPage({
  onOpenOffer,
  onCreateOffer,
  onCreateTicket,
  onOpenTicket,
}: {
  onOpenOffer?: (offerId: string) => void;
  onCreateOffer?: (license: ViertlLicense) => void;
  onCreateTicket?: (license: ViertlLicense) => void;
  onOpenTicket?: (ticketId: string) => void;
} = {}) {
  const { profile, isAdmin } = useAuth() as {
    profile: { id?: string; display_name?: string } | null;
    isAdmin: boolean;
  };
  const actor: ViertlActor = { id: profile?.id ?? null, name: profile?.display_name ?? null };

  const [licenses, setLicenses] = useState<ViertlLicense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [vendorFilter, setVendorFilter] = useState<ViertlVendor | 'all'>('all');
  // Mehrfachauswahl: leere Liste = keine Einschränkung (alle Status).
  const [statusFilter, setStatusFilter] = useState<ViertlStatus[]>([]);
  const [custFilter, setCustFilter] = useState<ViertlCustomerStatus | 'all'>('all');
  const [hwOnly, setHwOnly] = useState(false);
  const [noEmailOnly, setNoEmailOnly] = useState(false);
  const [sort, setSort] = useState<{ key: 'name' | 'plz'; dir: 'asc' | 'desc' }>({ key: 'name', dir: 'asc' });
  const toggleSort = (key: 'name' | 'plz') =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }));

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setLicenses(await listLicenses());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Laden fehlgeschlagen');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return licenses.filter((l) => {
      if (vendorFilter !== 'all' && l.vendor !== vendorFilter) return false;
      if (statusFilter.length > 0 && !statusFilter.includes(l.status)) return false;
      if (custFilter !== 'all' && l.customerStatus !== custFilter) return false;
      if (hwOnly && !l.hardwareNeeded) return false;
      if (noEmailOnly && l.email) return false;
      if (q) {
        const hay = `${l.name} ${l.contact ?? ''} ${l.ort ?? ''} ${l.mesonicKdnr} ${l.hardwareModel ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [licenses, search, vendorFilter, statusFilter, custFilter, hwOnly, noEmailOnly]);

  const sorted = useMemo(() => {
    const dir = sort.dir === 'asc' ? 1 : -1;
    const byName = (a: ViertlLicense, b: ViertlLicense) => a.name.localeCompare(b.name, 'de');
    const arr = [...filtered];
    arr.sort((a, b) => {
      if (sort.key === 'plz') {
        // Nach PLZ gruppieren (numerisch), innerhalb einer PLZ immer
        // alphabetisch nach Name — auch bei absteigender PLZ-Sortierung.
        const c = (a.plz ?? '').localeCompare(b.plz ?? '', 'de', { numeric: true }) * dir;
        return c !== 0 ? c : byName(a, b);
      }
      return byName(a, b) * dir;
    });
    return arr;
  }, [filtered, sort]);

  const counts = useMemo(() => {
    const by: Record<string, number> = {};
    for (const l of licenses) by[l.status] = (by[l.status] ?? 0) + 1;
    const hw = licenses.filter((l) => l.hardwareNeeded).length;
    const done = by.done ?? 0;
    return { total: licenses.length, done, hw, open: licenses.length - done, byStatus: by };
  }, [licenses]);

  const selected = licenses.find((l) => l.id === selectedId) ?? null;

  // Patch anwenden + lokalen State aktualisieren.
  const applyPatch = useCallback(
    async (id: string, patch: Parameters<typeof updateLicense>[1]) => {
      const updated = await updateLicense(id, patch, actor);
      setLicenses((prev) => prev.map((l) => (l.id === id ? updated : l)));
      return updated;
    },
    [actor],
  );

  // Stammdaten einer einzelnen Installation aus Mesonic ziehen (Kd.Nr →
  // Konto). Derselbe Abruf liefert E-Mail UND Adresse — die Adresse wird nur
  // gefüllt, wo sie noch fehlt (Fill-if-empty), damit die aus dem Viertl-Excel
  // importierten Gastrotouch-Adressen nicht überschrieben werden; die
  // Sharp-/RCH-/BHS-Zeilen kamen ohne Adresse und werden so nachgezogen.
  // Markiert die Zeile immer als geprüft (email_checked_at), damit der
  // Backfill weiterrückt — auch wenn Mesonic nichts kennt.
  const fetchEmail = useCallback(
    async (license: ViertlLicense): Promise<string | null> => {
      const c = await fetchMesonicContact(license.mesonicKdnr);
      const patch = { email: c.email } as Parameters<typeof recordMesonicLookup>[1];
      if (!license.street && c.street) patch.street = c.street;
      if (!license.plz && c.plz) patch.plz = c.plz;
      if (!license.ort && c.ort) patch.ort = c.ort;
      const updated = await recordMesonicLookup(license.id, patch, actor);
      setLicenses((prev) => prev.map((l) => (l.id === license.id ? updated : l)));
      return c.email;
    },
    [actor],
  );

  // Angebot ver-/entknüpfen (spiegelt Sende-/Öffnungsstatus in Viertl).
  const linkOfferToLicense = useCallback(
    async (licenseId: string, offer: OfferSummary) => {
      const updated = await linkOffer(licenseId, offer.id, actor, offerImpliesStatus(offer.status));
      setLicenses((prev) => prev.map((l) => (l.id === licenseId ? updated : l)));
    },
    [actor],
  );
  const unlinkOfferFromLicense = useCallback(
    async (licenseId: string) => {
      const updated = await unlinkOffer(licenseId, actor);
      setLicenses((prev) => prev.map((l) => (l.id === licenseId ? updated : l)));
    },
    [actor],
  );
  const unlinkTicketFromLicense = useCallback(
    async (licenseId: string) => {
      const updated = await unlinkTicket(licenseId, actor);
      setLicenses((prev) => prev.map((l) => (l.id === licenseId ? updated : l)));
    },
    [actor],
  );

  // Bulk-Backfill (Admin): Installationen mit unvollständigen Stammdaten
  // sequenziell aus Mesonic nachladen. Sequenziell + gedrosselt
  // (Session-Pool). „Unvollständig“ = keine E-Mail ODER keine Adresse (Ort) —
  // ein Abruf liefert beides. Ziel sind NUR noch nicht geprüfte Zeilen
  // (email_checked_at IS NULL), so rückt der Backfill weiter statt bei
  // datenlosen Kunden festzuhängen.
  const needsData = useCallback((l: ViertlLicense) => !l.email || !l.ort, []);
  const missingEmail = useMemo(() => licenses.filter((l) => !l.email), [licenses]);
  const missingAddress = useMemo(() => licenses.filter((l) => !l.ort), [licenses]);
  const missingData = useMemo(() => licenses.filter(needsData), [licenses, needsData]);
  const uncheckedMissing = useMemo(
    () => licenses.filter((l) => needsData(l) && !l.emailCheckedAt),
    [licenses, needsData],
  );
  const [backfill, setBackfill] = useState<{ running: boolean; done: number; total: number; found: number; stopped?: string } | null>(null);
  const abortRef = useRef(false);

  // recheckAll=true prüft auch schon geprüfte E-Mail-lose Zeilen erneut
  // (z. B. nachdem in Mesonic E-Mails nachgepflegt wurden).
  const runBackfill = useCallback(async (recheckAll = false) => {
    const pool = licenses.filter((l) => needsData(l) && (recheckAll || !l.emailCheckedAt));
    // Pro Lauf begrenzen, damit ein einzelner Klick den Session-Pool nicht
    // überlasten kann — bei Bedarf einfach erneut starten.
    const targets = pool.slice(0, BACKFILL_MAX_PER_RUN);
    abortRef.current = false;
    setBackfill({ running: true, done: 0, total: targets.length, found: 0 });
    let found = 0;
    let consecutiveFails = 0;
    let stopped: string | undefined;
    for (let i = 0; i < targets.length; i++) {
      if (abortRef.current) { stopped = 'Abgebrochen.'; break; }
      try {
        const email = await fetchEmail(targets[i]);
        if (email) found++;
        consecutiveFails = 0;
      } catch {
        consecutiveFails++;
        if (consecutiveFails >= BACKFILL_ABORT_AFTER) {
          stopped = `Nach ${BACKFILL_ABORT_AFTER} Fehlern in Folge gestoppt — Mesonic antwortet nicht. Bitte ein paar Minuten warten und erneut starten.`;
          setBackfill({ running: true, done: i + 1, total: targets.length, found });
          break;
        }
      }
      setBackfill({ running: true, done: i + 1, total: targets.length, found });
      // Drosselung: Aufrufe entzerren, damit der Proxy die warme Session
      // wiederverwendet statt einen Login-Sturm auszulösen.
      if (i < targets.length - 1 && !abortRef.current) await sleep(BACKFILL_DELAY_MS);
    }
    setBackfill((b) => (b ? { ...b, running: false, stopped } : b));
  }, [licenses, fetchEmail, needsData]);

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-slate-200">
        <div>
          <h1 className="text-lg font-semibold text-slate-800">Signaturtausch</h1>
          <p className="text-xs text-slate-500">
            {counts.total} Installationen · {counts.open} offen · {counts.done} erledigt · {counts.hw} × neue HW nötig · {missingEmail.length} ohne E-Mail · {missingAddress.length} ohne Adresse{uncheckedMissing.length > 0 ? ` (${uncheckedMissing.length} noch nicht geprüft)` : ''}
          </p>
          {backfill && !backfill.running && backfill.stopped && (
            <p className="text-xs text-amber-600 mt-0.5">{backfill.stopped}</p>
          )}
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && (
            backfill?.running ? (
              <button
                onClick={() => { abortRef.current = true; }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-amber-200 bg-amber-50 text-amber-700"
              >
                <Loader2 className="w-4 h-4 animate-spin" />
                {backfill.done}/{backfill.total} · {backfill.found} gefunden — Stopp
              </button>
            ) : uncheckedMissing.length > 0 ? (
              <button
                onClick={() => void runBackfill()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                title={`Stammdaten (E-Mail + Adresse) aus Mesonic nachladen (Kd.Nr → Konto). Gedrosselt, max. ${BACKFILL_MAX_PER_RUN} pro Lauf, um Mesonic nicht zu überlasten — bei Bedarf mehrfach starten. Prüft nur noch nicht geprüfte Zeilen.`}
              >
                <Download className="w-4 h-4" /> Stammdaten laden ({Math.min(uncheckedMissing.length, BACKFILL_MAX_PER_RUN)} von {uncheckedMissing.length})
              </button>
            ) : missingData.length > 0 ? (
              <button
                onClick={() => void runBackfill(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50"
                title="Alle unvollständigen Kunden wurden bereits geprüft (Mesonic kennt keine E-Mail/Adresse). Erneut prüfen — z. B. nachdem in Mesonic nachgepflegt wurde."
              >
                <RefreshCw className="w-4 h-4" /> {missingData.length} unvollständig erneut prüfen
              </button>
            ) : null
          )}
          <button
            onClick={() => void load()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw className="w-4 h-4" /> Aktualisieren
          </button>
          <button
            onClick={() => setShowAdd(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
          >
            <Plus className="w-4 h-4" /> Kunde hinzufügen
          </button>
        </div>
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-center gap-2 px-4 py-2.5 border-b border-slate-100 bg-slate-50/50">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Name, Ort, Kd.Nr., Hardware …"
            className="w-full pl-8 pr-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <Select
          value={vendorFilter}
          onChange={(v) => setVendorFilter(v as ViertlVendor | 'all')}
          options={[{ value: 'all', label: 'Alle Hersteller' }, ...VENDOR_OPTIONS]}
          className="inline-block min-w-[150px]"
          ariaLabel="Hersteller filtern"
        />
        <MultiSelect
          values={statusFilter}
          onChange={(v) => setStatusFilter(v as ViertlStatus[])}
          options={STATUS_OPTIONS.map((o) => ({
            ...o,
            hint: String(counts.byStatus[o.value] ?? 0),
          }))}
          placeholder="Alle Status"
          summaryNoun="Status"
          className="inline-block min-w-[150px]"
          ariaLabel="Status filtern"
        />
        <Select
          value={custFilter}
          onChange={(v) => setCustFilter(v as ViertlCustomerStatus | 'all')}
          options={[{ value: 'all', label: 'Alle Kunden' }, ...CUSTOMER_OPTIONS]}
          className="inline-block min-w-[150px]"
          ariaLabel="Kundenstatus filtern"
        />
        <button
          onClick={() => setHwOnly((v) => !v)}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border ${
            hwOnly ? 'bg-rose-50 border-rose-200 text-rose-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Cpu className="w-4 h-4" /> Neue HW nötig
        </button>
        <button
          onClick={() => setNoEmailOnly((v) => !v)}
          title="Nur Kunden ohne hinterlegte E-Mail — die anzurufen sind"
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg border ${
            noEmailOnly ? 'bg-amber-50 border-amber-200 text-amber-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          <Phone className="w-4 h-4" /> Ohne E-Mail
        </button>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-auto">
        {loading ? (
          <div className="flex items-center justify-center h-40 text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin" />
          </div>
        ) : error ? (
          <div className="flex items-center gap-2 m-4 p-3 rounded-lg bg-rose-50 text-rose-700 text-sm">
            <AlertCircle className="w-4 h-4" /> {error}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-sm text-slate-400 py-12">Keine Einträge</div>
        ) : (
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-white border-b border-slate-200 text-xs text-slate-500">
              <tr>
                <SortHead label="Kunde" className="text-left px-4 py-2" active={sort.key === 'name'} dir={sort.dir} onClick={() => toggleSort('name')} />
                <SortHead label="Ort" className="text-left px-3 py-2" active={sort.key === 'plz'} dir={sort.dir} onClick={() => toggleSort('plz')} />
                <th className="text-left font-medium px-3 py-2">Version</th>
                <th className="text-left font-medium px-3 py-2">Letztes Update</th>
                <th className="text-left font-medium px-3 py-2">Hardware</th>
                <th className="text-left font-medium px-3 py-2">Status</th>
                <th className="text-left font-medium px-3 py-2">Zuletzt bearbeitet</th>
                <th className="text-center font-medium px-3 py-2">E-Mail</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((l) => (
                <tr
                  key={l.id}
                  onClick={() => setSelectedId(l.id)}
                  className="border-b border-slate-50 hover:bg-indigo-50/40 cursor-pointer"
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-800">{l.name}</span>
                      {l.vendor !== 'gastrotouch' && (
                        <span className="inline-block px-1.5 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600">
                          {VENDOR_LABEL[l.vendor]}
                        </span>
                      )}
                      {l.customerStatus !== 'active' && (
                        <span className={`inline-block px-1.5 py-0.5 rounded-full text-[11px] font-medium ${CUSTOMER_META[l.customerStatus].cls}`}>
                          {CUSTOMER_META[l.customerStatus].label}
                        </span>
                      )}
                      {l.linkedTicketId && (
                        <span className="inline-flex items-center text-indigo-500" title="Verknüpftes Ticket">
                          <Wrench className="w-3.5 h-3.5" />
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400">
                      {l.contact ? `${l.contact} · ` : ''}Kd. {l.mesonicKdnr || '—'}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-slate-600">{l.plz} {l.ort}</td>
                  <td className="px-3 py-2 text-slate-600">{l.gastrotouchVersion ?? '—'}</td>
                  <td className="px-3 py-2 text-slate-600">{fmtDate(l.lastUpdate)}</td>
                  <td className="px-3 py-2">
                    {l.hardwareNeeded && (
                      <span className="inline-flex items-center gap-1 text-xs text-rose-600" title="Neue Hardware nötig">
                        <Cpu className="w-3.5 h-3.5" />
                      </span>
                    )}
                    <span className="text-slate-500 text-xs">{[l.deviceModel, l.hardwareModel].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="px-3 py-2">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_META[l.status].cls}`}>
                      {STATUS_META[l.status].label}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {l.updatedByName ? (
                      <div className="leading-tight">
                        <div className="text-slate-700">{l.updatedByName}</div>
                        <div className="text-xs text-slate-400">{fmtDateTime(l.updatedAt)}</div>
                      </div>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-center">
                    {l.email ? (
                      <span className="inline-flex items-center justify-center text-emerald-600" title={l.email}>
                        <Mail className="w-4 h-4" />
                      </span>
                    ) : (
                      <span
                        className="inline-flex items-center justify-center text-amber-500"
                        title={l.emailCheckedAt ? 'In Mesonic keine E-Mail hinterlegt – anrufen' : 'Noch nicht aus Mesonic geprüft'}
                      >
                        <Phone className="w-4 h-4" />
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <AddLicenseDialog
          licenses={licenses}
          actor={actor}
          initialVendor={vendorFilter !== 'all' ? vendorFilter : 'gastrotouch'}
          vendorOptions={VENDOR_OPTIONS}
          vendorLabel={VENDOR_LABEL}
          onCreated={(created) => {
            setLicenses((prev) => [...prev, created]);
            setShowAdd(false);
            setSelectedId(created.id);
          }}
          onClose={() => setShowAdd(false)}
        />
      )}

      {selected && (
        <LicenseDetail
          license={selected}
          actor={actor}
          onClose={() => setSelectedId(null)}
          onPatch={applyPatch}
          onFetchEmail={fetchEmail}
          onLinkOffer={linkOfferToLicense}
          onUnlinkOffer={unlinkOfferFromLicense}
          onUnlinkTicket={unlinkTicketFromLicense}
          onOpenOffer={onOpenOffer}
          onCreateOffer={onCreateOffer}
          onCreateTicket={onCreateTicket}
          onOpenTicket={onOpenTicket}
        />
      )}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════════════
// Detail-Panel: Felder editieren + Historie
// ═══════════════════════════════════════════════════════════════════
function LicenseDetail({
  license,
  actor,
  onClose,
  onPatch,
  onFetchEmail,
  onLinkOffer,
  onUnlinkOffer,
  onUnlinkTicket,
  onOpenOffer,
  onCreateOffer,
  onCreateTicket,
  onOpenTicket,
}: {
  license: ViertlLicense;
  actor: ViertlActor;
  onClose: () => void;
  onPatch: (id: string, patch: Parameters<typeof updateLicense>[1]) => Promise<ViertlLicense>;
  onFetchEmail: (license: ViertlLicense) => Promise<string | null>;
  onLinkOffer: (licenseId: string, offer: OfferSummary) => Promise<void>;
  onUnlinkOffer: (licenseId: string) => Promise<void>;
  onUnlinkTicket: (licenseId: string) => Promise<void>;
  onOpenOffer?: (offerId: string) => void;
  onCreateOffer?: (license: ViertlLicense) => void;
  onCreateTicket?: (license: ViertlLicense) => void;
  onOpenTicket?: (ticketId: string) => void;
}) {
  const [events, setEvents] = useState<ViertlEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [noteDraft, setNoteDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [fetchingEmail, setFetchingEmail] = useState(false);
  const [emailMsg, setEmailMsg] = useState<string | null>(null);
  const [linkedOffer, setLinkedOffer] = useState<OfferSummary | null>(null);
  const [suggestions, setSuggestions] = useState<OfferSummary[] | null>(null);
  const [linkedTicket, setLinkedTicket] = useState<TicketSummary | null>(null);
  const [notifyOpen, setNotifyOpen] = useState(false);
  const [notifyReason, setNotifyReason] = useState('');
  const [notifyBusy, setNotifyBusy] = useState(false);
  const [notifyResult, setNotifyResult] = useState<string | null>(null);
  const [notifyError, setNotifyError] = useState<string | null>(null);

  const reloadEvents = useCallback(async () => {
    setLoadingEvents(true);
    try {
      setEvents(await listEvents(license.id));
    } finally {
      setLoadingEvents(false);
    }
  }, [license.id]);

  useEffect(() => { void reloadEvents(); }, [reloadEvents]);

  // Verknüpftes Angebot laden (Sende-/Öffnungsstatus live aus offers).
  useEffect(() => {
    let cancelled = false;
    if (!license.linkedOfferId) { setLinkedOffer(null); return; }
    void getOfferSummary(license.linkedOfferId).then((o) => { if (!cancelled) setLinkedOffer(o); });
    return () => { cancelled = true; };
  }, [license.linkedOfferId]);

  // Verknüpftes Ticket laden (Status live aus tickets).
  useEffect(() => {
    let cancelled = false;
    if (!license.linkedTicketId) { setLinkedTicket(null); return; }
    void getTicketSummary(license.linkedTicketId).then((t) => { if (!cancelled) setLinkedTicket(t); });
    return () => { cancelled = true; };
  }, [license.linkedTicketId]);

  const patch = async (p: Parameters<typeof updateLicense>[1]) => {
    setBusy(true);
    try {
      await onPatch(license.id, p);
      await reloadEvents();
    } finally {
      setBusy(false);
    }
  };

  const saveNote = async () => {
    const msg = noteDraft.trim();
    if (!msg) return;
    setBusy(true);
    try {
      await addNote(license.id, msg, actor);
      setNoteDraft('');
      await reloadEvents();
    } finally {
      setBusy(false);
    }
  };

  const fetchEmail = async () => {
    setFetchingEmail(true);
    setEmailMsg(null);
    try {
      const email = await onFetchEmail(license);
      setEmailMsg(email ? null : 'Keine E-Mail in Mesonic hinterlegt');
      await reloadEvents();
    } catch (e) {
      setEmailMsg(e instanceof Error ? e.message : 'Mesonic-Abruf fehlgeschlagen');
    } finally {
      setFetchingEmail(false);
    }
  };

  const loadSuggestions = async () => {
    setSuggestions([]);
    setSuggestions(await suggestOffersForLicense(license));
  };
  const doLink = async (offer: OfferSummary) => {
    setBusy(true);
    try {
      await onLinkOffer(license.id, offer);
      setLinkedOffer(offer);
      setSuggestions(null);
      await reloadEvents();
    } finally {
      setBusy(false);
    }
  };
  const doUnlink = async () => {
    setBusy(true);
    try {
      await onUnlinkOffer(license.id);
      setLinkedOffer(null);
      await reloadEvents();
    } finally {
      setBusy(false);
    }
  };
  const doUnlinkTicket = async () => {
    setBusy(true);
    try {
      await onUnlinkTicket(license.id);
      setLinkedTicket(null);
      await reloadEvents();
    } finally {
      setBusy(false);
    }
  };

  // Viertl-Benachrichtigung (manuell bestätigt).
  const alreadyNotified = events.find((e) => e.type === 'viertl_notified') ?? null;
  const openNotify = () => {
    setNotifyReason(license.closedReason || license.notes || '');
    setNotifyResult(null);
    setNotifyError(null);
    setNotifyOpen(true);
  };
  const changeCustomerStatus = async (v: ViertlCustomerStatus) => {
    await patch({ customerStatus: v });
    if (v === 'closed') openNotify();       // Schließung erfasst → Viertl-Info anbieten
  };
  const sendNotify = async () => {
    setNotifyBusy(true);
    setNotifyError(null);
    try {
      const reason = notifyReason.trim();
      if (reason && reason !== (license.closedReason || '')) {
        await onPatch(license.id, { closedReason: reason });
      }
      const { to } = await notifyViertlClosure(license.id, reason);
      setNotifyResult(to);
      await reloadEvents();
    } catch (e) {
      setNotifyError(e instanceof Error ? e.message : 'Versand fehlgeschlagen');
    } finally {
      setNotifyBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/20" onClick={onClose}>
      <div
        className="w-full max-w-md h-full bg-white shadow-xl overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-start justify-between gap-2 px-4 pb-3 border-b border-slate-200 sticky top-0 bg-white z-10"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.75rem)' }}
        >
          <div className="min-w-0">
            <h2 className="font-semibold text-slate-800 truncate">{license.name}</h2>
            <p className="text-xs text-slate-400">
              {license.contact ? `${license.contact} · ` : ''}Kd. {license.mesonicKdnr || '—'}
            </p>
            <p className="text-xs text-slate-400">
              {[license.street, `${license.plz ?? ''} ${license.ort ?? ''}`.trim()].filter(Boolean).join(', ')}
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Schließen"
            className="shrink-0 -mr-1 p-2 rounded-lg text-slate-500 hover:text-slate-700 hover:bg-slate-100"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          <Field label="Kd.Nr. (Mesonic)">
            <BlurInput value={license.mesonicKdnr} disabled={busy} onCommit={(v) => void patch({ mesonicKdnr: v })} />
          </Field>
          <Field label="Hersteller">
            <Select value={license.vendor} onChange={(v) => void patch({ vendor: v as ViertlVendor })} options={VENDOR_OPTIONS} disabled={busy} />
          </Field>
          <Field label="Gerätemodell">
            <BlurInput value={license.deviceModel ?? ''} disabled={busy} onCommit={(v) => void patch({ deviceModel: v || null })} />
          </Field>
          <Field label="Status">
            <Select value={license.status} onChange={(v) => void patch({ status: v as ViertlStatus })} options={STATUS_OPTIONS} disabled={busy} />
          </Field>
          <Field label="Kundenstatus">
            <Select value={license.customerStatus} onChange={(v) => void changeCustomerStatus(v as ViertlCustomerStatus)} options={CUSTOMER_OPTIONS} disabled={busy} />
          </Field>

          {/* Schließungsmeldung geht an Viertl — nur für Gastrotouch-Installationen relevant. */}
          {license.vendor === 'gastrotouch' && (license.customerStatus === 'closing' || license.customerStatus === 'closed') && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              {alreadyNotified ? (
                <div className="flex items-center gap-1.5 text-xs text-emerald-700">
                  <CheckCircle2 className="w-4 h-4" />
                  Viertl informiert{alreadyNotified.actorName ? ` · ${alreadyNotified.actorName}` : ''} · {new Date(alreadyNotified.createdAt).toLocaleDateString('de-AT')}
                  <button onClick={openNotify} className="ml-auto text-slate-500 underline">Erneut</button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-amber-800">Viertl über die Schließung informieren?</span>
                  <button onClick={openNotify} className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-amber-600 text-white hover:bg-amber-700">
                    <Send className="w-3.5 h-3.5" /> Viertl informieren
                  </button>
                </div>
              )}
            </div>
          )}
          {license.vendor === 'gastrotouch' && (
            <Field label="Wartung">
              <Select value={license.wartung} onChange={(v) => void patch({ wartung: v as ViertlWartung })} options={WARTUNG_OPTIONS} disabled={busy} />
            </Field>
          )}

          <div className="flex items-center justify-between">
            <span className="text-sm text-slate-600">Neue Hardware nötig</span>
            <button
              onClick={() => void patch({ hardwareNeeded: !license.hardwareNeeded })}
              disabled={busy}
              className={`px-3 py-1 rounded-full text-xs font-medium ${
                license.hardwareNeeded ? 'bg-rose-100 text-rose-700' : 'bg-slate-100 text-slate-500'
              }`}
            >
              {license.hardwareNeeded ? 'Ja' : 'Nein'}
            </button>
          </div>

          <Field label="Hardware-Modell">
            <BlurInput value={license.hardwareModel ?? ''} disabled={busy} onCommit={(v) => void patch({ hardwareModel: v || null })} />
          </Field>
          {license.vendor === 'gastrotouch' && (
            <Field label="Version">
              <BlurInput value={license.gastrotouchVersion ?? ''} disabled={busy} onCommit={(v) => void patch({ gastrotouchVersion: v || null })} />
            </Field>
          )}
          <Field label="E-Mail">
            <div className="flex gap-2">
              <div className="flex-1">
                <BlurInput value={license.email ?? ''} disabled={busy} placeholder="—" onCommit={(v) => void patch({ email: v || null })} />
              </div>
              <button
                onClick={() => void fetchEmail()}
                disabled={busy || fetchingEmail}
                title="E-Mail + Adresse aus Mesonic laden (Kd.Nr → Konto)"
                className="shrink-0 inline-flex items-center gap-1 px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
              >
                {fetchingEmail ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                <span className="text-xs">Mesonic</span>
              </button>
            </div>
            {emailMsg && <span className="block mt-1 text-xs text-amber-600">{emailMsg}</span>}
          </Field>
          <Field label="Notizen">
            <BlurInput value={license.notes ?? ''} disabled={busy} multiline onCommit={(v) => void patch({ notes: v || null })} />
          </Field>

          {/* Angebot: ATrust-/Hardware-Kosten. Erstellt/versendet wird im
              normalen Angebots-Builder (getrackt); hier nur Verknüpfung +
              Status. */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Angebot</span>
              {license.hardwareNeeded && (
                <span className="inline-flex items-center gap-1 text-xs text-rose-600"><Cpu className="w-3.5 h-3.5" /> neue HW</span>
              )}
            </div>

            {license.linkedOfferId && linkedOffer ? (
              <div className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-center justify-between">
                  <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${offerBadge(linkedOffer.status).cls}`}>
                    {offerBadge(linkedOffer.status).label}
                  </span>
                  <span className="text-xs text-slate-500">
                    {linkedOffer.totalOnce ? `€ ${linkedOffer.totalOnce.toLocaleString('de-AT', { minimumFractionDigits: 2 })}` : ''}
                  </span>
                </div>
                <div className="mt-1 text-xs text-slate-400">
                  {linkedOffer.sentAt ? `Gesendet ${new Date(linkedOffer.sentAt).toLocaleDateString('de-AT')}` : 'Noch nicht gesendet'}
                  {linkedOffer.openedAt ? ` · Geöffnet ${new Date(linkedOffer.openedAt).toLocaleDateString('de-AT')}` : ''}
                </div>
                <div className="mt-2 flex gap-2">
                  {onOpenOffer && (
                    <button onClick={() => onOpenOffer(linkedOffer.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">
                      <ExternalLink className="w-3.5 h-3.5" /> Öffnen
                    </button>
                  )}
                  <button onClick={() => void doUnlink()} disabled={busy} className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                    Entfernen
                  </button>
                </div>
              </div>
            ) : license.linkedOfferId ? (
              <p className="text-xs text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin inline" /> Angebot lädt …</p>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  {onCreateOffer && (
                    <button onClick={() => onCreateOffer(license)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
                      <Plus className="w-3.5 h-3.5" /> Neues Angebot
                    </button>
                  )}
                  <button onClick={() => void loadSuggestions()} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">
                    <FileText className="w-3.5 h-3.5" /> Bestehendes verknüpfen
                  </button>
                </div>
                {suggestions && (
                  suggestions.length === 0 ? (
                    <p className="text-xs text-slate-400">Keine passenden Angebote (nach Kd.Nr. / E-Mail)</p>
                  ) : (
                    <ul className="space-y-1">
                      {suggestions.map((o) => (
                        <li key={o.id}>
                          <button onClick={() => void doLink(o)} disabled={busy} className="w-full text-left px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 hover:bg-indigo-50/40 disabled:opacity-40">
                            <span className={`inline-block px-1.5 py-0.5 rounded-full mr-1.5 ${offerBadge(o.status).cls}`}>{offerBadge(o.status).label}</span>
                            {o.customerCompany ?? o.customerEmail ?? o.id.slice(0, 8)}
                            <span className="text-slate-400"> · {new Date(o.createdAt).toLocaleDateString('de-AT')}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )
                )}
              </div>
            )}
          </div>

          {/* Ticket: Support-/Reparaturauftrag zu diesem Kunden. Wird im
              normalen Ticket-Builder erstellt (mit vorbefülltem Kunden) und
              danach automatisch hier verknüpft. */}
          {(onCreateTicket || license.linkedTicketId) && (
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-slate-500 uppercase tracking-wide">Ticket</span>
              </div>

              {license.linkedTicketId && linkedTicket ? (
                <div className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium ${ticketBadge(linkedTicket.status).cls}`}>
                      {ticketBadge(linkedTicket.status).label}
                    </span>
                    <span className="text-xs text-slate-500">#{linkedTicket.ticketNumber}</span>
                  </div>
                  <div className="mt-1 text-xs text-slate-600">{linkedTicket.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Angelegt {new Date(linkedTicket.createdAt).toLocaleDateString('de-AT')}
                    {linkedTicket.closedAt ? ` · Geschlossen ${new Date(linkedTicket.closedAt).toLocaleDateString('de-AT')}` : ''}
                  </div>
                  <div className="mt-2 flex gap-2">
                    {onOpenTicket && (
                      <button onClick={() => onOpenTicket(linkedTicket.id)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50">
                        <ExternalLink className="w-3.5 h-3.5" /> Öffnen
                      </button>
                    )}
                    <button onClick={() => void doUnlinkTicket()} disabled={busy} className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 disabled:opacity-40">
                      Entfernen
                    </button>
                  </div>
                </div>
              ) : license.linkedTicketId ? (
                <p className="text-xs text-slate-400"><Loader2 className="w-3.5 h-3.5 animate-spin inline" /> Ticket lädt …</p>
              ) : onCreateTicket ? (
                <button onClick={() => onCreateTicket(license)} className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs rounded-lg bg-indigo-600 text-white hover:bg-indigo-700">
                  <Wrench className="w-3.5 h-3.5" /> Neues Ticket
                </button>
              ) : null}
            </div>
          )}

          {/* Belege / Hardware (Mesonic-Cache). Klick auf eine grüne Hardware-
              Zeile übernimmt deren Bezeichnung ins Hardware-Modell-Feld oben. */}
          <BelegePanel
            kdnr={license.mesonicKdnr}
            onPickHardware={(bez) => { const v = bez.trim(); if (v) void patch({ hardwareModel: v }); }}
          />

          {/* Notiz zur Historie */}
          <div className="pt-2 border-t border-slate-100">
            <div className="flex gap-2">
              <input
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter') void saveNote(); }}
                placeholder="Notiz zur Historie …"
                className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-100"
              />
              <button
                onClick={() => void saveNote()}
                disabled={busy || !noteDraft.trim()}
                className="px-3 py-2 text-sm rounded-lg bg-indigo-600 text-white disabled:opacity-40"
              >
                Notiz
              </button>
            </div>
          </div>

          {/* Historie */}
          <div className="pt-2">
            <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wide mb-2">Historie</h3>
            {loadingEvents ? (
              <div className="text-slate-400 text-sm"><Loader2 className="w-4 h-4 animate-spin inline" /></div>
            ) : events.length === 0 ? (
              <p className="text-sm text-slate-400">Noch keine Änderungen</p>
            ) : (
              <ul className="space-y-2">
                {events.map((ev) => (
                  <li key={ev.id} className="text-xs text-slate-600 border-l-2 border-slate-200 pl-2">
                    <div className="text-slate-400">
                      {new Date(ev.createdAt).toLocaleString('de-AT')}{ev.actorName ? ` · ${ev.actorName}` : ''}
                    </div>
                    <div>
                      {ev.type === 'note'
                        ? ev.message
                        : ev.type === 'field_change'
                        ? <>{fieldLabel(ev.field)}: <span className="text-slate-400 line-through">{ev.oldValue ?? '—'}</span> → <span className="font-medium">{ev.newValue ?? '—'}</span></>
                        : eventActionLabel(ev.type)}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Bestätigungsdialog: Viertl über Schließung informieren */}
      {notifyOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-4"
          onClick={(e) => { e.stopPropagation(); if (!notifyBusy) setNotifyOpen(false); }}
        >
          <div className="w-full max-w-sm bg-white rounded-xl shadow-xl p-4" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-slate-800">Viertl informieren</h3>
            <p className="mt-1 text-xs text-slate-500">
              E-Mail an Viertl, dass <strong>{license.name}</strong> (Kd. {license.mesonicKdnr}) geschlossen hat.
              Empfänger: <span className="font-medium text-slate-700">{VIERTL_NOTIFY_EMAIL}</span>
            </p>
            {notifyResult ? (
              <div className="mt-3 flex items-center gap-1.5 text-sm text-emerald-700">
                <CheckCircle2 className="w-4 h-4" /> Gesendet an {notifyResult}
              </div>
            ) : (
              <>
                <label className="block mt-3 text-xs font-medium text-slate-500 mb-1">Grund</label>
                <textarea
                  value={notifyReason}
                  onChange={(e) => setNotifyReason(e.target.value)}
                  rows={3}
                  placeholder="z. B. Betrieb eingestellt / Konkurs / verkauft"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-amber-100"
                />
                {notifyError && <p className="mt-1 text-xs text-rose-600">{notifyError}</p>}
              </>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setNotifyOpen(false)}
                disabled={notifyBusy}
                className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 disabled:opacity-40"
              >
                {notifyResult ? 'Schließen' : 'Abbrechen'}
              </button>
              {!notifyResult && (
                <button
                  onClick={() => void sendNotify()}
                  disabled={notifyBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-amber-600 text-white disabled:opacity-40"
                >
                  {notifyBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />} Senden
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function SortHead({
  label,
  active,
  dir,
  onClick,
  className,
}: {
  label: string;
  active: boolean;
  dir: 'asc' | 'desc';
  onClick: () => void;
  className?: string;
}) {
  return (
    <th className={className}>
      <button
        onClick={onClick}
        className={`inline-flex items-center gap-1 font-medium hover:text-slate-700 ${active ? 'text-slate-700' : ''}`}
      >
        {label}
        {active
          ? (dir === 'asc' ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)
          : <ArrowUpDown className="w-3 h-3 opacity-30" />}
      </button>
    </th>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-medium text-slate-500 mb-1">{label}</span>
      {children}
    </label>
  );
}

// Input, das erst beim Verlassen (Blur) committet — vermeidet einen
// Update+Audit-Eintrag pro Tastenanschlag.
function BlurInput({
  value,
  onCommit,
  disabled,
  placeholder,
  multiline,
}: {
  value: string;
  onCommit: (v: string) => void;
  disabled?: boolean;
  placeholder?: string;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => { setDraft(value); }, [value]);
  const commit = () => { if (draft !== value) onCommit(draft); };
  const cls = 'w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-100 disabled:bg-slate-50';
  return multiline ? (
    <textarea value={draft} disabled={disabled} placeholder={placeholder} rows={2}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} className={cls} />
  ) : (
    <input value={draft} disabled={disabled} placeholder={placeholder}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit} className={cls} />
  );
}
