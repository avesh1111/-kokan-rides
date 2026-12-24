import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { Bike, MapPin, RefreshCw, Clock3, ExternalLink, Radio } from 'lucide-react';
import { functions } from './firebase';

type Location={rideId:string;driverUid:string;driverName:string;vehicleNumber:string;category:string;latitude:number;longitude:number;accuracy:number|null;updatedAt:number|null;rideStatus:string;online:boolean};
type Result={generatedAt:number;onlineDrivers:number;locations:Location[]};
function age(value:number|null){if(!value)return 'Time unavailable';const seconds=Math.max(0,Math.floor((Date.now()-value)/1000));return seconds<60?seconds+' sec ago':Math.floor(seconds/60)+' min ago';}
export default function LiveMapWorkspace(){
 const [data,setData]=useState<Result|null>(null);const [loading,setLoading]=useState(false);const [error,setError]=useState('');
 const load=useCallback(async()=>{if(!functions)return;setLoading(true);setError('');try{const call=httpsCallable<void,Result>(functions,'listAdminLiveDriverLocations');const r=await call();setData(r.data);}catch(e){setError(e instanceof Error?e.message:'Driver location feed could not be loaded.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();const timer=window.setInterval(()=>void load(),15000);return()=>window.clearInterval(timer);},[load]);
 return <section className="approval-workspace">
  <div className="approval-heading"><div><p className="eyebrow">LIVE FLEET VISIBILITY</p><h2>Live driver map</h2><p>Recent driver GPS positions linked to active scheduled rides.</p></div><button className="text-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
  {error&&<p className="error-message">{error}</p>}
  <div className="approval-stats"><article><small>Online drivers</small><strong>{data?.onlineDrivers??'—'}</strong></article><article><small>Fresh GPS locations</small><strong>{data?.locations.length??'—'}</strong></article><article><small>Location freshness</small><strong>5 min</strong></article></div>
  <div className="panel application-list"><div className="panel-head"><div><h3>Driver locations</h3><p>{data?.generatedAt?'Feed updated '+new Date(data.generatedAt).toLocaleTimeString():'Waiting for live feed'}</p></div><span className="live-tag"><i/> POLLING</span></div>
   <div className="application-items">{data?.locations.map(item=><article className="application-item" key={item.rideId}><span className="applicant-avatar"><Bike size={17}/></span><span className="applicant-copy"><b>{item.driverName} · {item.category}</b><small>{item.vehicleNumber||'Vehicle not recorded'} · Ride {item.rideId.slice(0,9)}</small><small>{item.rideStatus.replaceAll('_',' ')} · {item.online?'Online':'Presence unavailable'}</small><small><MapPin size={12}/> {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)} · <Clock3 size={12}/> {age(item.updatedAt)}</small></span><a className="text-button" href={'https://www.google.com/maps?q='+item.latitude+','+item.longitude} target="_blank" rel="noreferrer">Map <ExternalLink size={13}/></a></article>)}
   {loading&&!data&&<p className="empty">Loading driver positions…</p>}{!loading&&data?.locations.length===0&&<p className="empty">No recent driver GPS positions for active rides.</p>}</div>
  </div>
  <div className="review-warning"><Radio size={16}/><span>Important: the current driver app sends GPS only during accepted/in-progress scheduled rides, not continuously for every online driver. This screen refreshes every 15 seconds and shows only positions updated within the last five minutes. It does not yet render an embedded map or background tracking.</span></div>
 </section>;
}
