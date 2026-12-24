import { useCallback, useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { BellRing, CalendarClock, RefreshCw, Send, Users } from 'lucide-react';
import { functions } from './firebase';

type Announcement = { id:string; title:string; body:string; audience:string; recipientCount:number; createdAt:number|null; delivery:string; status?:string; scheduledAt?:number|null };
export default function NotificationWorkspace() {
  const [title,setTitle]=useState('');
  const [body,setBody]=useState('');
  const [audience,setAudience]=useState('all');
  const [scheduledAt,setScheduledAt]=useState('');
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
  const templates=[
    {name:'Service maintenance',title:'Planned service maintenance',body:'Kokan Rides services may be temporarily unavailable during scheduled maintenance. Thank you for your patience.'},
    {name:'Safety reminder',title:'Safety reminder',body:'Please follow road safety rules, verify ride details and contact support if you need assistance.'},
    {name:'Service restored',title:'Service is restored',body:'Kokan Rides service is available again. Thank you for your patience.'}
  ];
  const schedule=async()=>{
    if(!functions)return;
    const time=new Date(scheduledAt).getTime();
    if(title.trim().length<3||body.trim().length<5||!Number.isFinite(time)){setError('Enter a title, message and valid scheduled date/time.');return;}
    if(time<Date.now()+60_000){setError('Choose a time at least one minute in the future.');return;}
    if(!window.confirm('Schedule this announcement for the selected audience and time?'))return;
    setSending(true);setError('');setNotice('');
    try{
      const call=httpsCallable(functions,'scheduleAdminAnnouncement');
      await call({title:title.trim(),body:body.trim(),audience,scheduledAt:time});
      setNotice('Announcement scheduled. It will be processed by the backend scheduler.');
      setTitle('');setBody('');setScheduledAt('');await load();
    }catch(e){setError(e instanceof Error?e.message:'Announcement could not be scheduled.');}
    finally{setSending(false);}
  };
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
        <div className="review-note"><b>Quick templates</b><div className="review-actions">{templates.map(t=><button type="button" className="text-button" key={t.name} onClick={()=>{setTitle(t.title);setBody(t.body);}}>{t.name}</button>)}</div></div>
        <label className="review-note">Audience<select value={audience} onChange={e=>setAudience(e.target.value)}><option value="all">All customers and drivers</option><option value="drivers">Drivers only</option><option value="customers">Customers only</option></select></label>
        <label className="review-note">Title<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={90} placeholder="e.g. Service update"/></label>
        <label className="review-note">Message<textarea value={body} onChange={e=>setBody(e.target.value)} maxLength={1000} rows={5} placeholder="Write a clear announcement or maintenance notice."/></label>
        <label className="review-note">Schedule for (optional)<input type="datetime-local" value={scheduledAt} onChange={e=>setScheduledAt(e.target.value)}/></label>
        <div className="review-warning"><Users size={16}/><span>In-app delivery only. Each broadcast processes up to 450 matching accounts. SMS, email and push broadcast are not included. Scheduled broadcasts run every five minutes.</span></div>
        <div className="review-actions"><button className="approve-action" onClick={()=>void (scheduledAt? schedule():send())} disabled={sending||!title.trim()||!body.trim()}>{scheduledAt?<CalendarClock size={15}/>:<Send size={15}/ >}{sending?'Working…':scheduledAt?'Schedule announcement':'Send now'}</button></div>
      </div>
      <div className="panel application-list"><div className="panel-head"><div><h3>Announcement history</h3><p>Latest 100 broadcasts</p></div></div>
        <div className="application-items">{rows.map(row=><article key={row.id} className="application-item"><span className="applicant-avatar"><BellRing size={16}/></span><span className="applicant-copy"><b>{row.title}</b><small>{row.audience} · {row.recipientCount} recipients</small><small>{row.status??'sent'} · {row.scheduledAt ? new Date(row.scheduledAt).toLocaleString() : row.createdAt ? new Date(row.createdAt).toLocaleString() : 'Date unavailable'} · in-app</small></span></article>)}{loading&&<p className="empty">Loading history…</p>}{!loading&&rows.length===0&&<p className="empty">No announcements sent yet.</p>}</div>
      </div>
    </div>
  </section>;
}
