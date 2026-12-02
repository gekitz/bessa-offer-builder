import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Building2, Loader2, MapPin, Mail, X } from 'lucide-react';
import CustomerPicker from '../../../components/CustomerPicker';
import Select from '../../../components/Select';
import { createLicense } from '../api/viertlApi';
import { defaultHardwareNeeded, findExistingForKdnr, pickedToCreate, type PickedCustomer } from '../lib/addLicense';
import type { ViertlActor, ViertlLicense, ViertlVendor } from '../types';

// „Kunde hinzufügen": Bestandskunde in Mesonic suchen (CustomerPicker) →
// Hersteller-Liste wählen → Eintrag anlegen (source='manual').
export default function AddLicenseDialog({
  licenses,
  actor,
  initialVendor,
  vendorOptions,
  vendorLabel,
  onCreated,
  onClose,
}: {
  licenses: ViertlLicense[];
  actor: ViertlActor;
  initialVendor: ViertlVendor;
  vendorOptions: { value: ViertlVendor; label: string }[];
  vendorLabel: Record<ViertlVendor, string>;
  onCreated: (license: ViertlLicense) => void;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<PickedCustomer | null>(null);
  const [vendor, setVendor] = useState<ViertlVendor>(initialVendor);
  // Folgt dem Hersteller-Default, bis der Benutzer selbst umschaltet.
  const [hwTouched, setHwTouched] = useState(false);
  const [hardwareNeeded, setHardwareNeeded] = useState(defaultHardwareNeeded(initialVendor));
  const [deviceModel, setDeviceModel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!hwTouched) setHardwareNeeded(defaultHardwareNeeded(vendor));
  }, [vendor, hwTouched]);

  // ESC schließt — nicht solange der CustomerPicker offen ist (eigener Modal).
  useEffect(() => {
    if (!picked) return undefined;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [picked, onClose]);

  const existing = useMemo(
    () => findExistingForKdnr(licenses, picked?.mesonicId ?? '', vendor),
    [licenses, picked, vendor],
  );

  if (!picked) {
    return (
      <CustomerPicker
        onSelect={(c: PickedCustomer) => { setPicked(c); setError(null); }}
        onClose={onClose}
      />
    );
  }

  const input = pickedToCreate(picked, { vendor, hardwareNeeded, deviceModel, notes });
  const address = [input.street, [input.plz, input.ort].filter(Boolean).join(' ')].filter(Boolean).join(', ');

  async function save() {
    setSaving(true);
    setError(null);
    try {
      onCreated(await createLicense(input, actor));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Anlegen fehlgeschlagen');
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-label="Kunde hinzufügen"
        className="bg-white rounded-2xl shadow-2xl mt-16 w-full max-w-lg flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-slate-100">
          <span className="font-semibold text-slate-800">Kunde hinzufügen</span>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Schließen">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4">
          {/* Gewählter Kunde */}
          <div className="rounded-lg border border-slate-200 p-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  <span className="font-medium text-slate-800 truncate">{input.name || 'Unbekannt'}</span>
                  <span className="text-xs text-slate-400 flex-shrink-0">Kd. {input.mesonicKdnr || '—'}</span>
                </div>
                {address && (
                  <div className="text-xs text-slate-500 mt-1 ml-6 flex items-center gap-1">
                    <MapPin className="w-3 h-3" /> {address}
                  </div>
                )}
                {input.email && (
                  <div className="text-xs text-slate-500 mt-0.5 ml-6 flex items-center gap-1">
                    <Mail className="w-3 h-3" /> {input.email}
                  </div>
                )}
              </div>
              <button
                onClick={() => setPicked(null)}
                className="text-xs text-indigo-600 hover:underline flex-shrink-0"
              >
                Anderer Kunde
              </button>
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-medium text-slate-500">Liste (Hersteller)</span>
            <Select
              value={vendor}
              onChange={(v) => setVendor(v as ViertlVendor)}
              options={vendorOptions}
              className="mt-1 block"
              ariaLabel="Hersteller"
            />
          </label>

          {existing.sameVendor.length > 0 && (
            <div className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 text-amber-800 text-xs">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>
                Kd. {input.mesonicKdnr} ist in der {vendorLabel[vendor]}-Liste bereits {existing.sameVendor.length}× vorhanden
                ({existing.sameVendor.map((l) => l.name).join(', ')}). Nur anlegen, wenn es ein weiterer Standort/eine weitere Kassa ist.
              </span>
            </div>
          )}
          {existing.otherVendor.length > 0 && (
            <div className="text-xs text-slate-500">
              Auch in: {Array.from(new Set(existing.otherVendor.map((l) => vendorLabel[l.vendor]))).join(', ')}
            </div>
          )}

          <label className="block">
            <span className="text-xs font-medium text-slate-500">Gerätemodell (optional)</span>
            <input
              value={deviceModel}
              onChange={(e) => setDeviceModel(e.target.value)}
              placeholder="z. B. Sharp XEA217"
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={hardwareNeeded}
              onChange={(e) => { setHwTouched(true); setHardwareNeeded(e.target.checked); }}
            />
            Neue Hardware nötig
            <span className="text-xs text-slate-400">
              {hardwareNeeded ? '(Gerätetausch)' : '(nur neue Signaturkarte)'}
            </span>
          </label>

          <label className="block">
            <span className="text-xs font-medium text-slate-500">Notiz (optional)</span>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-100"
            />
          </label>

          {error && (
            <div className="flex items-center gap-2 p-2.5 rounded-lg bg-rose-50 text-rose-700 text-sm">
              <AlertCircle className="w-4 h-4" /> {error}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 px-5 py-3 border-t border-slate-100 bg-slate-50/50">
          <button onClick={onClose} className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 text-slate-600 hover:bg-white">
            Abbrechen
          </button>
          <button
            onClick={() => void save()}
            disabled={saving || !input.name}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            Zur {vendorLabel[vendor]}-Liste hinzufügen
          </button>
        </div>
      </div>
    </div>
  );
}
