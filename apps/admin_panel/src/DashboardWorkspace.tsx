import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { Activity, Bike, ClipboardList, RefreshCw, Users, Wallet } from 'lucide-react';
import { functions } from './firebase';

type Ride={id:string;pickup:string|null;drop:string|null;category:string;status:string;createdAt:number|null;fare:number|null};
type Dashboard={generatedAt:number;counts:{ridesToday:number;onlineDrivers:number;customers:number;activeRides:number;completedToday:number;platformFeesToday:number};recentRides:Ride[]};
export default function DashboardWorkspace(){
 const [data,setData]=useState<Dashboard|null>(null);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
 const load=useCallback(async()=>{if(!functions)return;setLoading(true);setError('');try{
  const call=httpsCallable<void,Dashboard>(functions,'getAdminLiveDashboard');const result=await call();setData(result.data);
 }catch(e){setError(e instanceof Error?e.message:'Live dashboard data could not be loaded.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),30000);return()=>window.clearInterval(timer);},[load]);
 const cards=data?[{label:'Rides today',value:data.counts.ridesToday.toLocaleString(),icon:<ClipboardList/>},{label:'Online drivers',value:data.counts.onlineDrivers.toLocaleString(),icon:<Bike/>},{label:'Total customers',value:data.counts.customers.toLocaleString(),icon:<Users/>},{label:'Active rides',value:data.counts.activeRides.toLocaleString(),icon:<Activity/>},{label:'Completed today',value:data.counts.completedToday.toLocaleString(),icon:<ClipboardList/>},{label:'Platform fees today',value:'₹'+data.counts.platformFeesToday.toLocaleString('en-IN',{maximumFractionDigits:2}),icon:<Wallet/>}]:[];
 return <><section className="welcome"><div><p className="eyebrow">LIVE FIREBASE OPERATIONS</p><h2>Welcome back, Admin <span>✦</span></h2><p>Live operational snapshot from Kokan Rides backend.</p>{data&&<small>Last updated: {new Date(data.generatedAt).toLocaleString()}</small>}</div><button className="date-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={16}/> {loading?'Refreshing…':'Refresh'}</button></section>
 {error&&<p className="error-message">{error}</p>}
 <section className="stats">{cards.map(card=><article className="stat-card" key={card.label}><div className="stat-top"><span className="stat-icon">{card.icon}</span><span className="trend">LIVE</span></div><small>{card.label}</small><strong>{card.value}</strong></article>)}</section>
 <section className="panel rides-panel"><div className="panel-head"><div><h3>Recent rides today</h3><p>Latest 10 ride records · refreshed every 30 seconds</p></div><span className="live-tag"><i/> FIREBASE</span></div>
 <div className="table-wrap"><table><thead><tr><th>RIDE ID</th><th>PICKUP</th><th>DROP</th><th>TYPE</th><th>FARE</th><th>STATUS</th><th>CREATED</th></tr></thead><tbody>{data?.recentRides.map(ride=><tr key={ride.id}><td className="ride-id">{ride.id.slice(0,10)}</td><td>{ride.pickup??'—'}</td><td>{ride.drop??'—'}</td><td><span className="type-pill">{ride.category||'—'}</span></td><td className="fare">{ride.fare==null?'—':'₹'+ride.fare}</td><td><span className="status blue">{ride.status.replaceAll('_',' ')}</span></td><td>{ride.createdAt?new Date(ride.createdAt).toLocaleTimeString():'—'}</td></tr>)}</tbody></table>
 {!loading&&data?.recentRides.length===0&&<div className="empty">No rides recorded today.</div>}{!data&&loading&&<div className="empty">Loading live operations…</div>}</div></section>
 <p className="workspace-footnote">Metrics are sourced from Firestore. Counts and recent ride lists are capped at 5,000 records per query; platform fees reflect recorded driver-earnings ledger entries, not bank-settled revenue. Live map coordinates and realtime driver movement are not included in this dashboard yet.</p></>;
}
