import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { BellRing, RefreshCw, Send, Users } from 'lucide-react';
import { functions } from './firebase';

type Announcement = { id:string; title:string; body:string; audience:string; recipientCount:number; createdAt:number|null; delivery:string };
export default function NotificationWorkspace() {
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [audience,setAudience]=useState('all');
  const [rows,setRows]=useState<Announcement[]>([]);
  const [loading,setLoading]=useState(false);
  const [sending,setSending]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const load=useCallback(async()=>{
    if(!functions)return;
    setLoading(true);setError('');
    try{const call=httpsCallable<void,{announcements:Announcement[]}>(functions,'listAdminAnnouncements');const result=await call();setRows(result.data.announcements);}
    catch(e){setError(e instanceof Error?e.message:'Announcement history could not be loaded.');}
    finally{setLoading(false);}
  },[]);
  useEffect(()=>{void load();},[load]);
  const send=async()=>{
    if(!functions)return;
    if(title.trim().length<3||body.trim().length<5){setError('Enter a title and a message before sending.');return;}
    if(!window.confirm('Send this announcement to the selected audience? This action cannot be recalled.'))return;
    setSending(true);setError('');setNotice('');
    try{
      const call=httpsCallable<{title:string;body:string;audience:string},{sent:number;truncated:boolean}> (functions,'sendAdminAnnouncement');
      const result=await call({title:title.trim(),body:body.trim(),audience});
      setNotice(`Announcement saved for ${result.data.sent} accounts.${result.data.truncated?' First 450 matching accounts only; send remaining groups separately.':''}`);
      setTitle('');setBody('');await load();
    }catch(e){setError(e instanceof Error?e.message:'Announcement could not be sent.');}
    finally{setSending(false);}
  };
  return <section className="approval-workspace">
    <div className="approval-heading"><div><p className="eyebrow">PLATFORM COMMUNICATIONS</p><h2>Notification management</h2><p>Send in-app announcements and service alerts to customer and driver accounts.</p></div><button className="text-button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
    {error&&<p className="error-message">{error}</p>}{notice&&<p className="success-message">{notice}</p>}
    <div className="approval-layout">
      <div className="panel application-detail">
        <div className="panel-head"><div><h3>Compose announcement</h3><p>Messages appear in the recipient's notification centre.</p></div><BellRing size={20}/></div>
        <label className="review-note">Audience<select value={audience} onChange={e=>setAudience(e.target.value)}><option value="all">All customers and drivers</option><option value="drivers">Drivers only</option><option value="customers">Customers only</option></select></label>
        <label className="review-note">Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="e.g. Service update"/></label>
        <label className="review-note">Message<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={1000} rows={5} placeholder="Write a clear announcement or maintenance notice."/></label>
        <div className="review-warning"><Users size={16}/><span>In-app delivery only. Current broadcast processes up to 450 matching accounts per send. No SMS, email or push notification is sent by this tool.</span></div>
        <div className="review-actions"><button className="approve-action" onClick={()=>void send()} disabled={sending||!title.trim()||!body.trim()}><Send size={15}/>{sending?'Sending…':'Send announcement'}</button></div>
      </div>
      <div className="panel application-list"><div className="panel-head"><div><h3>Announcement history</h3><p>Latest 100 broadcasts</p></div></div>
        <div className="application-items">{rows.map(row=><article key={row.id} className="application-item"><span className="applicant-avatar"><BellRing size={16}/></span><span className="applicant-copy"><b>{row.title}</b><small>{row.audience} · {row.recipientCount} recipients</small><small>{row.createdAt?new Date(row.createdAt).toLocaleString():'Date unavailable'} · in-app</small></span></article>)}{loading&&<p className="empty">Loading history…</p>}{!loading&&rows.length===0&&<p className="empty">No announcements sent yet.</p>}</div>
      </div>
    </div>
  </section>;
}
