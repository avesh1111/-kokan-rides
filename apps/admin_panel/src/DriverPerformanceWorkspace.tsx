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
type AttendanceSession = { id: string; driverUid: string; startedAt: number | null; endedAt: number | null; durationSeconds: number | null; status: string; closeReason: string | null; correctionNote: string | null };
type AttendanceAudit = { id: string; driverUid: string; sessionId: string; durationSeconds: number; note: string; actorUid: string; createdAt: number | null };
const hours = (seconds: number) => `${Math.floor(seconds / 3600)}h ${Math.floor((seconds % 3600) / 60)}m`;
const money = (amount: number) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);

export default function DriverPerformanceWorkspace() {
  const [drivers, setDrivers] = useState<DriverPerformance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [busyDriver, setBusyDriver] = useState('');
  const [sessions, setSessions] = useState<AttendanceSession[]>([]);
  const [corrections, setCorrections] = useState<AttendanceAudit[]>([]);
  const load = useCallback(async () => {
    if (!functions) return;
    setLoading(true); setError('');
    try {
      const call = httpsCallable<void, Result>(functions, 'listDriverPerformanceAdmin');
      const result = await call();
      setDrivers(result.data.drivers);
      const [sessionResult, auditResult] = await Promise.all([
        httpsCallable<void, {sessions: AttendanceSession[]}>(functions, 'listDriverAttendanceSessionsAdmin')(),
        httpsCallable<void, {corrections: AttendanceAudit[]}>(functions, 'listDriverAttendanceAuditAdmin')()
      ]);
      setSessions(sessionResult.data.sessions);
      setCorrections(auditResult.data.corrections);
    } catch (e) { setError(e instanceof Error ? e.message : 'Performance records could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const correctSession = async (session: AttendanceSession) => {
    if (!functions) return;
    const currentMinutes = Math.floor((session.durationSeconds ?? 0) / 60);
    const minutesText = window.prompt('Correct online duration in minutes (0–1440):', String(currentMinutes));
    if (minutesText === null) return;
    const minutes = Number(minutesText);
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) { setError('Enter whole minutes from 0 to 1440.'); return; }
    const note = window.prompt('Reason for attendance correction (minimum 8 characters):');
    if (note === null) return;
    if (note.trim().length < 8) { setError('Correction reason must be at least 8 characters.'); return; }
    setBusyDriver(session.id); setError('');
    try {
      await httpsCallable(functions, 'correctDriverAttendanceAdmin')({ sessionId: session.id, durationSeconds: minutes * 60, note: note.trim() });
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
        {drivers.map(d => <tr key={d.driverUid}><td><b>{d.name}</b><small style={{display:'block',color:'#7a8981'}}>{d.phone || d.driverUid}</small></td><td><span className={d.online ? 'status green' : 'status amber'}>{d.online ? 'Online' : d.reviewStatus}</span></td><td>{hours(d.onlineSeconds30d)}</td><td>{d.sessions30d}</td><td>{d.completedRidesRecorded}</td><td><Star size={13} fill="currentColor"/> {d.averageRating == null ? '—' : d.averageRating.toFixed(2)} <small>({d.ratingCount})</small></td><td>{money(d.recordedEarnings)}</td><td>{money(d.paidEarnings)}</td><td>{d.openSessionId ? <small>Open session available below</small> : <small>—</small>}</td></tr>)}
      </tbody></table>{loading && <p className="empty">Loading performance…</p>}{!loading && drivers.length === 0 && <p className="empty">No driver performance records found yet.</p>}</div>
    </div>
    <div className="panel" style={{marginTop:16}}>
      <div className="panel-head"><div><h3>Attendance session history</h3><p>Latest 300 sessions · corrections require a reason</p></div><span className="pending-chip">Admin</span></div>
      <div className="table-wrap"><table><thead><tr><th>DRIVER UID</th><th>STARTED</th><th>ENDED</th><th>DURATION</th><th>STATUS</th><th>REASON / ACTION</th></tr></thead><tbody>
        {sessions.map(s=><tr key={s.id}><td>{s.driverUid}</td><td>{s.startedAt ? new Date(s.startedAt).toLocaleString() : '—'}</td><td>{s.endedAt ? new Date(s.endedAt).toLocaleString() : 'Open'}</td><td>{s.durationSeconds == null ? '—' : hours(s.durationSeconds)}</td><td>{s.status}</td><td>{s.closeReason || s.correctionNote || <button className="text-button" disabled={busyDriver === s.id} onClick={()=>void correctSession(s)}>{busyDriver === s.id ? 'Saving…' : 'Adjust duration'}</button>}</td></tr>)}
      </tbody></table>{sessions.length===0 && <p className="empty">No attendance sessions recorded.</p>}</div>
    </div>
    <div className="panel" style={{marginTop:16}}>
      <div className="panel-head"><div><h3>Attendance correction audit</h3><p>Latest 100 admin corrections</p></div></div>
      <div className="table-wrap"><table><thead><tr><th>DATE</th><th>DRIVER UID</th><th>SESSION</th><th>NEW DURATION</th><th>ADMIN UID</th><th>REASON</th></tr></thead><tbody>
        {corrections.map(a=><tr key={a.id}><td>{a.createdAt ? new Date(a.createdAt).toLocaleString() : '—'}</td><td>{a.driverUid}</td><td>{a.sessionId}</td><td>{hours(a.durationSeconds)}</td><td>{a.actorUid}</td><td>{a.note}</td></tr>)}
      </tbody></table>{corrections.length===0 && <p className="empty">No attendance corrections yet.</p>}</div>
    </div>
    <p className="workspace-footnote">Attendance starts and ends when the driver changes availability. Open sessions older than 12 hours are automatically closed; admins can correct open or closed sessions with a reason, and each correction is visible in the audit history. Ride and earning totals include only rides with a recorded earnings ledger. Payout figures are records, not bank-transfer verification.</p>
  </section>;
}
