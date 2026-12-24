import { useCallback,useEffect,useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { RefreshCw,ShieldCheck } from 'lucide-react';
import { functions } from './firebase';
type Profile={driverUid:string;accountHolderName:string;bankName:string;maskedAccount:string|null;ifsc:string|null;upiId:string|null;preferredMethod:string|null;verificationStatus:string;updatedAt:number|null};
export default function PayoutProfilesWorkspace(){
 const [profiles,setProfiles]=useState<Profile[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const load=useCallback(async()=>{if(!functions)return;setLoading(true);setError('');try{const call=httpsCallable<void,{profiles:Profile[]}>(functions,'listDriverPayoutProfilesAdmin');const r=await call();setProfiles(r.data.profiles);}catch(e){setError(e instanceof Error?e.message:'Could not load payout profiles.');}finally{setLoading(false);}},[]);
 useEffect(()=>{void load();},[load]);
 return <section className="approval-workspace">
  <div className="approval-heading"><div><p className="eyebrow">FINANCE OPERATIONS</p><h2>Driver payout profiles</h2><p>Review payout destinations without exposing full bank account numbers.</p></div><button className="text-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
  {error&&<p className="error-message">{error}</p>}
  <div className="panel rides-panel"><div className="panel-head"><div><h3>Submitted payout details</h3><p>Latest 200 profiles · masked account numbers</p></div><ShieldCheck size={18}/></div>
   <div className="table-wrap"><table><thead><tr><th>DRIVER UID</th><th>ACCOUNT HOLDER</th><th>BANK</th><th>ACCOUNT</th><th>IFSC</th><th>UPI ID</th><th>PREFERRED</th><th>STATUS</th></tr></thead><tbody>
   {profiles.map(p=><tr key={p.driverUid}><td className="ride-id">{p.driverUid}</td><td>{p.accountHolderName}</td><td>{p.bankName||'—'}</td><td>{p.maskedAccount||'—'}</td><td>{p.ifsc||'—'}</td><td>{p.upiId||'—'}</td><td>{p.preferredMethod||'—'}</td><td><span className="status amber">{p.verificationStatus}</span></td></tr>)}
   </tbody></table>{loading&&<div className="empty">Loading payout profiles…</div>}{!loading&&profiles.length===0&&<div className="empty">No payout profiles submitted yet.</div>}</div>
  </div>
  <div className="review-warning"><ShieldCheck size={16}/><span>Admin list deliberately shows only masked bank account numbers. Verification workflow, controlled reveal, bank ownership validation and payout initiation are not implemented.</span></div>
 </section>;
}
