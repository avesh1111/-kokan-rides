import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { RefreshCw, Wallet, CheckCircle2, Download } from 'lucide-react';
import { functions } from './firebase';

type DriverSummary = { driverUid:string; rides:number; grossFare:number; driverEarning:number; paid:number; pending:number; disputed:number };
type Earning = { rideId:string; driverUid:string; grossFare:number; commissionPercent:number; platformFee:number; driverGrossEarning:number; paymentMethod:string; paymentStatus:string; payoutStatus:string; payoutReference:string|null; payoutPreparedBy?:string|null; payoutApprovedBy?:string|null; createdAt:number|null };
export default function EarningsWorkspace() {
  const [rows,setRows]=useState<Earning[]>([]);
  const [driverSummaries,setDriverSummaries]=useState<DriverSummary[]>([]);
  const [recordsScanned,setRecordsScanned]=useState(0);
  const [selected,setSelected]=useState('');
  const [payment,setPayment]=useState('pending_confirmation');
  const [payout,setPayout]=useState('not_ready');
  const [reference,setReference]=useState('');
  const [note,setNote]=useState('');
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const load=useCallback(async()=>{
    if(!functions)return;
    setLoading(true);setError('');
    try { const call=httpsCallable<void,{earnings:Earning[]}>(functions,'listDriverEarningsAdmin'); const result=await call(); setRows(result.data.earnings); setSelected(s=>result.data.earnings.some(r=>r.rideId===s)?s:(result.data.earnings[0]?.rideId??'')); const summaryCall=httpsCallable<void,{drivers:DriverSummary[];recordsScanned:number}>(functions,'getDriverSettlementSummaryAdmin'); const summary=await summaryCall(); setDriverSummaries(summary.data.drivers); setRecordsScanned(summary.data.recordsScanned); }
    catch(e){setError(e instanceof Error?e.message:'Earnings could not be loaded.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  const exportSummary=()=>{const header='Driver UID,Rides,Gross fares,Driver earnings,Paid,Pending,Disputed rides';const body=driverSummaries.map(d=>[d.driverUid,d.rides,d.grossFare.toFixed(2),d.driverEarning.toFixed(2),d.paid.toFixed(2),d.pending.toFixed(2),d.disputed].join(','));const blob=new Blob([[header,...body].join('\\n')],{type:'text/csv;charset=utf-8;'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='kokan-rides-driver-settlement-summary.csv';a.click();URL.revokeObjectURL(url);};
  const current=rows.find(r=>r.rideId===selected);
  useEffect(()=>{if(!current)return;setPayment(current.paymentStatus);setPayout(current.payoutStatus);setReference(current.payoutReference??'');setNote('');},[selected,rows]);
  const save=async()=>{
    if(!current||!functions)return;
    if(note.trim().length<3){setError('Add a reconciliation note (minimum 3 characters).');return;}
    setSaving(true);setError('');setNotice('');
    try{const call=httpsCallable(functions,'updateDriverEarningAdmin');await call({rideId:current.rideId,paymentStatus:payment,payoutStatus:payout,payoutReference:reference.trim(),note:note.trim()});setNotice('Earning and payout record updated.');await load();}
    catch(e){setError(e instanceof Error?e.message:'Update failed.');}
    finally{setSaving(false);}
  };
  const gross=rows.reduce((s,r)=>s+r.grossFare,0), driver=rows.reduce((s,r)=>s+r.driverGrossEarning,0), paid=rows.filter(r=>r.payoutStatus==='paid').reduce((s,r)=>s+r.driverGrossEarning,0);
  return <section className="approval-workspace">
    <div className="approval-heading"><div><p className="eyebrow">FINANCE OPERATIONS</p><h2>Driver earnings & payouts</h2><p>Reconcile customer collections and driver settlements.</p></div><button className="text-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    <div className="approval-stats"><article><small>Recorded gross fares · latest 200</small><strong>₹{gross.toFixed(2)}</strong></article><article><small>Driver earnings recorded</small><strong>₹{driver.toFixed(2)}</strong></article><article><small>Marked paid</small><strong>₹{paid.toFixed(2)}</strong></article></div>
    <div className="panel" style={{marginBottom:16,padding:16}}><div className="panel-head"><div><h3>Driver-wise settlement summary</h3><p>Aggregated from latest {recordsScanned} ledger records (maximum 1,000).</p></div><button className="text-button" onClick={exportSummary} disabled={!driverSummaries.length}><Download size={15}/> Export CSV</button></div><div style={{overflowX:'auto'}}><table style={{width:'100%',borderCollapse:'collapse',fontSize:12}}><thead><tr><th align="left">Driver UID</th><th>Rides</th><th>Driver earning</th><th>Paid</th><th>Pending</th><th>Disputed</th></tr></thead><tbody>{driverSummaries.map(d=><tr key={d.driverUid}><td style={{padding:'9px 6px'}}>{d.driverUid}</td><td align="center">{d.rides}</td><td align="right">₹{d.driverEarning.toFixed(2)}</td><td align="right">₹{d.paid.toFixed(2)}</td><td align="right">₹{d.pending.toFixed(2)}</td><td align="center">{d.disputed}</td></tr>)}</tbody></table>{!driverSummaries.length&&<p className="empty">No settlement records found.</p>}</div><p className="review-warning">Summary is limited to the latest 1,000 earning records, not a full-period accounting ledger.</p></div>
    {error&&<p className="error-message">{error}</p>}{notice&&<p className="success-message">{notice}</p>}
    <div className="approval-layout"><div className="panel application-list"><div className="panel-head"><div><h3>Completed ride earnings</h3><p>Newest first</p></div><Wallet size={17}/></div><div className="application-items">
      {rows.map(r=><button key={r.rideId} className={selected===r.rideId?'application-item active':'application-item'} onClick={()=>setSelected(r.rideId)}><span className="applicant-avatar"><Wallet size={17}/></span><span className="applicant-copy"><b>₹{r.driverGrossEarning.toFixed(2)} driver share</b><small>Ride {r.rideId}</small><small>{r.paymentStatus} · {r.payoutStatus}</small></span><span className="item-chevron">›</span></button>)}
      {loading&&<p className="empty">Loading earnings…</p>}{!loading&&rows.length===0&&<p className="empty">No completed ride earning records yet.</p>}
    </div></div>
    {current?<div className="panel application-detail"><div className="panel-head"><div><h3>Settlement record</h3><p>Ride {current.rideId}</p></div><span className="status amber">{current.payoutStatus}</span></div>
      <div className="detail-grid"><div><small>Driver UID</small><b>{current.driverUid}</b></div><div><small>Customer payment method</small><b>{current.paymentMethod.toUpperCase()}</b></div><div><small>Gross fare</small><b>₹{current.grossFare.toFixed(2)}</b></div><div><small>Platform fee ({current.commissionPercent}%)</small><b>₹{current.platformFee.toFixed(2)}</b></div><div><small>Driver earning</small><b>₹{current.driverGrossEarning.toFixed(2)}</b></div><div><small>Recorded at</small><b>{current.createdAt?new Date(current.createdAt).toLocaleString():'—'}</b></div></div>
      <label className="review-note">Customer payment verification<select value={payment} onChange={e=>setPayment(e.target.value)}><option value="pending_confirmation">Pending confirmation</option><option value="confirmed">Confirmed</option><option value="disputed">Disputed</option></select></label>
      <label className="review-note">Driver payout status<select value={payout} onChange={e=>setPayout(e.target.value)}><option value="not_ready">Not ready</option><option value="ready">Ready for payout</option><option value="on_hold">On hold</option><option value="paid">Paid</option></select></label>
      <label className="review-note">Bank / UPI transaction reference<input value={reference} onChange={e=>setReference(e.target.value)} placeholder="Required when marking paid"/></label>
      <label className="review-note">Reconciliation note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={1000} placeholder="Record collection and settlement verification."/></label>
      <div className="review-warning"><CheckCircle2 size={16}/><span>Maker-checker: one admin marks payout Ready; a different admin must record it as Paid with a unique transaction reference. This panel does not transfer money.</span></div>
      <div className="detail-grid"><div><small>Prepared by admin</small><b>{current.payoutPreparedBy??'Not prepared'}</b></div><div><small>Approved / recorded by</small><b>{current.payoutApprovedBy??'Not paid'}</b></div></div>
      <div className="review-actions"><button className="approve-action" disabled={saving} onClick={()=>void save()}>{saving?'Saving…':'Save settlement record'}</button></div>
    </div>:<div className="panel empty-detail">Select an earning record.</div>}</div>
  </section>;
}
