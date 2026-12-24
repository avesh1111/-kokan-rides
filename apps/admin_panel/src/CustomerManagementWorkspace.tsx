import { useCallback, useEffect, useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { Ban, RefreshCw, Search, ShieldCheck, UserRound, BadgeCheck, ClipboardList } from 'lucide-react';
import { functions } from './firebase';

type Customer={id:string;phone:string;accountStatus:string;createdAt:number|null;updatedAt:number|null};
type Ride={id:string;category:string;bookingType:string;status:string;createdAt:number|null;scheduledAt:number|null;quotedFare:number|null;finalFare:number|null;paymentStatus:string};
export default function CustomerManagementWorkspace(){
 const [customers,setCustomers]=useState<Customer[]>([]);const [selected,setSelected]=useState('');
 const [query,setQuery]=useState('');const [filter,setFilter]=useState('all');const [reason,setReason]=useState('');
 const [rides,setRides]=useState<Ride[]>([]);const [loading,setLoading]=useState(false);const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');const [notice,setNotice]=useState('');
 const load=useCallback(async()=>{if(!functions)return;setLoading(true);setError('');try{
  const call=httpsCallable<void,{customers:Customer[]}>(functions,'listCustomerManagement');const result=await call();
  setCustomers(result.data.customers);setSelected(s=>result.data.customers.some(x=>x.id===s)?s:(result.data.customers[0]?.id??''));
 }catch(e){setError(e instanceof Error?e.message:'Customer records could not be loaded.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{if(!functions||!selected){setRides([]);return;}let cancelled=false;
  const call=httpsCallable<{customerUid:string},{rides:Ride[]}>(functions,'listCustomerRideHistoryAdmin');
  call({customerUid:selected}).then(r=>{if(!cancelled)setRides(r.data.rides);}).catch(e=>{if(!cancelled)setError(e instanceof Error?e.message:'Ride history could not be loaded.');});
  return()=>{cancelled=true;};
 },[selected]);
 const current=customers.find(c=>c.id===selected);
 const visible=useMemo(()=>customers.filter(c=>(filter==='all'||c.accountStatus===filter)&&[c.id,c.phone].join(' ').toLowerCase().includes(query.toLowerCase())),[customers,filter,query]);
 const changeStatus=async(status:'active'|'suspended')=>{if(!current||!functions)return;if(reason.trim().length<3){setError('Please enter a reason (at least 3 characters).');return;}
  if(!window.confirm(status==='suspended'?'Suspend this customer account?':'Reactivate this customer account?'))return;
  setBusy(true);setError('');setNotice('');try{const call=httpsCallable(functions,'setCustomerAccountStatus');await call({customerUid:current.id,status,reason:reason.trim()});setReason('');setNotice('Customer account status updated and audit logged.');await load();}
  catch(e){setError(e instanceof Error?e.message:'Account status update failed.');}finally{setBusy(false);}
 };
 const active=customers.filter(c=>c.accountStatus==='active').length;const suspended=customers.filter(c=>c.accountStatus==='suspended').length;
 return <section className="approval-workspace">
  <div className="approval-heading"><div><p className="eyebrow">CUSTOMER OPERATIONS</p><h2>Customer management</h2><p>Review customer accounts, ride history and account access.</p></div><button className="text-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
  <div className="approval-stats"><article><small>Loaded customers · max 200</small><strong>{customers.length}</strong></article><article><small>Active accounts</small><strong>{active}</strong></article><article><small>Suspended accounts</small><strong>{suspended}</strong></article></div>
  {error&&<p className="error-message">{error}</p>}{notice&&<p className="success-message">{notice}</p>}
  <div className="approval-layout"><div className="panel application-list"><div className="panel-head"><div><h3>Customer accounts</h3><p>Protected admin records</p></div><span className="pending-chip"><ShieldCheck size={13}/> Admin</span></div>
   <label className="approval-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search phone or account UID"/></label>
   <div className="filter-chips">{['all','active','suspended'].map(v=><button key={v} className={filter===v?'filter-chip active':'filter-chip'} onClick={()=>setFilter(v)}>{v}</button>)}</div>
   <div className="application-items">{visible.map(c=><button key={c.id} className={selected===c.id?'application-item active':'application-item'} onClick={()=>setSelected(c.id)}><span className="applicant-avatar"><UserRound size={18}/></span><span className="applicant-copy"><b>{c.phone||'Phone unavailable'}</b><small>{c.id}</small><small>{c.accountStatus}</small></span><span className="item-chevron">›</span></button>)}{loading&&<p className="empty">Loading customers…</p>}{!loading&&visible.length===0&&<p className="empty">No matching customer accounts.</p>}</div>
  </div>
  {current?<div className="panel application-detail"><div className="panel-head"><div><h3>Customer account</h3><p>UID: {current.id}</p></div><span className={current.accountStatus==='suspended'?'status amber':'status green'}>{current.accountStatus}</span></div>
   <div className="driver-summary"><span className="large-avatar"><UserRound size={25}/></span><div><h3>{current.phone||'Customer'}</h3><p>Customer account</p></div></div>
   <div className="detail-grid"><div><small>Account status</small><b>{current.accountStatus}</b></div><div><small>Created</small><b>{current.createdAt?new Date(current.createdAt).toLocaleString():'—'}</b></div><div><small>Last updated</small><b>{current.updatedAt?new Date(current.updatedAt).toLocaleString():'—'}</b></div></div>
   <div className="document-heading"><h3>Recent ride history</h3><small>Latest 50 rides</small></div>
   <div className="application-items">{rides.map(ride=><article className="application-item" key={ride.id}><span className="applicant-avatar"><ClipboardList size={16}/></span><span className="applicant-copy"><b>{ride.category} · {ride.bookingType}</b><small>{ride.status} · {ride.paymentStatus}</small><small>{ride.createdAt?new Date(ride.createdAt).toLocaleString():'Date unavailable'} · {ride.finalFare??ride.quotedFare??'Fare pending'}</small></span></article>)}{rides.length===0&&<p className="empty">No ride history found.</p>}</div>
   <label className="review-note">Reason for status change<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} placeholder="Reason required for audit trail."/></label>
   <div className="review-actions">{current.accountStatus==='suspended'?<button className="approve-action" disabled={busy} onClick={()=>void changeStatus('active')}><BadgeCheck size={15}/> Reactivate account</button>:<button className="reject-action" disabled={busy} onClick={()=>void changeStatus('suspended')}><Ban size={15}/> Suspend account</button>}</div>
   <div className="review-warning"><ShieldCheck size={16}/><span>Suspension blocks new ride bookings. Existing ride records are retained. Customer access to support is not removed.</span></div>
  </div>:<div className="panel empty-detail">Select a customer account.</div>}</div>
  <p className="workspace-footnote">Only the latest 200 customer accounts and latest 50 rides per customer are loaded. Account status changes are audit logged.</p>
 </section>;
}
