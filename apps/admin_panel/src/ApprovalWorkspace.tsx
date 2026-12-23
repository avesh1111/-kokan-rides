import { useMemo, useState } from 'react';
import { CheckCircle2, Clock3, FileImage, FileText, Search, ShieldAlert, UserRound, XCircle } from 'lucide-react';

type Application = {
  id: string; name: string; phone: string; category: string; vehicle: string;
  submitted: string; documents: string[];
};

const sampleApplications: Application[] = [
  { id: 'DEMO-001', name: 'Rahul Patil', phone: '+91 98XXXXXX21', category: 'Bike', vehicle: 'MH-08-AB-1234', submitted: 'Today, 10:25 AM', documents: ['Aadhaar', 'Driving Licence', 'Vehicle RC', 'Vehicle Photo'] },
  { id: 'DEMO-002', name: 'Sameer Khan', phone: '+91 97XXXXXX45', category: 'Auto', vehicle: 'MH-06-CD-5678', submitted: 'Today, 09:40 AM', documents: ['Aadhaar', 'Driving Licence', 'Vehicle RC', 'Vehicle Photo'] },
  { id: 'DEMO-003', name: 'Nilesh Sawant', phone: '+91 99XXXXXX87', category: 'Taxi', vehicle: 'MH-07-EF-9012', submitted: 'Yesterday, 06:15 PM', documents: ['Aadhaar', 'Driving Licence', 'Vehicle RC', 'Vehicle Photo'] }
];

export default function ApprovalWorkspace() {
  const [items, setItems] = useState(sampleApplications);
  const [selected, setSelected] = useState(sampleApplications[0].id);
  const [filter, setFilter] = useState('Pending');
  const [query, setQuery] = useState('');
  const [reason, setReason] = useState('');
  const current = items.find(item => item.id === selected) ?? items[0];
  const visible = useMemo(() => items.filter(item =>
    (item.name + item.id + item.vehicle + item.category).toLowerCase().includes(query.toLowerCase())
  ), [items, query]);

  const markDemo = (status: 'Approved' | 'Rejected') => {
    if (!current) return;
    setItems(old => old.filter(item => item.id !== current.id));
    setReason('');
    window.alert(`${current.name}: ${status} preview only. No server request was sent.`);
  };

  return <section className="approval-workspace">
    <div className="approval-heading">
      <div><p className="eyebrow">DRIVER OPERATIONS</p><h2>Driver verification</h2><p>Review identity and vehicle documents before enabling a driver.</p></div>
      <span className="preview-label"><ShieldAlert size={14}/> PREVIEW DATA · NOT LIVE</span>
    </div>
    <div className="approval-stats">
      <article><small>Pending review</small><strong>{items.length.toString().padStart(2, '0')}</strong></article>
      <article><small>Documents required</small><strong>04</strong></article>
      <article><small>Approval rule</small><strong>Admin only</strong></article>
    </div>
    <div className="approval-layout">
      <div className="panel application-list">
        <div className="panel-head"><div><h3>Applications</h3><p>Illustrative records for layout preview</p></div><span className="pending-chip"><Clock3 size={13}/> Pending</span></div>
        <label className="approval-search"><Search size={15}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, vehicle or ID"/></label>
        <div className="application-items">{visible.map(item => <button key={item.id} className={selected === item.id ? 'application-item active' : 'application-item'} onClick={() => setSelected(item.id)}>
          <span className="applicant-avatar"><UserRound size={18}/></span><span className="applicant-copy"><b>{item.name}</b><small>{item.category} · {item.vehicle}</small><small>{item.id}</small></span><span className="item-chevron">›</span>
        </button>)}{visible.length === 0 && <p className="empty">No applications match this search.</p>}</div>
      </div>
      {current ? <div className="panel application-detail">
        <div className="panel-head"><div><h3>Application details</h3><p>{current.id} · Submitted {current.submitted}</p></div><span className="pending-chip"><Clock3 size={13}/> Pending</span></div>
        <div className="driver-summary"><span className="large-avatar"><UserRound size={25}/></span><div><h3>{current.name}</h3><p>{current.phone}</p></div></div>
        <div className="detail-grid"><div><small>Vehicle category</small><b>{current.category}</b></div><div><small>Registration number</small><b>{current.vehicle}</b></div></div>
        <div className="document-heading"><h3>Required documents</h3><small>4 expected · files not connected</small></div>
        <div className="document-list">{current.documents.map((doc, i) => <div className="document-row" key={doc}><span className="doc-icon">{i === 3 ? <FileImage size={17}/> : <FileText size={17}/>}</span><span><b>{doc}</b><small>Upload preview unavailable</small></span><span className="doc-status">Not loaded</span></div>)}</div>
        <label className="review-note">Review note (optional)<textarea value={reason} onChange={e => setReason(e.target.value)} placeholder="Add a reason or internal note"/></label>
        <div className="review-warning"><ShieldAlert size={16}/><span>Preview only. Approval actions are not connected to Firebase. Verify every original document before any real decision.</span></div>
        <div className="review-actions"><button className="reject-action" onClick={() => markDemo('Rejected')}><XCircle size={16}/> Reject preview</button><button className="approve-action" onClick={() => markDemo('Approved')}><CheckCircle2 size={16}/> Approve preview</button></div>
      </div> : <div className="panel empty-detail">No pending preview applications remain.</div>}
    </div>
  </section>;
}
