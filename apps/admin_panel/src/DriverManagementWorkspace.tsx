import { useCallback, useEffect, useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { BadgeCheck, Ban, RefreshCw, Search, ShieldCheck, UserRound, Star } from 'lucide-react';
import { functions } from './firebase';

type Driver = {
  id: string; name: string; phone: string; category: string; vehicle: string;
  vehicleModel: string; reviewStatus: string; accountStatus: string; averageRating: number | null; ratingCount: number; updatedAt: number | null;
};
type ListResult = { drivers: Driver[] };
type Review = { id: string; rideId: string; rating: number; comment: string; createdAt: number | null };

export default function DriverManagementWorkspace() {
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selected, setSelected] = useState('');
  const [filter, setFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const load = useCallback(async () => {
    if (!functions) return;
    setLoading(true); setError(''); setNotice('');
    try {
      const call = httpsCallable<void, ListResult>(functions, 'listDriverManagement');
      const result = await call();
      setDrivers(result.data.drivers);
      setSelected(current => result.data.drivers.some(d => d.id === current)
        ? current : (result.data.drivers[0]?.id ?? ''));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Driver records could not be loaded.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!functions || !selected) { setReviews([]); return; }
    let cancelled = false;
    setReviewsLoading(true);
    const call = httpsCallable<{driverUid:string}, {reviews:Review[]}>(functions, 'listDriverCustomerReviews');
    call({ driverUid: selected })
      .then(result => { if (!cancelled) setReviews(result.data.reviews); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Customer reviews could not be loaded.'); })
      .finally(() => { if (!cancelled) setReviewsLoading(false); });
    return () => { cancelled = true; };
  }, [selected]);

  const current = drivers.find(d => d.id === selected);
  const visible = useMemo(() => drivers.filter(d => {
    const matchesFilter = filter === 'all' || (filter === 'approved' && d.reviewStatus === 'approved')
      || (filter === 'suspended' && d.accountStatus === 'suspended')
      || (filter === 'rejected' && d.reviewStatus === 'rejected')
      || (filter === 'pending' && d.reviewStatus === 'pending');
    const text = [d.name, d.id, d.phone, d.vehicle, d.category].join(' ').toLowerCase();
    return matchesFilter && text.includes(query.toLowerCase());
  }), [drivers, filter, query]);

  const changeStatus = async (status: 'active' | 'suspended') => {
    if (!current || !functions) return;
    if (!reason.trim()) { setError('Status change ke liye reason likhna zaroori hai.'); return; }
    if (current.reviewStatus !== 'approved') { setError('Sirf approved driver ka account activate/suspend ho sakta hai.'); return; }
    const action = status === 'suspended' ? 'SUSPEND' : 'REACTIVATE';
    if (!window.confirm(`${current.name} ko ${action} karna hai?`)) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const call = httpsCallable<{driverUid:string;status:string;reason:string}, {ok:boolean;status:string}>(functions, 'setDriverAccountStatus');
      await call({ driverUid: current.id, status, reason: reason.trim() });
      setReason('');
      setNotice(`Driver account status updated: ${status}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Status update failed.');
    } finally { setBusy(false); }
  };

  const counts = {
    total: drivers.length,
    approved: drivers.filter(d => d.reviewStatus === 'approved').length,
    suspended: drivers.filter(d => d.accountStatus === 'suspended').length,
    pending: drivers.filter(d => d.reviewStatus === 'pending').length,
    rated: drivers.filter(d => d.ratingCount > 0).length,
    average: drivers.filter(d => d.ratingCount > 0).reduce((sum, d) => sum + (d.averageRating ?? 0), 0) / Math.max(1, drivers.filter(d => d.ratingCount > 0).length),
  };

  return <section className="approval-workspace">
    <div className="approval-heading">
      <div><p className="eyebrow">DRIVER OPERATIONS</p><h2>Driver management</h2><p>Admin-controlled driver records, ratings and account status.</p></div>
      <button className="text-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button>
    </div>
    <div className="approval-stats">
      <article><small>Total records · max 200</small><strong>{counts.total}</strong></article>
      <article><small>Approved</small><strong>{counts.approved}</strong></article>
      <article><small>Suspended</small><strong>{counts.suspended}</strong></article>
      <article><small>Pending review</small><strong>{counts.pending}</strong></article>
      <article><small>Rated drivers</small><strong>{counts.rated}</strong></article>
      <article><small>Average driver score</small><strong>{counts.average.toFixed(2)} / 5</strong></article>
    </div>
    {error && <p className="error-message">{error}</p>}
    {notice && <p className="success-message">{notice}</p>}
    <div className="approval-layout">
      <div className="panel application-list">
        <div className="panel-head"><div><h3>Driver records</h3><p>Loaded through protected Cloud Function</p></div><span className="pending-chip"><ShieldCheck size={13}/> Admin</span></div>
        <label className="approval-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search name, phone, vehicle"/></label>
        <div className="filter-chips">
          {['all','approved','pending','suspended','rejected'].map(value=><button key={value} className={filter===value?'filter-chip active':'filter-chip'} onClick={()=>setFilter(value)}>{value}</button>)}
        </div>
        <div className="application-items">{visible.map(driver=><button key={driver.id} className={selected===driver.id?'application-item active':'application-item'} onClick={()=>setSelected(driver.id)}>
          <span className="applicant-avatar"><UserRound size={18}/></span>
          <span className="applicant-copy"><b>{driver.name}</b><small>{driver.category} · {driver.vehicle}</small><small>{driver.reviewStatus} / {driver.accountStatus}</small><small>★ {driver.averageRating?.toFixed(2) ?? 'No ratings'} · {driver.ratingCount} reviews</small></span>
          <span className="item-chevron">›</span>
        </button>)}{loading&&<p className="empty">Loading drivers…</p>}{!loading&&visible.length===0&&<p className="empty">No matching drivers.</p>}</div>
      </div>
      {current ? <div className="panel application-detail">
        <div className="panel-head"><div><h3>Driver account</h3><p>UID: {current.id}</p></div><span className={current.accountStatus==='suspended'?'status amber':'status green'}>{current.accountStatus}</span></div>
        <div className="driver-summary"><span className="large-avatar"><UserRound size={25}/></span><div><h3>{current.name}</h3><p>{current.phone || 'Phone unavailable'}</p></div></div>
        <div className="detail-grid">
          <div><small>Verification</small><b>{current.reviewStatus}</b></div>
          <div><small>Account status</small><b>{current.accountStatus}</b></div>
          <div><small>Vehicle</small><b>{current.category} · {current.vehicle}</b></div>
          <div><small>Model</small><b>{current.vehicleModel || 'Not provided'}</b></div>
          <div><small>Driver rating</small><b>{current.averageRating != null ? `★ ${current.averageRating.toFixed(2)} / 5` : 'Not rated yet'}</b></div>
          <div><small>Completed ride reviews</small><b>{current.ratingCount}</b></div>
          <div><small>Last updated</small><b>{current.updatedAt ? new Date(current.updatedAt).toLocaleString() : '—'}</b></div>
        </div>
        <div className="document-heading"><h3>Customer feedback</h3><small>Latest 50 reviews</small></div>
        {reviewsLoading ? <p className="empty">Loading customer feedback…</p> : reviews.length === 0
          ? <p className="empty">No customer reviews yet.</p>
          : <div className="driver-review-list">{reviews.map(review => <article className="driver-review" key={review.id}>
              <div className="driver-review-top"><span><Star size={13} fill="currentColor"/> {review.rating} / 5</span><small>{review.createdAt ? new Date(review.createdAt).toLocaleString() : 'Date unavailable'}</small></div>
              <p>{review.comment || 'No written comment.'}</p>
              <small>Ride: {review.rideId}</small>
            </article>)}</div>}
        {current.reviewStatus==='approved' ? <>
          <label className="review-note">Reason for status change<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} placeholder="Reason is required for audit trail."/></label>
          <div className="review-actions">
            {current.accountStatus==='suspended'
              ? <button className="approve-action" disabled={busy} onClick={()=>void changeStatus('active')}><BadgeCheck size={16}/> Reactivate account</button>
              : <button className="reject-action" disabled={busy} onClick={()=>void changeStatus('suspended')}><Ban size={16}/> Suspend account</button>}
          </div>
        </> : <div className="review-warning"><ShieldCheck size={16}/><span>Account activation controls are disabled until the driver application is approved.</span></div>}
      </div> : <div className="panel empty-detail">Select a driver record to inspect.</div>}
    </div>
    <p className="workspace-footnote">This screen changes account access status only. It does not change the driver's online/offline availability or delete driver records.</p>
  </section>;
}
