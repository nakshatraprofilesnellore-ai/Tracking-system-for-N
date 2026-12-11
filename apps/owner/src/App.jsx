import React, { useMemo, useState } from 'react';
import { Activity, Bell, CarFront, ChevronDown, CircleDollarSign, ClipboardList, LayoutDashboard, MapPin, Menu, MessageSquare, Package, Settings, ShieldCheck, Users, X } from 'lucide-react';

const nav = [
  ['Overview', LayoutDashboard], ['Live Tracking', MapPin], ['Vehicles', CarFront], ['Drivers', Users],
  ['Deliveries', Package], ['Trips & Reports', Activity], ['Expenses', CircleDollarSign],
  ['Messages', MessageSquare], ['Approvals', ShieldCheck], ['Settings', Settings]
];
const stats = [
  { label: 'Total vehicles', value: '—', note: 'Connect fleet data to begin', icon: CarFront },
  { label: 'Active drivers', value: '—', note: 'No live driver feed yet', icon: Users },
  { label: 'Active trips', value: '—', note: 'Awaiting trip events', icon: Activity },
  { label: 'Pending approvals', value: '—', note: 'Owner review required', icon: ShieldCheck }
];
export default function App() {
  const [active, setActive] = useState('Overview');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [range, setRange] = useState('Today');
  const activeNav = useMemo(() => nav.find(([name]) => name === active), [active]);
  const ActiveIcon = activeNav?.[1] || LayoutDashboard;
  const Sidebar = () => <aside className={mobileOpen ? 'sidebar open' : 'sidebar'}>
    <div className="brand"><div className="brand-mark">TR</div><div><b>TR System</b><small>OWNER CONSOLE</small></div><button className="icon-btn close-menu" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X size={19}/></button></div>
    <div className="workspace-label">WORKSPACE</div>
    <nav>{nav.map(([name, Icon]) => <button key={name} className={active === name ? 'nav-item selected' : 'nav-item'} onClick={() => {setActive(name);setMobileOpen(false)}}><Icon size={18}/><span>{name}</span>{name === 'Approvals' && <i className="nav-dot"/>}</button>)}</nav>
    <div className="sidebar-bottom"><div className="owner-avatar">M</div><div><b>Owner workspace</b><small>Privileged access</small></div><ShieldCheck size={17} className="secure-icon"/></div>
  </aside>;
  return <div className="app-shell"><Sidebar/>{mobileOpen && <button className="scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation"/>}
    <main className="main-area"><header className="topbar"><button className="icon-btn mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open menu"><Menu/></button><div className="breadcrumb">Workspace <span>/</span> {active}</div><div className="top-actions"><span className="system-status"><i/> System setup</span><button className="icon-btn" aria-label="Notifications"><Bell size={19}/></button><div className="profile-chip"><div className="owner-avatar small">M</div><span>Owner</span><ChevronDown size={15}/></div></div></header>
      <section className="page-content"><div className="page-heading"><div><p className="eyebrow">NAKSHATRA PROFILES</p><h1>{active}</h1><p className="subheading">{active === 'Overview' ? 'Your fleet operations at a glance.' : (activeNav?.[0] + ' workspace')}</p></div><button className="primary-btn" onClick={() => setActive('Live Tracking')}><MapPin size={16}/> Open live map</button></div>
      {active === 'Overview' ? <>
        <div className="notice"><div className="notice-icon"><ShieldCheck size={19}/></div><div><b>Owner console foundation is ready</b><p>Live vehicle counts and map positions will appear after the shared backend and driver GPS service are connected. No sample values are presented as real data.</p></div></div>
        <div className="stat-grid">{stats.map(({label,value,note,icon:Icon}) => <article className="stat-card" key={label}><div className="stat-top"><span>{label}</span><Icon size={18}/></div><strong>{value}</strong><small>{note}</small></article>)}</div>
        <div className="content-grid"><section className="panel map-panel"><div className="panel-heading"><div><h2>Fleet live map</h2><p>Vehicle locations and route activity</p></div><span className="soft-tag">Awaiting GPS</span></div><div className="map-placeholder"><div className="map-grid"/><div className="map-center"><MapPin size={23}/><b>Map connection pending</b><span>Live locations will display here when driver devices report GPS.</span></div><div className="map-legend"><i/> Live <i className="amber"/> Stale <i className="gray"/> Offline</div></div></section>
          <section className="panel activity-panel"><div className="panel-heading"><div><h2>Operations activity</h2><p>Recent system events</p></div><button className="text-btn" onClick={() => setActive('Trips & Reports')}>View reports</button></div><div className="empty-state"><div className="empty-icon"><ClipboardList size={22}/></div><b>No activity recorded yet</b><span>Trips, deliveries, approvals and alerts will appear here.</span></div></section></div>
        <section className="panel"><div className="panel-heading"><div><h2>Fleet summary</h2><p>Quick operational status</p></div><select value={range} onChange={e=>setRange(e.target.value)}><option>Today</option><option>7 days</option><option>30 days</option></select></div><div className="table-empty">No {range.toLowerCase()} records available. Connect the backend to load verified fleet data.</div></section>
      </> : <section className="panel module-placeholder"><div className="empty-icon"><ActiveIcon size={24}/></div><h2>{active}</h2><p>This module is scaffolded in the Owner console. Its live records and actions will be connected to the shared backend in the next implementation stage.</p><button className="secondary-btn" onClick={() => setActive('Overview')}>Back to overview</button></section>}
      <footer>TR System <span>•</span> Owner application <span>•</span> Live data is not connected yet</footer></section>
    </main></div>;
}