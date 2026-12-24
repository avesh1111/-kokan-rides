import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { AlertCircle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { functions } from './firebase';

type Ticket = {
  id: string; rideId: string; customerUid: string; driverUid: string | null;
  category: string; description: string; status: string; refundStatus: string;
  refundAmount: number | null; adminNote: string | null; createdAt: number | null;
};

export default function SupportWorkspace() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [status, setStatus] = useState('investigating');
  const [refundStatus, setRefundStatus] = useState('not_requested');
  const [refundAmount, setRefundAmount] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!functions) return;
    setLoading(true); setError('');
    try {
      const call = httpsCallable<void, {tickets:Ticket[]}>(functions, 'listSupportTicketsAdmin');
      const result = await call();
      setTickets(result.data.tickets);
      setSelectedId(current => result.data.tickets.some(t => t.id === current) ? current : (result.data.tickets[0]?.id ?? ''));
    } catch (e) { setError(e instanceof Error ? e.message : 'Support tickets could not be loaded.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const current = tickets.find(t => t.id === selectedId);
  useEffect(() => {
    if (!current) return;
    setStatus(current.status);
    setRefundStatus(current.refundStatus);
    setRefundAmount(current.refundAmount == null ? '' : String(current.refundAmount));
    setNote(current.adminNote ?? '');
  }, [selectedId, tickets]);

  const save = async () => {
    if (!current || !functions) return;
    if (note.trim().length < 3) { setError('Resolution note must contain at least 3 characters.'); return; }
    const amount = refundAmount.trim() === '' ? null : Number(refundAmount);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0 || amount > 100000)) { setError('Enter a valid refund amount.'); return; }
    if (refundStatus === 'approved' && amount === null) { setError('Enter the approved refund amount.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const call = httpsCallable(functions, 'updateSupportTicketAdmin');
      await call({ ticketId: current.id, status, refundStatus, refundAmount: amount, adminNote: note.trim() });
      setNotice('Support ticket updated and audit logged.');
      await load();
    } catch (e) { setError(e instanceof Error ? e.message : 'Ticket update failed.'); }
    finally { setSaving(false); }
  };

  const openCount = tickets.filter(t => t.status === 'open' || t.status === 'investigating').length;
  const refundCount = tickets.filter(t => t.refundStatus === 'under_review' || t.refundStatus === 'approved').length;
  return <section className="approval-workspace">
    <div className="approval-heading"><div><p className="eyebrow">CUSTOMER CARE</p><h2>Support & refund review</h2><p>Review ride complaints and record refund decisions.</p></div><button className="text-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="approval-stats"><article><small>Total tickets · latest 200</small><strong>{tickets.length}</strong></article><article><small>Open / investigating</small><strong>{openCount}</strong></article><article><small>Refund reviews</small><strong>{refundCount}</strong></article></div>
    {error && <p className="error-message">{error}</p>}{notice && <p className="success-message">{notice}</p>}
    <div className="approval-layout">
      <div className="panel application-list"><div className="panel-head"><div><h3>Customer tickets</h3><p>Newest first</p></div><span className="pending-chip"><AlertCircle size={13}/> Support</span></div>
        <div className="application-items">{tickets.map(t=><button key={t.id} className={selectedId===t.id?'application-item active':'application-item'} onClick={()=>setSelectedId(t.id)}>
          <span className="applicant-avatar"><AlertCircle size={17}/></span><span className="applicant-copy"><b>{t.category.replaceAll('_',' ')}</b><small>Ride {t.rideId}</small><small>{t.status} · {t.refundStatus}</small></span><span className="item-chevron">›</span>
        </button>)}{loading&&<p className="empty">Loading tickets…</p>}{!loading&&tickets.length===0&&<p className="empty">No support tickets yet.</p>}</div>
      </div>
      {current ? <div className="panel application-detail">
        <div className="panel-head"><div><h3>Ticket details</h3><p>{current.id}</p></div><span className="status amber">{current.status}</span></div>
        <div className="detail-grid"><div><small>Ride ID</small><b>{current.rideId}</b></div><div><small>Customer UID</small><b>{current.customerUid}</b></div><div><small>Driver UID</small><b>{current.driverUid ?? 'Not assigned'}</b></div><div><small>Submitted</small><b>{current.createdAt ? new Date(current.createdAt).toLocaleString() : '—'}</b></div></div>
        <div className="support-description"><b>Customer complaint</b><p>{current.description}</p></div>
        <label className="review-note">Ticket status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="open">Open</option><option value="investigating">Investigating</option><option value="resolved">Resolved</option><option value="rejected">Rejected</option></select></label>
        <label className="review-note">Refund review status<select value={refundStatus} onChange={e=>setRefundStatus(e.target.value)}><option value="not_requested">Not requested</option><option value="under_review">Under review</option><option value="approved">Approved (record decision)</option><option value="declined">Declined</option><option value="processed">Processed (manual confirmation)</option></select></label>
        <label className="review-note">Refund amount (₹)<input inputMode="decimal" value={refundAmount} onChange={e=>setRefundAmount(e.target.value)} placeholder="Enter amount if applicable"/></label>
        <label className="review-note">Admin resolution / action note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} placeholder="Record what was checked and the decision."/></label>
        <div className="review-warning"><ShieldCheck size={16}/><span>Recording a refund decision does not transfer money. Actual refund/payment processing must be completed and verified through the payment provider or finance workflow.</span></div>
        <div className="review-actions"><button className="approve-action" disabled={saving} onClick={()=>void save()}><CheckCircle2 size={15}/>{saving?'Saving…':'Save decision'}</button></div>
      </div> : <div className="panel empty-detail">Select a ticket to review.</div>}
    </div>
  </section>;
}
