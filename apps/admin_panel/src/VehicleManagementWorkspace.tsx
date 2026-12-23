import { useCallback, useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';

type Subtype = {
  id: string; name: string; seatCapacity: number | null; imagePath: string | null; enabled: boolean;
  readiness: { fareConfigured: boolean; documentProfileApproved: boolean; serviceZoneApproved: boolean; legalReviewApproved: boolean };
};
type NewDraft = { id: string; name: string; seatCapacity: string; imagePath: string };
const emptyDraft: NewDraft = { id: '', name: '', seatCapacity: '3', imagePath: '' };

export default function VehicleManagementWorkspace() {
  const [items, setItems] = useState<Subtype[]>([]);
  const [draft, setDraft] = useState<NewDraft>({ ...emptyDraft });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const call = httpsCallable(getFunctions(), 'listEcoVehicleSubtypes');
      const result = await call();
      const data = result.data as { subtypes?: Subtype[] };
      setItems(data.subtypes ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load vehicle types.'); }
    finally { setBusy(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const create = async () => {
    if (!draft.id.trim() || !draft.name.trim() || !Number.isInteger(Number(draft.seatCapacity)) ||
        Number(draft.seatCapacity) < 1 || Number(draft.seatCapacity) > 20) {
      setError('Enter an ID, vehicle name and seat capacity from 1 to 20.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      await httpsCallable(getFunctions(), 'createEcoVehicleSubtype')({
        id: draft.id.trim().toLowerCase(), name: draft.name.trim(),
        seatCapacity: Number(draft.seatCapacity), imagePath: draft.imagePath.trim(),
      });
      setDraft({ ...emptyDraft }); setNotice('Vehicle type saved as Draft / Disabled. Complete all approvals before activation.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save vehicle type.'); }
    finally { setBusy(false); }
  };

  const toggle = async (item: Subtype) => {
    const reason = window.prompt(item.enabled ? 'Reason for disabling this vehicle type:' : 'Reason for requesting activation:');
    if (!reason?.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await httpsCallable(getFunctions(), 'setEcoVehicleSubtypeStatus')({
        id: item.id, enabled: !item.enabled, reason: reason.trim(),
      });
      setNotice(item.enabled ? 'Vehicle type disabled.' : 'Vehicle type activated.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Status change failed. Required approvals may be incomplete.'); }
    finally { setBusy(false); }
  };

  const readinessLabels = [
    ['fareConfigured', 'Fare configured'],
    ['documentProfileApproved', 'Document profile approved'],
    ['serviceZoneApproved', 'Service zone approved'],
    ['legalReviewApproved', 'Legal review approved'],
  ] as const;

  return <section className="panel" style={{ padding: 24, maxWidth: 1050 }}>
    <div className="panel-head"><div><h3>Vehicle Category Management</h3><p>Manage Eco electric passenger vehicle types. Bike and Auto remain fixed launch categories.</p></div><button className="date-button" onClick={() => void load()} disabled={busy}>Refresh</button></div>
    <div style={{ background: '#eef8f2', borderRadius: 10, padding: 14, margin: '18px 0', fontSize: 13 }}>
      <b>Customer categories:</b> Bike · Auto · Eco (all approved electric passenger vehicles)
    </div>
    <h4>Add an Eco vehicle type</h4>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12 }}>
      <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>Unique ID<input value={draft.id} onChange={e => setDraft(v => ({ ...v, id: e.target.value }))} placeholder="electric_three_wheeler" /></label>
      <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>Customer-facing name<input value={draft.name} onChange={e => setDraft(v => ({ ...v, name: e.target.value }))} placeholder="Electric Passenger Van" /></label>
      <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>Seat capacity<input type="number" min="1" max="20" value={draft.seatCapacity} onChange={e => setDraft(v => ({ ...v, seatCapacity: e.target.value }))} /></label>
      <label style={{ display: 'grid', gap: 5, fontSize: 12 }}>Vehicle image Storage path (optional)<input value={draft.imagePath} onChange={e => setDraft(v => ({ ...v, imagePath: e.target.value }))} placeholder="vehicleCatalog/eco/..." /></label>
    </div>
    <button className="primary-button" disabled={busy} onClick={() => void create()} style={{ marginTop: 14, padding: '11px 16px', border: 0, borderRadius: 8, background: '#079957', color: 'white', fontWeight: 700 }}>Save as Draft</button>
    {error && <p role="alert" style={{ color: '#b42318', marginTop: 12 }}>{error}</p>}
    {notice && <p role="status" style={{ color: '#087443', marginTop: 12 }}>{notice}</p>}
    <h4 style={{ marginTop: 28 }}>Eco vehicle catalogue</h4>
    {items.length === 0 && <p style={{ color: '#68756e', fontSize: 13 }}>{busy ? 'Loading catalogue…' : 'No Eco vehicle types found. Create the first draft above.'}</p>}
    <div style={{ display: 'grid', gap: 12 }}>
      {items.map(item => <article key={item.id} style={{ border: '1px solid #dfe8e2', borderRadius: 12, padding: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 180 }}><b>{item.name}</b><div style={{ fontSize: 11, color: '#68756e' }}>{item.id} · {item.seatCapacity ?? '—'} seats</div></div>
          <span style={{ borderRadius: 20, padding: '5px 10px', background: item.enabled ? '#e8f7ee' : '#fff4df', color: item.enabled ? '#087443' : '#8a641d', fontSize: 11, fontWeight: 700 }}>{item.enabled ? 'ACTIVE' : 'DRAFT / DISABLED'}</span>
          <button className="date-button" disabled={busy} onClick={() => void toggle(item)}>{item.enabled ? 'Disable' : 'Request activation'}</button>
        </div>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 12 }}>
          {readinessLabels.map(([key, label]) => <span key={key} style={{ fontSize: 11, color: item.readiness[key] ? '#087443' : '#8a641d' }}>{item.readiness[key] ? '✓' : '○'} {label}</span>)}
        </div>
        {item.imagePath && <div style={{ fontSize: 11, color: '#68756e', marginTop: 8 }}>Image: {item.imagePath}</div>}
      </article>)}
    </div>
    <p style={{ marginTop: 18, padding: 12, borderRadius: 9, background: '#fff7e8', color: '#795b20', fontSize: 12 }}>
      New types are saved disabled. Activation is server-blocked until fare configuration, driver document profile, service-zone approval and legal review are all marked approved. This workspace does not yet upload images or edit an existing type's name/seats; those need a controlled Storage upload and audited update workflow.
    </p>
  </section>;
}
