import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { CalendarClock, RefreshCw, UserCheck } from 'lucide-react';
import { functions } from './firebase';

type Point = { latitude: number | null; longitude: number | null; placeName: string | null } | null;
type ScheduledRide = {
  id: string; category: string; pickup: Point; drop: Point; scheduledAt: number | null;
  status: string; driverUid: string | null; quotedFare: number | null;
  assignedAt: number | null; driverRespondedAt: number | null; driverResponseReason: string | null;
};
type ListResult = { rides: ScheduledRide[] };

function placeLabel(point: Point) {
  if (!point) return 'Location not available';
  if (point.placeName) return point.placeName;
  if (point.latitude !== null && point.longitude !== null) return `${point.latitude.toFixed(4)}, ${point.longitude.toFixed(4)}`;
  return 'Location not available';
}

export default function ScheduledRidesWorkspace() {
  const [rides, setRides] = useState<ScheduledRide[]>([]);
  const [selected, setSelected] = useState('');
  const [driverUid, setDriverUid] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!functions) { setError('Firebase Admin configuration is not available.'); return; }
    setLoading(true); setError('');
    try {
      const call = httpsCallable<void, ListResult>(functions, 'listScheduledRideBookings');
      const result = await call();
      setRides(result.data.rides);
      setSelected(current => result.data.rides.some(r => r.id === current) ? current : (result.data.rides[0]?.id ?? ''));
    } catch (e) { setError(e instanceof Error ? e.message : 'Scheduled rides could not be loaded.'); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);
  const current = rides.find(r => r.id === selected);

  const assign = async () => {
    if (!current || !driverUid.trim() || !reason.trim() || !functions) {
      setError('Driver UID aur assignment reason dono zaroori hain.');
      return;
    }
    if (!window.confirm('Is scheduled ride ko selected driver ke saath assign karna hai?')) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await httpsCallable(functions, 'assignScheduledRideDriver')({
        rideId: current.id, driverUid: driverUid.trim(), reason: reason.trim(),
      });
      setNotice('Driver assignment saved. Driver notification will be attempted; the driver must accept it.');
      setDriverUid(''); setReason('');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Driver assignment failed.'); }
    finally { setBusy(false); }
  };

  return <section className="approval-workspace">
    <div className="approval-heading">
      <div><p className="eyebrow">RIDE OPERATIONS</p><h2>Scheduled rides</h2><p>Upcoming bookings and admin-controlled driver assignment.</p></div>
      <button className="text-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </div>
    <div className="approval-stats">
      <article><small>Upcoming scheduled</small><strong>{rides.length}</strong></article>
      <article><small>Awaiting assignment</small><strong>{rides.filter(r => r.status === 'scheduled').length}</strong></article>
      <article><small>Driver assigned</small><strong>{rides.filter(r => r.status === 'driver_assigned' || r.status === 'driver_accepted').length}</strong></article>
      <article><small>Showing</small><strong>100 max</strong></article>
    </div>
    {error && <p className="error-message">{error}</p>}
    {notice && <p className="success-message">{notice}</p>}
    <div className="approval-layout">
      <div className="panel application-list">
        <div className="panel-head"><div><h3>Upcoming bookings</h3><p>Sorted by scheduled pickup time</p></div><CalendarClock size={20}/></div>
        <div className="application-items">
          {rides.map(ride => <button key={ride.id} className={selected === ride.id ? 'application-item active' : 'application-item'} onClick={() => setSelected(ride.id)}>
            <span className="applicant-avatar"><CalendarClock size={18}/></span>
            <span className="applicant-copy">
              <b>{ride.category.toUpperCase()} · {ride.id.slice(0, 8)}</b>
              <small>{ride.scheduledAt ? new Date(ride.scheduledAt).toLocaleString() : 'Time unavailable'}</small>
              <small>{ride.status.replace('_', ' ')}</small>
            </span>
            <span className="item-chevron">›</span>
          </button>)}
          {loading && <p className="empty">Loading scheduled rides…</p>}
          {!loading && rides.length === 0 && <p className="empty">No upcoming scheduled bookings.</p>}
        </div>
      </div>
      {current && <div className="panel application-detail">
        <div className="panel-head"><div><h3>Booking details</h3><p>Ride ID: {current.id}</p></div><span className={current.status === 'driver_assigned' || current.status === 'driver_accepted' ? 'status green' : 'status amber'}>{current.status.replace('_', ' ')}</span></div>
        <div className="detail-grid">
          <div><small>Category</small><b>{current.category.toUpperCase()}</b></div>
          <div><small>Quoted fare</small><b>{current.quotedFare === null ? '—' : `₹${current.quotedFare}`}</b></div>
          <div><small>Pickup time</small><b>{current.scheduledAt ? new Date(current.scheduledAt).toLocaleString() : '—'}</b></div>
          <div><small>Driver UID</small><b>{current.driverUid ?? 'Not assigned'}</b></div>
          <div><small>Pickup</small><b>{placeLabel(current.pickup)}</b></div>
          <div><small>Drop</small><b>{placeLabel(current.drop)}</b></div>
          <div><small>Assignment sent</small><b>{current.assignedAt ? new Date(current.assignedAt).toLocaleString() : '—'}</b></div>
          <div><small>Driver response</small><b>{current.driverRespondedAt ? new Date(current.driverRespondedAt).toLocaleString() : (current.status === 'driver_assigned' ? 'Awaiting driver' : '—')}</b></div>
          {current.driverResponseReason && <div><small>Driver note</small><b>{current.driverResponseReason}</b></div>}
        </div>
        <div style={{ marginTop: 22, borderTop: '1px solid var(--border, #e5ece7)', paddingTop: 18 }}>
          <h3><UserCheck size={17} style={{ verticalAlign: 'middle', marginRight: 7 }}/>Assign approved driver</h3>
          <p style={{ fontSize: 12, color: 'var(--muted, #68756e)' }}>Enter Driver UID from Driver Management. Backend checks approval, active status, vehicle category and schedule conflicts. An unaccepted assignment can be reassigned manually.</p>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, marginTop: 12 }}>Driver UID<input value={driverUid} onChange={e => setDriverUid(e.target.value)} placeholder="Driver Firebase UID" /></label>
          <label style={{ display: 'grid', gap: 5, fontSize: 12, marginTop: 12 }}>Assignment reason<input value={reason} onChange={e => setReason(e.target.value)} placeholder={current.status === "driver_assigned" ? "Reason for reassignment / follow-up" : "e.g. Driver confirmed availability by phone"} /></label>
          <button className="primary-button" disabled={busy || !['scheduled', 'driver_assigned'].includes(current.status)} onClick={() => void assign()} style={{ marginTop: 14, padding: '11px 16px', border: 0, borderRadius: 8, background: '#079957', color: 'white', fontWeight: 700 }}>{busy ? 'Assigning…' : current.status === 'driver_assigned' ? 'Reassign driver' : 'Assign driver'}</button>
        </div>
        <p style={{ marginTop: 18, padding: 12, borderRadius: 9, background: '#fff7e8', color: '#795b20', fontSize: 12 }}>A driver assignment sends an in-app notification and attempts a push alert. The ride is not confirmed until the driver accepts. If the driver has not responded, an administrator can reassign it; no automatic expiry timer is active.</p>
      </div>}
    </div>
  </section>;
}
