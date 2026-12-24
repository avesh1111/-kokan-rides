import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { RefreshCw, Clock3, Star, Wallet } from 'lucide-react';
import { functions } from './firebase';

type DriverPerformance = {
  driverUid: string; name: string; phone: string; online: boolean; reviewStatus: string; openSessionId: string | null;
  onlineSeconds30d: number; sessions30d: number; completedRidesRecorded: number;
  recordedEarnings: number; paidEarnings: number; averageRating: number | null; ratingCount: number;
};
type Result = { drivers: DriverPerformance[] };
const hours = (seconds: number) => `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

export default function DriverPerformanceWorkspace() {
  const [drivers, setDrivers] = useState<DriverPerformance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyDriver, setBusyDriver] = useState('');
  const load = useCallback(async () => {
    if (!functions) return;
    setLoading(true); setError('');
    try {
      const call = httpsCallable<void, Result>(functions, 'listDriverPerformanceAdmin');
      const result = await call();
      setDrivers(result.data.drivers);
    } catch (e) { setError(e instanceof Error ? e.message : 'Performance records could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const correctOpenSession = async (driver: DriverPerformance) => {
    if (!functions || !driver.openSessionId) return;
    const minutesText = window.prompt('Enter corrected online duration in minutes (0–1440):');
    if (minutesText === null) return;
    const minutes = Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) { setError('Enter whole minutes from 0 to 1440.'); return; }
    const note = window.prompt('Reason for attendance correction (minimum 8 characters):');
    if (note === null) return;
    if (note.trim().length < 8) { setError('Correction reason must be at least 8 characters.'); return; }
    setBusyDriver(driver.driverUid); setError('');
    try {
      const call = httpsCallable(functions, 'correctDriverAttendanceAdmin');
      await call({ sessionId: driver.openSessionId, durationSeconds: minutes * 60, note: note.trim() });
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Attendance correction failed.'); }
    finally { setBusyDriver(''); }
  };

  const online = drivers.filter(d => d.online).length;
  const completed = drivers.reduce((sum, d) => sum + d.completedRidesRecorded, 0);
  const totalHours = drivers.reduce((sum, d) => sum + d.onlineSeconds30d, 0);
  return <section className="approval-workspace">
    <div className="approval-heading"><div><p className="eyebrow">DRIVER OPERATIONS</p><h2>Attendance & performance</h2><p>Online sessions, completed rides and payout records for the latest 200 driver profiles.</p></div><button className="text-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="approval-stats">
      <article><small>Currently online</small><strong>{online}</strong></article>
      <article><small>Online hours · 30 days</small><strong>{hours(totalHours)}</strong></article>
      <article><small>Completed rides recorded</small><strong>{completed}</strong></article>
      <article><small>Drivers in report</small><strong>{drivers.length}</strong></article>
    </div>
    {error && <p className="error-message">{error}</p>}
    <div className="panel">
      <div className="panel-head"><div><h3>Driver performance</h3><p>Attendance time is based on online/offline sessions, not background GPS proof.</p></div><span className="pending-chip"><Clock3 size={13}/> Last 30 days</span></div>
      <div className="table-wrap"><table><thead><tr><th>DRIVER</th><th>STATUS</th><th>ONLINE TIME</th><th>SESSIONS</th><th>COMPLETED RIDES</th><th>RATING</th><th>RECORDED EARNINGS</th><th>PAID</th><th>ATTENDANCE ACTION</th></tr></thead><tbody>
        {drivers.map(d => <tr key={d.driverUid}><td><b>{d.name}</b><small style={{display:'block',color:'#7a8981'}}>{d.phone || d.driverUid}</small></td><td><span className={d.online ? 'status green' : 'status amber'}>{d.online ? 'Online' : d.reviewStatus}</span></td><td>{hours(d.onlineSeconds30d)}</td><td>{d.sessions30d}</td><td>{d.completedRidesRecorded}</td><td><Star size={13} fill="currentColor"/> {d.averageRating == null ? '—' : d.averageRating.toFixed(2)} <small>({d.ratingCount})</small></td><td>{money(d.recordedEarnings)}</td><td>{money(d.paidEarnings)}</td><td>{d.openSessionId ? <button className="text-button" disabled={busyDriver === d.driverUid} onClick={() => void correctOpenSession(d)}>{busyDriver === d.driverUid ? "Saving…" : "Correct open session"}</button> : <small>—</small>}</td></tr>)}
      </tbody></table>{loading && <p className="empty">Loading performance…</p>}{!loading && drivers.length === 0 && <p className="empty">No driver performance records found yet.</p>}</div>
    </div>
    <p className="workspace-footnote">Attendance starts and ends when the driver changes availability. Open sessions older than 12 hours are automatically closed; admins can correct an open session with a reason, and each correction is audited. Ride and earning totals include only rides with a recorded earnings ledger. Payout figures are records, not bank-transfer verification.</p>
  </section>;
}
