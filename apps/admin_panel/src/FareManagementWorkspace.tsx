import { useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';

type Category = 'bike' | 'auto' | 'eco';
type FareDraft = { baseFare: string; perKm: string; perMinute: string; minimumFare: string; waitingCharge: string; commissionPercent: string };
const blank: FareDraft = { baseFare: '', perKm: '', perMinute: '', minimumFare: '', waitingCharge: '', commissionPercent: '' };
const categories: { id: Category; label: string; note: string }[] = [
  { id: 'bike', label: 'Bike', note: 'Two-wheeler rides' },
  { id: 'auto', label: 'Auto', note: 'Passenger auto rides' },
  { id: 'eco', label: 'Eco', note: 'All approved electric passenger vehicles' },
];

export default function FareManagementWorkspace() {
  const [category, setCategory] = useState<Category>('bike');
  const [drafts, setDrafts] = useState<Record<Category, FareDraft>>({ bike: { ...blank }, auto: { ...blank }, eco: { ...blank } });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const draft = drafts[category];
  const update = (field: keyof FareDraft, value: string) => setDrafts(old => ({ ...old, [category]: { ...old[category], [field]: value } }));

  const publish = async () => {
    const fields = Object.entries(draft);
    if (fields.some(([, value]) => value.trim() === '' || !Number.isFinite(Number(value)) || Number(value) < 0)) {
      setMessage('Enter a valid non-negative value in every field before publishing.');
      return;
    }
    if (Number(draft.commissionPercent) > 100) {
      setMessage('Commission must be between 0 and 100 percent.');
      return;
    }
    if (!window.confirm('Publish this fare configuration? It will apply to future eligible quotes only.')) return;
    setBusy(true); setMessage('');
    try {
      const call = httpsCallable(getFunctions(), 'publishFareConfig');
      const result = await call({
        category,
        baseFare: Number(draft.baseFare),
        perKm: Number(draft.perKm),
        perMinute: Number(draft.perMinute),
        minimumFare: Number(draft.minimumFare),
        waitingCharge: Number(draft.waitingCharge),
        commissionPercent: Number(draft.commissionPercent),
      });
      const data = result.data as { configId?: string };
      setMessage('Published successfully. Configuration reference: ' + (data.configId ?? 'saved') + '.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not publish. Check admin access and try again.');
    } finally { setBusy(false); }
  };

  return <section className="panel" style={{ padding: 24, maxWidth: 900 }}>
    <div className="panel-head"><div><h3>Fare & Commission Management</h3><p>Set independent values for each customer ride category.</p></div></div>
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', margin: '18px 0' }}>
      {categories.map(item => <button key={item.id} onClick={() => setCategory(item.id)} className={category === item.id ? 'text-button' : 'date-button'} style={{ border: category === item.id ? '1px solid #079957' : undefined, padding: '10px 16px' }}>{item.label}</button>)}
    </div>
    <p style={{ color: 'var(--muted, #68756e)', fontSize: 13 }}>{categories.find(item => item.id === category)?.note}</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))', gap: 14 }}>
      {([
        ['baseFare', 'Base fare (₹)'],
        ['perKm', 'Per kilometre (₹)'],
        ['perMinute', 'Per minute (₹)'],
        ['minimumFare', 'Minimum fare (₹)'],
        ['waitingCharge', 'Waiting charge (₹ / minute)'],
        ['commissionPercent', 'Driver commission (%)'],
      ] as [keyof FareDraft, string][]).map(([key, label]) => <label key={key} style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 650 }}>
        {label}
        <input type="number" min="0" step="0.01" value={draft[key]} onChange={event => update(key, event.target.value)} placeholder="Enter amount" style={{ padding: 12, border: '1px solid #dbe4de', borderRadius: 9, font: 'inherit' }} />
      </label>)}
    </div>
    <p style={{ marginTop: 16, fontSize: 12, color: '#8a641d', background: '#fff7e8', padding: 12, borderRadius: 9 }}>
      Waiting charge is saved in the fare configuration, but it is not yet included in the live quote calculation. Do not advertise it as active until waiting-time billing is implemented and tested.
    </p>
    <p style={{ marginTop: 8, fontSize: 12, color: '#68756e' }}>Publishing creates a new configuration version. Existing quotes and accepted rides keep their saved fare. Only an authenticated admin can publish.</p>
    <button disabled={busy} onClick={publish} className="primary-button" style={{ marginTop: 14, padding: '12px 20px', border: 0, borderRadius: 9, background: '#079957', color: 'white', fontWeight: 700, cursor: busy ? 'wait' : 'pointer' }}>{busy ? 'Publishing…' : 'Publish fare settings'}</button>
    {message && <p role="status" style={{ marginTop: 12, fontSize: 13 }}>{message}</p>}
  </section>;
}
