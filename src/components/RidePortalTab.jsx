import React, { useMemo, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import {
  BadgeCheck, CarFront, Clock3, MapPin, MoonStar, Power, ShieldCheck,
  UserRound, Check, X, AlertTriangle, FileText, History, Navigation,
} from 'lucide-react';
import {
  getRidePortalState, registerPortalDriver, registerPortalDriverLive, setDriverAvailability,
  respondToRide, passengerRespondToRide, createDemoRide, updateRideStatus,
  calculateRideFare,
} from '../lib/ridePortalService';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { formatCurrency, formatDate } from '../utils/formatters';

const statusKey = (value) => String(value || '').trim().toLowerCase().replace(/[^a-z]/g, '');
const isDriverReviewPending = (driver) => !['verified','approved','rejected'].includes(statusKey(driver.verification_status));
const isPermitReviewPending = (permit) => ['pending','pendingreview','submitted'].includes(statusKey(permit.status));

const pill = (value) => {
  const good = ['Verified','Approved','CONFIRMED','COMPLETED','Approved Permit'].includes(value);
  const bad = ['Rejected','Suspended','EXPIRED','CANCELLED_BY_DRIVER','CANCELLED_BY_PASSENGER'].includes(value);
  return <span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${good ? 'bg-emerald-100 text-emerald-800' : bad ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-800'}`}>{value || 'Pending'}</span>;
};

export default function RidePortalTab({ role, onToast }) {
  const [state, setState] = useState(() => getRidePortalState());
  const [driverId, setDriverId] = useState(() => getRidePortalState().drivers[0]?.id || '');
  const [view, setView] = useState(role === 'driver' ? 'driver' : (role === 'police' || role === 'admin') ? 'police' : 'passenger');
  const [registerOpen, setRegisterOpen] = useState(false);
  const [form, setForm] = useState({ driver_name:'', phone:'', address:'', vehicle_number:'', vehicle_type:'Auto Rickshaw', license_number:'', license_valid_until:'', rc_number:'', insurance_valid_until:'' });
  const [rideForm, setRideForm] = useState({ passengerName:'Demo Passenger', passengerPhone:'9000000000', pickup:'KSRTC Bus Stand, Shivamogga', destination:'Gopi Circle, Shivamogga', distanceKm:'2.4' });
  const [permitDate, setPermitDate] = useState('');
  const [permitRemark, setPermitRemark] = useState('');
  const [driverReviewId, setDriverReviewId] = useState('');
  const [driverReviewRemark, setDriverReviewRemark] = useState('');
  const [permitReviewId, setPermitReviewId] = useState('');
  const refresh = () => setState(getRidePortalState());
  const currentDriver = state.drivers.find(d => d.id === driverId) || state.drivers[0];
  const pendingDriverCount = state.drivers.filter(isDriverReviewPending).length;
  const pendingPermitCount = state.permits.filter(isPermitReviewPending).length;
  const incoming = state.rides.filter(r => r.status === 'OFFERED_TO_DRIVER' && (!r.driver_id || r.driver_id === driverId));
  const offeredToPassenger = state.rides.filter(r => r.status === 'DRIVER_ACCEPTED');
  const myRides = state.rides.filter(r => r.driver_id === driverId);
  const history = myRides.filter(r => ['COMPLETED','REJECTED','EXPIRED','CANCELLED_BY_DRIVER','CANCELLED_BY_PASSENGER'].includes(r.status));
  const fare = useMemo(() => {
    try { return calculateRideFare(rideForm.distanceKm); } catch { return null; }
  }, [rideForm.distanceKm]);

  const act = (fn, success) => {
    try { fn(); refresh(); onToast?.({ type:'success', title:success }); }
    catch (error) { onToast?.({ type:'warning', title:'Action blocked', message:error.message }); }
  };

  const submitDriver = async (e) => {
    e.preventDefault();
    const input = {
      ...form,
      photo_name: document.getElementById('driver-photo')?.files?.[0]?.name || '',
      photo_data: await new Promise(resolve => { const file=document.getElementById('driver-photo')?.files?.[0]; if(!file) return resolve(''); const reader=new FileReader(); reader.onload=()=>resolve(String(reader.result||'')); reader.onerror=()=>resolve(''); reader.readAsDataURL(file); }),
      document_names: Array.from(document.querySelectorAll('.driver-doc'))
        .map((el) => el.files?.[0]?.name).filter(Boolean),
    };

    try {
      const normalizedVehicle = input.vehicle_number.trim().toUpperCase();
      if (state.drivers.some((d) => d.vehicle_number?.trim().toUpperCase() === normalizedVehicle)) {
        throw new Error('This auto registration number already exists in the portal.');
      }

      let liveSynced = false;
      if (isSupabaseConfigured && supabase) {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;

        if (sessionData?.session?.user) {
          await registerPortalDriverLive(input);
          liveSynced = true;
        }
      }

      // Maintain the current local UI model for the demo dashboard.
      const registeredDriver = registerPortalDriver(input);
      setDriverId(registeredDriver.id);
      refresh();
      setRegisterOpen(false);
      onToast?.({
        type: 'success',
        title: 'Driver application submitted',
        message: liveSynced
          ? 'Registration saved to Supabase and demo portal. Status: Pending Verification.'
          : 'Demo registration saved locally. Sign in to Supabase to submit a live application.',
      });
      setForm({
        driver_name: '', phone: '', address: '', vehicle_number: '',
        vehicle_type: 'Auto Rickshaw', license_number: '', license_valid_until: '',
        rc_number: '', insurance_valid_until: '',
      });
    } catch (error) {
      onToast?.({ type: 'warning', title: 'Registration failed', message: error.message });
    }
  };

  const decideDriverVerification = (driver, approved) => {
    if (!driverReviewRemark.trim() && !approved) {
      return onToast?.({ type:'warning', title:'Rejection reason required', message:'Add police inspection remarks before rejecting this application.' });
    }
    const next = getRidePortalState();
    const target = next.drivers.find(d => d.id === driver.id);
    if (!target) return;
    target.verification_status = approved ? 'Verified' : 'Rejected';
    target.vehicle_status = approved ? 'Approved' : 'Rejected';
    target.license_status = approved ? 'Verified' : 'Rejected';
    target.police_review_status = approved ? 'Approved' : 'Rejected';
    target.police_remarks = driverReviewRemark.trim() || 'Documents and driver details inspected; approved.';
    target.police_reviewed_at = new Date().toISOString();
    target.police_reviewed_by = 'Demo Traffic Police';
    localStorage.setItem('smg_ps05_ride_portal_v1', JSON.stringify(next));
    // Keep the older driver registry in sync so dashboard counters and permit
    // registry views read the same police decision.
    try {
      const registry = JSON.parse(localStorage.getItem('smg_ps05_drivers_v1') || '[]');
      if (Array.isArray(registry)) {
        const updatedRegistry = registry.map(row =>
          String(row.id) === String(target.id) ||
          String(row.vehicle_number || '').trim().toUpperCase() === String(target.vehicle_number || '').trim().toUpperCase()
            ? { ...row, verification_status: target.verification_status, vehicle_status: target.vehicle_status,
                police_review_status: target.police_review_status, police_remarks: target.police_remarks,
                police_reviewed_at: target.police_reviewed_at, police_reviewed_by: target.police_reviewed_by }
            : row
        );
        localStorage.setItem('smg_ps05_drivers_v1', JSON.stringify(updatedRegistry));
      }
    } catch { /* Ride Portal remains the source of truth in demo mode. */ }
    setDriverReviewId(''); setDriverReviewRemark(''); refresh();
    onToast?.({ type:approved?'success':'warning', title:approved?'Driver verification approved':'Driver verification rejected', message:`${driver.vehicle_number} • ${target.police_remarks}` });
  };

  const applyPermit = () => {
    if (!permitDate) return onToast?.({ type:'warning', title:'Choose permit end date' });
    const next = getRidePortalState();
    next.permits.unshift({ id:`permit-${Date.now()}`, driver_id:driverId, vehicle_number:currentDriver.vehicle_number, requested_until:permitDate, status:'Pending', remarks:'', created_at:new Date().toISOString() });
    currentDriver.night_permit_status = 'Pending';
    localStorage.setItem('smg_ps05_ride_portal_v1', JSON.stringify(next)); refresh();
    onToast?.({ type:'success', title:'Night permit application sent to police' });
  };

  const policePermit = (permit, approved) => {
    if (!permitRemark.trim() && !approved) return onToast?.({ type:'warning', title:'Rejection reason required', message:'Enter police remarks before rejecting a night permit.' });
    const next = getRidePortalState();
    const p = next.permits.find(x => x.id === permit.id);
    p.status = approved ? 'Approved' : 'Rejected'; p.remarks = permitRemark.trim() || 'Driver and permit details inspected; approved.'; p.approved_by = 'Demo Traffic Police'; p.reviewed_at = new Date().toISOString();
    const d = next.drivers.find(x => x.id === permit.driver_id);
    if (d) { d.night_permit_status = p.status; d.night_permit_valid_until = approved ? p.requested_until : null; }
    localStorage.setItem('smg_ps05_ride_portal_v1', JSON.stringify(next));
    try {
      const registry = JSON.parse(localStorage.getItem('smg_ps05_drivers_v1') || '[]');
      if (Array.isArray(registry)) {
        const updatedRegistry = registry.map(row =>
          String(row.id) === String(d?.id) ||
          String(row.vehicle_number || '').trim().toUpperCase() === String(permit.vehicle_number || '').trim().toUpperCase()
            ? { ...row,
                night_permit_status: p.status,
                night_permit_valid_until: approved ? p.requested_until : null,
                permit_status: approved ? 'Active' : 'Revoked',
                night_permit: Boolean(approved),
                permit_valid_until: approved ? p.requested_until : row.permit_valid_until }
            : row
        );
        localStorage.setItem('smg_ps05_drivers_v1', JSON.stringify(updatedRegistry));
      }
    } catch { /* Ride Portal remains the source of truth in demo mode. */ }
    setPermitReviewId(''); setPermitRemark(''); refresh();
  };

  return (
    <section className="space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-navy-900 to-navy-700 p-6 sm:p-8 text-white shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div><p className="text-autoamber-300 text-xs font-bold uppercase tracking-widest">PS-05 • Ride Operations</p><h2 className="text-2xl sm:text-3xl font-extrabold mt-2">Driver & Passenger Portal</h2><p className="text-navy-100 mt-2 text-sm">Registration, ride offers, passenger confirmation, permit requests and ride lifecycle.</p></div>
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>setView('passenger')} className={`rounded-lg px-4 py-2 text-sm font-bold ${view==='passenger'?'bg-autoamber-500 text-navy-900':'bg-white/10 text-white'}`}>Passenger</button>
            <button onClick={()=>setView('driver')} className={`rounded-lg px-4 py-2 text-sm font-bold ${view==='driver'?'bg-autoamber-500 text-navy-900':'bg-white/10 text-white'}`}>Driver</button>
            {(role==='police'||role==='admin')&&<button onClick={()=>setView('police')} className={`rounded-lg px-4 py-2 text-sm font-bold ${view==='police'?'bg-autoamber-500 text-navy-900':'bg-white/10 text-white'}`}>Police Review {pendingDriverCount+pendingPermitCount>0&&<span className="ml-1 rounded-full bg-rose-500 text-white px-2">{pendingDriverCount+pendingPermitCount}</span>}</button>}
          </div>
        </div>
      </div>

      {view==='passenger' && <div className="grid lg:grid-cols-[1fr_1fr] gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-card">
          <h3 className="text-lg font-bold flex items-center gap-2"><Navigation className="w-5 h-5 text-autoamber-600"/> Request a prepaid auto</h3>
          <p className="text-sm text-slate-500 mt-1">Demo distance entry; production will calculate route distance from map/GPS service.</p>
          <form className="mt-5 space-y-3" onSubmit={e=>{e.preventDefault();act(()=>createDemoRide({...rideForm,distanceKm:Number(rideForm.distanceKm)}),'Ride request created');}}>
            <label className="block text-sm font-semibold">Passenger name<input required className="field mt-1" value={rideForm.passengerName} onChange={e=>setRideForm({...rideForm,passengerName:e.target.value})}/></label>
            <label className="block text-sm font-semibold">Mobile number<input required pattern="[0-9+ ]{10,15}" className="field mt-1" value={rideForm.passengerPhone} onChange={e=>setRideForm({...rideForm,passengerPhone:e.target.value})}/></label>
            <label className="block text-sm font-semibold">Pickup location<input required className="field mt-1" value={rideForm.pickup} onChange={e=>setRideForm({...rideForm,pickup:e.target.value})}/></label>
            <label className="block text-sm font-semibold">Destination<input required className="field mt-1" value={rideForm.destination} onChange={e=>setRideForm({...rideForm,destination:e.target.value})}/></label>
            <label className="block text-sm font-semibold">Trip distance (km)<input required type="number" min="0.1" max="10" step="0.1" className="field mt-1" value={rideForm.distanceKm} onChange={e=>setRideForm({...rideForm,distanceKm:e.target.value})}/></label>
            {fare&&<div className="rounded-xl bg-slate-50 border p-4 text-sm"><div className="flex justify-between"><span>{fare.farePeriod} base ({fare.includedKm} km)</span><b>{formatCurrency(fare.baseFare)}</b></div><div className="flex justify-between mt-1"><span>Additional {fare.extraKm} km</span><b>{formatCurrency(fare.extraFare)}</b></div><div className="border-t mt-3 pt-3 flex justify-between font-extrabold text-lg"><span>Estimated fare</span><span>{formatCurrency(fare.totalFare)}</span></div></div>}
            <button className="btn-primary w-full" type="submit">Find nearby verified autos</button>
          </form>
        </div>
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border p-6 shadow-card"><h3 className="font-bold">Driver offers awaiting your decision</h3>{offeredToPassenger.length===0?<p className="text-sm text-slate-500 py-5">No driver has accepted yet. Demo requests appear in the driver portal.</p>:offeredToPassenger.map(r=><div key={r.id} className="mt-4 rounded-xl border p-4"><div className="flex justify-between gap-2"><b>{r.driver_snapshot?.driver_name}</b>{pill(r.status)}</div><p className="text-sm text-slate-600 mt-2">{r.driver_snapshot?.vehicle_number} • {r.driver_snapshot?.vehicle_type}</p><p className="text-sm mt-1"><ShieldCheck className="inline w-4 h-4 text-emerald-600"/> Verified driver & approved vehicle</p><p className="text-sm mt-2">{r.pickup} → {r.destination} • {r.distance_km} km • {formatCurrency(r.fare.totalFare)}</p><div className="flex gap-2 mt-4"><button className="btn-primary" onClick={()=>act(()=>passengerRespondToRide(r.id,true),'Ride confirmed')}>Confirm ride</button><button className="btn-secondary" onClick={()=>act(()=>passengerRespondToRide(r.id,false),'Offer rejected')}>Reject</button></div></div>)}</div>
          <div className="bg-white rounded-2xl border p-6 shadow-card"><h3 className="font-bold">Your recent requests</h3>{state.rides.slice(0,5).map(r=><div key={r.id} className="flex justify-between items-center border-b last:border-0 py-3 text-sm"><span>{r.pickup} → {r.destination}</span>{pill(r.status)}</div>)}</div>
        </div>
      </div>}

      {view==='driver' && <div className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center"><div><h3 className="text-xl font-bold">Auto Driver Dashboard</h3><p className="text-sm text-slate-500">Your saved profile and approval status stay available in this browser. Register a new driver for police verification.</p></div><button className="btn-primary" onClick={()=>setRegisterOpen(!registerOpen)}>{registerOpen?'Close registration':'Register as driver'}</button></div>
        {registerOpen&&<form onSubmit={submitDriver} className="bg-white border rounded-2xl p-6 grid md:grid-cols-2 gap-4 shadow-card"><h3 className="md:col-span-2 text-lg font-bold">Driver and vehicle registration</h3>
          {Object.entries({driver_name:'Full name',phone:'Mobile number',address:'Residential address',vehicle_number:'Auto registration number',license_number:'Driving license number',rc_number:'RC number'}).map(([key,label])=><label key={key} className="text-sm font-semibold">{label}<input required className="field mt-1" value={form[key]} onChange={e=>setForm({...form,[key]:e.target.value})}/></label>)}
          <label className="text-sm font-semibold">Vehicle type<select className="field mt-1" value={form.vehicle_type} onChange={e=>setForm({...form,vehicle_type:e.target.value})}><option>Auto Rickshaw</option><option>Electric Auto</option><option>Other permitted auto</option></select></label>
          {['license_valid_until','insurance_valid_until'].map(k=><label key={k} className="text-sm font-semibold">{k.replaceAll('_',' ')}<input required type="date" className="field mt-1" value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}
          <label className="text-sm font-semibold">Driver photograph<input id="driver-photo" type="file" accept="image/*" className="field mt-1"/></label>
          {['Driving license','RC document','Insurance'].map(n=><label key={n} className="text-sm font-semibold">{n} upload<input className="field driver-doc mt-1" type="file" accept="image/*,.pdf"/></label>)}
          <p className="md:col-span-2 text-xs text-amber-700 bg-amber-50 p-3 rounded-lg">Demo stores selected file names only, not document bytes. Real secure storage upload must be configured in Supabase Storage.</p><button className="btn-primary md:col-span-2" type="submit">Submit for police verification</button>
        </form>}
        <div className="grid md:grid-cols-3 gap-4"><div className="bg-white rounded-xl border p-5"><p className="text-xs uppercase font-bold text-slate-500">Verification</p><div className="mt-2">{pill(currentDriver?.verification_status)}</div></div><div className="bg-white rounded-xl border p-5"><p className="text-xs uppercase font-bold text-slate-500">Vehicle approval</p><div className="mt-2">{pill(currentDriver?.vehicle_status)}</div></div><div className="bg-white rounded-xl border p-5"><p className="text-xs uppercase font-bold text-slate-500">Night permit</p><div className="mt-2">{pill(currentDriver?.night_permit_status)}</div></div></div>
        <div className="bg-white border rounded-2xl p-6 shadow-card"><div className="flex flex-col sm:flex-row justify-between gap-4"><div className="flex gap-4">{currentDriver?.photo_data&&<img src={currentDriver.photo_data} alt="Driver profile" className="h-20 w-20 rounded-full object-cover border-2 border-slate-200"/>}<div><h3 className="text-lg font-bold flex items-center gap-2"><CarFront className="w-5 h-5"/>{currentDriver?.driver_name}</h3><p className="text-sm text-slate-500 mt-1">{currentDriver?.vehicle_number} • {currentDriver?.vehicle_type}</p><p className="text-sm mt-2">DL: {currentDriver?.license_number} • valid until {formatDate(currentDriver?.license_valid_until)}</p><p className="text-sm">RC: {currentDriver?.rc_number} • Insurance: {formatDate(currentDriver?.insurance_valid_until)}</p><p className="text-sm">Police remarks: {currentDriver?.police_remarks||'No remarks yet'}</p></div></div><div className="flex items-center gap-3"><select className="field" value={driverId} onChange={e=>setDriverId(e.target.value)}>{state.drivers.map(d=><option key={d.id} value={d.id}>{d.driver_name} / {d.vehicle_number}</option>)}</select><button className={`rounded-lg px-4 py-3 text-sm font-bold ${currentDriver?.online?'bg-rose-100 text-rose-700':'bg-emerald-100 text-emerald-800'}`} onClick={()=>act(()=>setDriverAvailability(driverId,!currentDriver?.online),currentDriver?.online?'Driver offline':'Driver online')}><Power className="inline w-4 h-4 mr-1"/>{currentDriver?.online?'Go offline':'Go online'}</button></div></div></div>
        <div className="grid lg:grid-cols-2 gap-6"><div className="bg-white border rounded-2xl p-6 shadow-card"><h3 className="font-bold flex items-center gap-2"><Clock3 className="w-5 h-5 text-autoamber-600"/> Incoming ride requests</h3>{incoming.length===0?<p className="text-sm text-slate-500 py-5">No incoming requests at the moment.</p>:incoming.map(r=><div key={r.id} className="border rounded-xl p-4 mt-4"><div className="flex justify-between"><b>{r.passenger_name}</b>{pill(r.status)}</div><p className="text-sm mt-2"><MapPin className="inline w-4 h-4"/>{r.pickup} → {r.destination}</p><p className="text-sm text-slate-600 mt-1">{r.distance_km} km • {formatCurrency(r.fare.totalFare)} • expires {new Date(r.expires_at).toLocaleTimeString()}</p><div className="flex gap-2 mt-3"><button className="btn-primary" onClick={()=>act(()=>respondToRide(r.id,driverId,true),'Driver accepted; passenger confirmation required')}>Accept</button><button className="btn-secondary" onClick={()=>act(()=>respondToRide(r.id,driverId,false),'Request rejected')}>Reject</button></div></div>)}</div>
          <div className="bg-white border rounded-2xl p-6 shadow-card"><h3 className="font-bold flex items-center gap-2"><History className="w-5 h-5"/> Ride lifecycle & history</h3>{myRides.length===0?<p className="text-sm text-slate-500 py-5">No rides assigned yet.</p>:myRides.map(r=><div key={r.id} className="border rounded-xl p-4 mt-3"><div className="flex justify-between"><b>{r.passenger_name}</b>{pill(r.status)}</div><p className="text-sm mt-1">{r.pickup} → {r.destination} • {formatCurrency(r.fare.totalFare)}</p>{r.status==='CONFIRMED'&&<button className="btn-secondary mt-3" onClick={()=>act(()=>updateRideStatus(r.id,'DRIVER_ARRIVING'),'Driver marked arriving')}>Mark arriving</button>}{r.status==='DRIVER_ARRIVING'&&<button className="btn-secondary mt-3" onClick={()=>act(()=>updateRideStatus(r.id,'IN_PROGRESS'),'Ride started')}>Start ride</button>}{r.status==='IN_PROGRESS'&&<button className="btn-primary mt-3" onClick={()=>act(()=>updateRideStatus(r.id,'COMPLETED'),'Ride completed')}>Complete ride</button>}</div>)}</div></div>
        <div className="bg-white border rounded-2xl p-6 shadow-card"><h3 className="font-bold flex items-center gap-2"><MoonStar className="w-5 h-5 text-autoamber-600"/> Night-duty authorization</h3><p className="text-sm mt-2">Night rides after 10 PM require a valid police-approved permit.</p><div className="flex flex-wrap items-end gap-3 mt-4"><label className="text-sm font-semibold">Requested validity until<input type="date" className="field mt-1" value={permitDate} onChange={e=>setPermitDate(e.target.value)}/></label><button className="btn-primary" onClick={applyPermit}>Apply for night permit</button></div><p className="text-sm mt-3">Current permit status: {currentDriver?.night_permit_status} • Valid until {formatDate(currentDriver?.night_permit_valid_until)}</p>{state.permits.filter(p=>p.driver_id===driverId).map(p=><div key={p.id} className="border-t mt-3 pt-3 text-sm">{p.vehicle_number} requested until {formatDate(p.requested_until)} — {pill(p.status)}</div>)}</div>
      </div>}

      {view==='police' && <div className="space-y-4"><div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-amber-900 font-semibold">🔔 Police alerts: {pendingDriverCount} new driver verification request(s) and {pendingPermitCount} night permit request(s) awaiting review.</div><div className="grid grid-cols-1 gap-6"><div className="bg-white border-2 border-blue-200 rounded-2xl p-6 shadow-card"><div className="flex items-center justify-between gap-3"><h3 className="font-bold flex items-center gap-2 text-blue-900"><ShieldCheck className="w-5 h-5"/> NEW DRIVER VERIFICATION</h3><span className="rounded-full bg-blue-100 text-blue-800 px-3 py-1 text-xs font-bold">{pendingDriverCount} awaiting review</span></div><p className="text-sm text-slate-500 mt-1">Separate queue: inspect submitted profile and documents, then approve or reject driver registration.</p>{state.drivers.filter(isDriverReviewPending).map(d=><div key={d.id} className="border rounded-xl p-4 mt-3"><div className="flex justify-between"><b>{d.driver_name}</b>{pill(d.verification_status)}</div><p className="text-sm mt-1">{d.phone} • {d.vehicle_number} • {d.vehicle_type}</p><p className="text-sm mt-1">Address: {d.address||'Not provided'} • DL: {d.license_number||'—'} (valid until {formatDate(d.license_valid_until)})</p><p className="text-sm mt-1">RC: {d.rc_number||'—'} • Insurance valid until {formatDate(d.insurance_valid_until)}</p><p className="text-xs text-slate-500 mt-2">Photo: {d.photo_name||'Not uploaded'} • Documents: {(d.document_names||[]).join(', ')||'No document filenames saved'}</p>{d.photo_data&&<img src={d.photo_data} alt={`${d.driver_name} profile`} className="mt-3 h-24 w-24 rounded-full object-cover border-2 border-slate-200"/>}<button className="btn-primary mt-3" onClick={()=>{setDriverReviewId(d.id);setDriverReviewRemark(d.police_remarks||'');}}>Inspect application</button>{driverReviewId===d.id&&<div className="mt-4 rounded-xl bg-slate-50 border p-4"><h4 className="font-bold">Police inspection remarks</h4><p className="text-xs text-slate-500 mt-1">Review the submitted details and document filenames before deciding. Demo mode does not store actual uploaded file bytes.</p><textarea required className="field mt-3" placeholder="Record inspection findings / reason" value={driverReviewRemark} onChange={e=>setDriverReviewRemark(e.target.value)}/><div className="flex flex-wrap gap-2 mt-3"><button className="btn-primary" onClick={()=>decideDriverVerification(d,true)}>Approve verification</button><button className="btn-secondary" onClick={()=>decideDriverVerification(d,false)}>Reject application</button><button className="btn-secondary" onClick={()=>setDriverReviewId('')}>Cancel</button></div></div>}</div>)}</div><div className="bg-white border-2 border-amber-200 rounded-2xl p-6 shadow-card"><div className="flex items-center justify-between gap-3"><h3 className="font-bold flex items-center gap-2 text-amber-900"><FileText className="w-5 h-5"/> NIGHT-DUTY PERMIT APPROVAL</h3><span className="rounded-full bg-amber-100 text-amber-800 px-3 py-1 text-xs font-bold">{pendingPermitCount} awaiting review</span></div><p className="text-sm text-slate-500 mt-1">Independent permit queue. Review driver verification status and requested validity before approving or rejecting night duty.</p><textarea className="field mt-3" placeholder="Officer remarks (optional)" value={permitRemark} onChange={e=>setPermitRemark(e.target.value)}/>{state.permits.filter(isPermitReviewPending).map(p=><div key={p.id} className="border rounded-xl p-4 mt-3"><b>{p.vehicle_number}</b><p className="text-sm mt-1">Requested until {formatDate(p.requested_until)}</p><p className="text-sm mt-1">Applicant: {state.drivers.find(d=>d.id===p.driver_id)?.driver_name||'Driver record unavailable'} • Verification: {state.drivers.find(d=>d.id===p.driver_id)?.verification_status||'Unknown'}</p><button className="btn-primary mt-3" onClick={()=>setPermitReviewId(permitReviewId===p.id?'':p.id)}>{permitReviewId===p.id?'Hide inspection':'Inspect permit application'}</button>{permitReviewId===p.id&&<div className="mt-3 bg-slate-50 border rounded-xl p-4"><p className="text-sm">Inspect driver verification status and requested permit dates before decision.</p><textarea className="field mt-3" placeholder="Police inspection remarks (required for rejection)" value={permitRemark} onChange={e=>setPermitRemark(e.target.value)}/><div className="flex gap-2 mt-3"><button className="btn-primary" onClick={()=>policePermit(p,true)}>Approve night permit</button><button className="btn-secondary" onClick={()=>policePermit(p,false)}>Reject permit</button></div></div>}</div>)}</div></div></div>}
      <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-2"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5"/> Current ride workflow is browser-local demo state to validate the UI and lifecycle. Supabase persistence, authenticated user ownership, live geo-matching, secure file uploads and realtime notifications require the backend migration and project configuration before production use.</div>
    </section>
  );
}
