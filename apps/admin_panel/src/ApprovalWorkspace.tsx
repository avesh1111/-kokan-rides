import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithEmailAndPassword, signOut, User } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { CheckCircle2, Clock3, Search, ShieldAlert, UserRound, XCircle, LogOut } from 'lucide-react';
import { auth, firebaseConfigured, functions } from './firebase';

type Application = {
  id: string; name: string; phone: string; category: string; vehicle: string;
  vehicleModel: string; submittedAt: number | null;
};
type ListResponse = { applications: Application[] };
type DecisionResponse = { ok: boolean; driverUid: string; decision: string };
type DocumentKey = 'aadhaar' | 'drivingLicense' | 'vehicleRc' | 'vehiclePhoto' | 'profilePhoto';
type ReviewLinks = { links: Record<DocumentKey, { url: string; contentType: string }>; expiresAt: number };

export default function ApprovalWorkspace() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [items, setItems] = useState<Application[]>([]);
  const [selected, setSelected] = useState('');
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [documentLinks, setDocumentLinks] = useState<ReviewLinks | null>(null);
  const [documentsLoading, setDocumentsLoading] = useState(false);

  useEffect(() => {
    if (!auth) { setAuthReady(true); return; }
    return onAuthStateChanged(auth, value => { setUser(value); setAuthReady(true); });
  }, []);

  const loadApplications = async () => {
    if (!functions) return;
    setLoading(true); setError('');
    try {
      const call = httpsCallable<void, ListResponse>(functions, 'listPendingDriverApplications');
      const result = await call();
      setItems(result.data.applications);
      setSelected(current => result.data.applications.some(item => item.id === current)
        ? current : (result.data.applications[0]?.id ?? ''));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Applications could not be loaded. Check admin permissions.');
    } finally { setLoading(false); }
  };

  useEffect(() => {
    if (user) void loadApplications();
  }, [user]);

  useEffect(() => {
    setDocumentLinks(null);
    if (!selected || !functions || !user) return;
    let cancelled = false;
    setDocumentsLoading(true);
    const call = httpsCallable<{driverUid:string}, ReviewLinks>(functions, 'getDriverDocumentReviewLinks');
    call({ driverUid: selected })
      .then(result => { if (!cancelled) setDocumentLinks(result.data); })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Secure document preview could not be loaded.'); })
      .finally(() => { if (!cancelled) setDocumentsLoading(false); });
    return () => { cancelled = true; };
  }, [selected, user]);

  const current = items.find(item => item.id === selected);
  const visible = useMemo(() => items.filter(item =>
    (item.name + item.id + item.vehicle + item.category).toLowerCase().includes(query.toLowerCase())
  ), [items, query]);

  const login = async (event: React.FormEvent) => {
    event.preventDefault(); setError('');
    if (!auth) return;
    setBusy(true);
    try { await signInWithEmailAndPassword(auth, email.trim(), password); setPassword(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'Sign-in failed.'); }
    finally { setBusy(false); }
  };

  const decide = async (decision: 'approved' | 'rejected') => {
    if (!current || !functions) return;
    if (decision === 'rejected' && !reason.trim()) {
      setError('Rejection ke liye reason likhna zaroori hai.'); return;
    }
    const confirmed = window.confirm(`${current.name} ko ${decision === 'approved' ? 'APPROVE' : 'REJECT'} karna hai?`);
    if (!confirmed) return;
    setBusy(true); setError('');
    try {
      const call = httpsCallable<{driverUid:string;decision:string;reason:string}, DecisionResponse>(functions, 'setDriverApproval');
      await call({ driverUid: current.id, decision, reason: reason.trim() });
      setItems(old => old.filter(item => item.id !== current.id));
      setSelected('');
      setReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Decision could not be saved.');
    } finally { setBusy(false); }
  };

  if (!firebaseConfigured) return <section className="approval-workspace">
    <div className="review-warning"><ShieldAlert size={18}/><span>Firebase configuration missing. Admin panel needs VITE_FIREBASE_* environment variables before live approvals can be enabled.</span></div>
  </section>;

  if (!authReady) return <section className="approval-workspace"><p>Checking admin session…</p></section>;

  if (!user) return <section className="approval-workspace">
    <div className="approval-heading"><div><p className="eyebrow">SECURE ADMIN ACCESS</p><h2>Admin sign in</h2><p>Only an account with the server-side admin permission can review drivers.</p></div><span className="preview-label"><ShieldAlert size={14}/> AUTH REQUIRED</span></div>
    <form className="panel application-detail" onSubmit={login}>
      <label className="review-note">Admin email<input type="email" value={email} onChange={e=>setEmail(e.target.value)} autoComplete="username" required /></label>
      <label className="review-note">Password<input type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required /></label>
      {error && <p className="error-message">{error}</p>}
      <div className="review-actions"><button className="approve-action" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</button></div>
    </form>
  </section>;

  return <section className="approval-workspace">
    <div className="approval-heading">
      <div><p className="eyebrow">DRIVER OPERATIONS</p><h2>Driver verification</h2><p>Live pending applications · server-side admin authorization required.</p></div>
      <button className="text-button" onClick={() => void signOut(auth!)}><LogOut size={15}/> Sign out</button>
    </div>
    <div className="approval-stats">
      <article><small>Pending review</small><strong>{items.length.toString().padStart(2, '0')}</strong></article>
      <article><small>Documents required</small><strong>04</strong></article>
      <article><small>Approval rule</small><strong>Admin only</strong></article>
    </div>
    {error && <p className="error-message">{error}</p>}
    <div className="approval-layout">
      <div className="panel application-list">
        <div className="panel-head"><div><h3>Applications</h3><p>Loaded from secured Cloud Function</p></div><span className="pending-chip"><Clock3 size={13}/> Live</span></div>
        <label className="approval-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, vehicle or ID"/></label>
        <div className="application-items">{visible.map(item => <button key={item.id} className={selected === item.id ? 'application-item active' : 'application-item'} onClick={() => setSelected(item.id)}>
          <span className="applicant-avatar"><UserRound size={18}/></span><span className="applicant-copy"><b>{item.name}</b><small>{item.category} · {item.vehicle}</small><small>{item.id}</small></span><span className="item-chevron">›</span>
        </button>)}{loading && <p className="empty">Loading applications…</p>}{!loading && visible.length === 0 && <p className="empty">No pending applications found.</p>}</div>
      </div>
      {current ? <div className="panel application-detail">
        <div className="panel-head"><div><h3>Application details</h3><p>{current.id} · {current.submittedAt ? new Date(current.submittedAt).toLocaleString() : 'Submission time unavailable'}</p></div><span className="pending-chip"><Clock3 size={13}/> Pending</span></div>
        <div className="driver-summary"><span className="large-avatar"><UserRound size={25}/></span><div><h3>{current.name}</h3><p>{current.phone || 'Phone unavailable'}</p></div></div>
        <div className="detail-grid"><div><small>Vehicle category</small><b>{current.category}</b></div><div><small>Registration number</small><b>{current.vehicle}</b></div><div><small>Vehicle model</small><b>{current.vehicleModel || 'Not provided'}</b></div></div>
        <div className="document-heading"><h3>Private document review</h3><small>Short-lived secure links · expires in 5 minutes</small></div>
        {documentsLoading && <p className="empty">Loading secure document previews…</p>}
        {documentLinks && <div className="secure-document-grid">
          {([
            ['aadhaar', 'Aadhaar'],
            ['drivingLicense', 'Driving Licence'],
            ['vehicleRc', 'Vehicle RC'],
            ['vehiclePhoto', 'Vehicle Photo'],
            ['profilePhoto', 'Driver Profile Photo'],
          ] as [DocumentKey, string][]).map(([key, label]) => {
            const doc = documentLinks.links[key];
            return <article className="secure-document" key={key}>
              <div className="secure-document-head"><b>{label}</b><a href={doc.url} target="_blank" rel="noreferrer">Open original</a></div>
              {doc.contentType.startsWith('image/')
                ? <a href={doc.url} target="_blank" rel="noreferrer"><img src={doc.url} alt={label + ' document preview'} /></a>
                : <iframe title={label + ' PDF preview'} src={doc.url} />}
            </article>;
          })}
        </div>}
        {!documentsLoading && !documentLinks && <div className="review-warning"><ShieldAlert size={16}/><span>Secure previews unavailable. Do not approve this application until all original documents are reviewed.</span></div>}
        {documentLinks && <p className="document-expiry">Secure links expire at {new Date(documentLinks.expiresAt).toLocaleTimeString()}.</p>}
        <label className="review-note">Review note / rejection reason<textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={500} placeholder="Rejection ke liye reason required hai."/></label>
        <div className="review-actions"><button className="reject-action" disabled={busy} onClick={() => void decide('rejected')}><XCircle size={16}/> Reject</button><button className="approve-action" disabled={busy} onClick={() => void decide('approved')}><CheckCircle2 size={16}/> Approve</button></div>
      </div> : <div className="panel empty-detail">{loading ? 'Loading…' : 'No pending application selected.'}</div>}
    </div>
    <button className="text-button" onClick={() => void loadApplications()} disabled={loading}>Refresh applications</button>
  </section>;
}
