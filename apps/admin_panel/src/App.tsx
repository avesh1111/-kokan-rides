import { useState } from 'react';
import { signOut } from 'firebase/auth';
import { auth } from './firebase';
import ApprovalWorkspace from './ApprovalWorkspace';
import DriverManagementWorkspace from './DriverManagementWorkspace';
import FareManagementWorkspace from './FareManagementWorkspace';
import VehicleManagementWorkspace from './VehicleManagementWorkspace';
import ScheduledRidesWorkspace from './ScheduledRidesWorkspace';
import SupportWorkspace from './SupportWorkspace';
import EarningsWorkspace from './EarningsWorkspace';
import PayoutProfilesWorkspace from './PayoutProfilesWorkspace';
import DriverPerformanceWorkspace from './DriverPerformanceWorkspace';
import NotificationWorkspace from './NotificationWorkspace';
import CustomerManagementWorkspace from './CustomerManagementWorkspace';
import DashboardWorkspace from './DashboardWorkspace';
import LiveMapWorkspace from './LiveMapWorkspace';
import {
  Activity, Bike, CarFront, CheckCircle2, ChevronDown, CircleHelp,
  ClipboardList, CreditCard, FileCheck2, Gift, Globe2, LayoutDashboard,
  MapPin, Menu, Moon, Search, Settings, ShieldCheck, Users, Wallet,
  Bell, ArrowUpRight, Clock3, X, Zap, LogOut
} from 'lucide-react';

type NavItem = { label: string; icon: typeof LayoutDashboard };
const nav: NavItem[] = [
  { label: 'Dashboard', icon: LayoutDashboard }, { label: 'Live Map', icon: MapPin },
  { label: 'Rides', icon: ClipboardList }, { label: 'Drivers', icon: Bike }, { label: 'Attendance & Performance', icon: Activity },
  { label: 'Customers', icon: Users }, { label: 'Rate Settings', icon: Wallet },
  { label: 'Offers & Promo', icon: Gift }, { label: 'Vehicles', icon: CarFront },
  { label: 'Reports', icon: Activity }, { label: 'Payments', icon: CreditCard }, { label: 'Driver Earnings', icon: Wallet }, { label: 'Payout Profiles', icon: CreditCard },
  { label: 'Approvals', icon: FileCheck2 }, { label: 'Support & Refunds', icon: CircleHelp }, { label: 'Notifications', icon: Bell }, { label: 'Settings', icon: Settings }
];

const rides = [
  { id: 'KR-2048', route: 'Ratnagiri Station → Ganpatipule', category: 'Bike', driver: 'Ramesh Patil', fare: '₹320', status: 'In progress', tone: 'green' },
  { id: 'KR-2047', route: 'Chiplun Bus Stand → Khed', category: 'Auto', driver: 'Sagar More', fare: '₹185', status: 'Searching', tone: 'amber' },
  { id: 'KR-2046', route: 'Alibag Beach → Nagaon', category: 'Car', driver: 'Imtiyaz Shaikh', fare: '₹450', status: 'Completed', tone: 'blue' },
  { id: 'KR-2045', route: 'Malvan Market → Tarkarli', category: 'Taxi', driver: 'Amit Sawant', fare: '₹520', status: 'Completed', tone: 'blue' }
];

function App() {
  const [active, setActive] = useState('Dashboard');
  const [menuOpen, setMenuOpen] = useState(false);
  const [language, setLanguage] = useState('EN');
  const [dark, setDark] = useState(false);
  const [query, setQuery] = useState('');
  const filtered = rides.filter(r => [r.id, r.route, r.category, r.driver].join(' ').toLowerCase().includes(query.toLowerCase()));

  return <div className={dark ? 'app dark' : 'app'}>
    <aside className={menuOpen ? 'sidebar open' : 'sidebar'}>
      <div className="brand"><div className="brand-mark">KR<span>⌖</span></div><div><b>Kokan <em>Rides</em></b><small>ADMIN CONSOLE</small></div><button className="close-menu" onClick={() => setMenuOpen(false)}><X size={18}/></button></div>
      <div className="region-pill"><span className="pulse"/> KONKAN OPERATIONS</div>
      <nav>{nav.map(item => { const Icon = item.icon; return <button key={item.label} className={active === item.label ? 'nav-item selected' : 'nav-item'} onClick={() => { setActive(item.label); setMenuOpen(false); }}><Icon size={18}/><span>{item.label}</span>{item.label === 'Approvals' && <b className="nav-count">8</b>}</button>; })}</nav>
      <div className="sidebar-bottom"><div className="support-icon"><CircleHelp size={18}/></div><div><b>Need help?</b><small>Contact platform support</small></div></div>
    </aside>
    {menuOpen && <button aria-label="Close navigation" className="scrim" onClick={() => setMenuOpen(false)}/>} 
    <main className="main">
      <header className="topbar"><div className="top-left"><button className="icon-button mobile-menu" onClick={() => setMenuOpen(true)}><Menu/></button><div><span className="eyebrow">KONKAN REGION</span><h1>{active}</h1></div></div><div className="top-actions"><label className="search"><Search size={16}/><input placeholder="Search rides, drivers..." value={query} onChange={e => setQuery(e.target.value)}/></label><select aria-label="Language" value={language} onChange={e => setLanguage(e.target.value)}><option>EN</option><option>हिंदी</option><option>मराठी</option></select><button className="icon-button" onClick={() => setDark(!dark)} aria-label="Toggle theme"><Moon size={18}/></button><button className="icon-button notification" aria-label="Notifications"><Bell size={18}/><i/></button><button className="icon-button" aria-label="Sign out" title="Sign out" onClick={() => { if (auth) void signOut(auth); }}><LogOut size={18}/></button><div className="admin-user"><div className="avatar">A</div><div><b>{auth?.currentUser?.email ?? 'Admin'}</b><small>Administrator</small></div><ChevronDown size={15}/></div></div></header>
      {active === 'Live Map' ? <LiveMapWorkspace /> : active === 'Dashboard' ? <DashboardWorkspace /> : active === 'Customers' ? <CustomerManagementWorkspace /> : active === 'Notifications' ? <NotificationWorkspace /> : active === 'Payout Profiles' ? <PayoutProfilesWorkspace /> : active === 'Driver Earnings' ? <EarningsWorkspace /> : active === 'Support & Refunds' ? <SupportWorkspace /> : active === 'Approvals' ? <ApprovalWorkspace /> : active === 'Attendance & Performance' ? <DriverPerformanceWorkspace /> : active === 'Drivers' ? <DriverManagementWorkspace /> : active === 'Rate Settings' ? <FareManagementWorkspace /> : active === 'Vehicles' ? <VehicleManagementWorkspace /> : <>
      <section className="welcome"><div><p className="eyebrow">TUESDAY, 24 DECEMBER 2026</p><h2>Welcome back, Admin <span>✦</span></h2><p>Here’s what’s happening across Kokan Rides today.</p></div><button className="date-button"><Clock3 size={16}/> Today <ChevronDown size={15}/></button></section>
      <section className="stats">
        <Stat icon={<ClipboardList/>} label="Total rides today" value="1,248" change="+12.5%" />
        <Stat icon={<Users/>} label="Online drivers" value="342" change="+8.2%" />
        <Stat icon={<Users/>} label="Total customers" value="5,670" change="+15.3%" />
        <Stat icon={<Wallet/>} label="Platform earnings" value="₹8,42,350" change="+18.7%" />
      </section>
      <section className="content-grid">
        <div className="panel map-panel"><div className="panel-head"><div><h3>Live driver map</h3><p>Konkan service region</p></div><span className="live-tag"><i/> LIVE</span></div><div className="map-art"><div className="coast-label">ARABIAN SEA</div><div className="map-road road-one"/><div className="map-road road-two"/><div className="map-road road-three"/><MapPin className="pin pin-a" fill="currentColor"/><MapPin className="pin pin-b" fill="currentColor"/><MapPin className="pin pin-c" fill="currentColor"/><MapPin className="pin pin-d" fill="currentColor"/><span className="place place-a">Alibag</span><span className="place place-b">Chiplun</span><span className="place place-c">Ratnagiri</span><span className="place place-d">Sindhudurg</span><div className="map-legend"><span><i className="green-dot"/> Online 342</span><span><i className="orange-dot"/> On trip 86</span></div></div></div>
        <div className="panel activity-panel"><div className="panel-head"><div><h3>Operations overview</h3><p>Today's service pulse</p></div><button className="more-button">•••</button></div><div className="pulse-row"><div className="pulse-icon"><Zap size={18}/></div><div><b>Ride completion</b><small>Completed rides today</small></div><strong>94.8%</strong></div><div className="progress"><i style={{width:'94.8%'}}/></div><div className="mini-metrics"><div><small>Pending approvals</small><b>08</b></div><div><small>Open complaints</small><b>03</b></div></div><div className="notice"><ShieldCheck size={18}/><span><b>Platform status: Operational</b><small>All core services reporting normally</small></span><CheckCircle2 size={17}/></div></div>
      </section>
      <section className="panel rides-panel"><div className="panel-head"><div><h3>Recent rides</h3><p>Latest activity from across the region</p></div><button className="text-button" onClick={() => setActive('Rides')}>View all <ArrowUpRight size={15}/></button></div><div className="table-wrap"><table><thead><tr><th>RIDE ID</th><th>ROUTE</th><th>TYPE</th><th>DRIVER</th><th>FARE</th><th>STATUS</th></tr></thead><tbody>{filtered.map(r => <tr key={r.id}><td className="ride-id">{r.id}</td><td>{r.route}</td><td><span className="type-pill">{r.category}</span></td><td>{r.driver}</td><td className="fare">{r.fare}</td><td><span className={'status '+r.tone}>{r.status}</span></td></tr>)}</tbody></table>{filtered.length === 0 && <div className="empty">No matching rides found.</div>}</div></section>
      <footer><span>© 2026 Kokan Rides</span><span>Your Ride, Your Kokan <b>•</b> Secure Admin Workspace</span></footer>
      </>}
    </main>
  </div>;
}

function Stat({icon,label,value,change}:{icon:React.ReactNode;label:string;value:string;change:string}) {
  return <article className="stat-card"><div className="stat-top"><span className="stat-icon">{icon}</span><span className="trend">{change}</span></div><small>{label}</small><strong>{value}</strong></article>;
}
export default App;