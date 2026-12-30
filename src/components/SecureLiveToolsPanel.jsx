import React, { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { getCurrentUserRoles } from '../lib/authService';
import {
  verifySecureVehicleQr, issueOrRotateVehicleQr, recordSecureInspection,
  loadSecureInspectionHistory,
} from '../lib/securePs05Service';
import {
  createSecureRideRequest, createSecureRideOffer, respondSecureRideOffer,
  confirmSecureRide, updateSecureRideProgress,
} from '../lib/secureRideService';
import { QrCode, CarFront, ClipboardCheck, RefreshCw, ShieldCheck, AlertCircle } from 'lucide-react';

const card = 'rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden';
const input = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-navy-500';
const btn = 'rounded-lg bg-navy-800 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50';
const secondary = 'rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50';

export default function SecureLiveToolsPanel({ session }) {
  const [roles, setRoles] = useState([]);
  const [qrInput, setQrInput] = useState('');
  const [qrResult, setQrResult] = useState(null);
  const [vehicles, setVehicles] = useState([]);
  const [vehicleId, setVehicleId] = useState('');
  const [issuedToken, setIssuedToken] = useState('');
  const [inspectionResult, setInspectionResult] = useState('PASSED');
  const [violation, setViolation] = useState('');
  const [notes, setNotes] = useState('');
  const [fine, setFine] = useState('0');
  const [history, setHistory] = useState([]);
  const [dispatch, setDispatch] = useState([]);
  const [offers, setOffers] = useState([]);
  const [rides, setRides] = useState([]);
  const [rideForm, setRideForm] = useState({ passengerName:'', passengerPhone:'', pickupLabel:'', destinationLabel:'', distanceKm:'2' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (!isSupabaseConfigured || !supabase) throw new Error('Configure Supabase URL and publishable key first.');
      if (!session?.user) throw new Error('Sign in through Secure Account to use live PS-05 tools.');
      const actualRoles = await getCurrentUserRoles(); setRoles(actualRoles);
      if (actualRoles.some(r=>['police','admin'].includes(r))) {
        const v = await supabase.from('vehicles').select('id,vehicle_number,vehicle_type,rc_number,status,driver_profile_id').order('created_at',{ascending:false}).limit(100);
        if (v.error) throw v.error;
        setVehicles(v.data||[]);
        const h = await loadSecureInspectionHistory();
        setHistory(h);
      } else { setVehicles([]); setHistory([]); }
      if (actualRoles.includes('passenger')) {
        const own = await supabase.from('ride_requests').select('id,pickup_label,destination_label,distance_km,estimated_fare,status,assigned_driver_id,created_at').order('created_at',{ascending:false}).limit(50);
        if (own.error) throw own.error;
        setRides(own.data||[]);
      }
      if (actualRoles.includes('driver')) {
        const profile = await supabase.from('driver_profiles').select('id').eq('user_id',session.user.id).maybeSingle();
        if (profile.error) throw profile.error;
        if (profile.data) {
          const o = await supabase.from('ride_offers').select('id,ride_id,status,offered_at,responded_at').eq('driver_id',profile.data.id).order('offered_at',{ascending:false}).limit(50);
          if (o.error) throw o.error;
          setOffers(o.data||[]);
          const d = await supabase.rpc('ps05_list_available_ride_requests');
          if (d.error) throw d.error;
          setDispatch(d.data||[]);
        } else { setOffers([]); setDispatch([]); }
      }
    } catch(e) { setError(e.message||'Unable to load secure live tools.'); }
    finally { setBusy(false); }
  };
  useEffect(()=>{ load(); },[session?.user?.id]);

  const run = async (fn, success) => {
    setBusy(true); setError(''); setNotice(''); setIssuedToken('');
    try { const result=await fn(); setNotice(success); await load(); return result; }
    catch(e) { setError(e.message||'Action failed.'); }
    finally { setBusy(false); }
  };
  const verify = async () => {
    setBusy(true); setError(''); setQrResult(null);
    try { const data=await verifySecureVehicleQr(qrInput); setQrResult(data); }
    catch(e) { setError(e.message||'QR verification failed.'); }
    finally { setBusy(false); }
  };
  const issue = async () => {
    const result=await run(()=>issueOrRotateVehicleQr(vehicleId),'Secure QR token issued/rotated. Copy and share it with the registered vehicle owner securely.');
    if (typeof result==='string') setIssuedToken(result); else if (result) setIssuedToken(JSON.stringify(result));
  };
  const inspect = () => run(()=>recordSecureInspection({vehicleId,result:inspectionResult,violationType:violation,notes,fineAmount:fine}), 'Inspection record saved through the secure PS-05 RPC.');
  const requestRide = () => run(()=>createSecureRideRequest(rideForm),'Secure ride request created.');
  const sendOffer = (id) => run(()=>createSecureRideOffer(id),'Ride offer submitted to the secure backend.');
  const offerDecision = (id, decision) => run(()=>respondSecureRideOffer(id,decision),'Ride offer response recorded.');
  const confirmRide = (id, yes) => run(()=>confirmSecureRide(id,yes),yes?'Ride confirmed.':'Ride declined and driver released.');
  const progress = (id, status) => run(()=>updateSecureRideProgress(id,status),'Secure ride status updated.');

  return <section className="mx-auto max-w-5xl space-y-5">
    <header className="rounded-2xl bg-navy-900 p-5 text-white flex flex-wrap justify-between items-center gap-3">
      <div className="flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-autoamber-400"/><div><h2 className="text-xl font-bold">Secure PS-05 Live Tools</h2><p className="text-sm text-navy-200">Real Supabase session • database RPC authorization • role-scoped workflows</p></div></div>
      <button onClick={load} disabled={busy} className={btn}><RefreshCw className="inline h-4 w-4 mr-1"/>Refresh live data</button>
    </header>
    <div className="rounded-xl border border-autoamber-200 bg-autoamber-50 p-3 text-sm text-autoamber-950">The demo role switcher is only a preview. These controls use the signed-in account's actual database roles; backend migrations and private Storage policies must be applied for live actions to work.</div>
    {error&&<div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"><AlertCircle className="inline h-4 w-4 mr-2"/>{error}</div>}
    {notice&&<div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</div>}
    <div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900"><QrCode className="inline h-4 w-4 mr-2"/>Secure QR Verification</h3><p className="text-xs text-slate-500">Accepts opaque PS-05 token or URL containing token=…; legacy plate QR remains demo-only.</p></div><div className="p-4 space-y-3"><textarea className={input} rows={2} value={qrInput} onChange={e=>setQrInput(e.target.value)} placeholder="Paste scanned secure QR token or URL"/><button disabled={busy} onClick={verify} className={btn}>Verify token</button>{qrResult&&<div className="rounded-lg bg-slate-50 p-3 text-sm"><strong>{qrResult.qr_valid?'VALID SECURE QR':'NOT VALID / NOT APPROVED'}</strong><p>Plate: {qrResult.vehicle_number||'—'} • Type: {qrResult.vehicle_type||'—'}</p><p>Driver: {qrResult.driver_status||'—'} • Vehicle: {qrResult.vehicle_status||'—'}</p></div>}</div></div>
    {roles.some(r=>['police','admin'].includes(r))&&<>
      <div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Issue / rotate secure vehicle QR</h3><p className="text-xs text-slate-500">Only actual police/admin accounts can issue; raw token is shown once here, DB stores its hash.</p></div><div className="p-4 space-y-3"><select className={input} value={vehicleId} onChange={e=>setVehicleId(e.target.value)}><option value="">Select vehicle record</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.vehicle_number} • {v.vehicle_type} • {v.status}</option>)}</select><button disabled={busy||!vehicleId} onClick={issue} className={btn}>Issue / rotate QR</button>{issuedToken&&<div className="rounded-lg border border-amber-200 bg-amber-50 p-3"><p className="text-xs font-semibold text-amber-900">One-time token result — store securely before leaving this screen</p><code className="break-all text-xs">{issuedToken}</code><button className={secondary+" mt-2 block"} onClick={()=>navigator.clipboard?.writeText(issuedToken)}>Copy token</button></div>}</div></div>
      <div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900"><ClipboardCheck className="inline h-4 w-4 mr-2"/>Record secure police inspection</h3></div><div className="p-4 grid sm:grid-cols-2 gap-3"><select className={input} value={vehicleId} onChange={e=>setVehicleId(e.target.value)}><option value="">Select vehicle</option>{vehicles.map(v=><option key={v.id} value={v.id}>{v.vehicle_number} • {v.status}</option>)}</select><select className={input} value={inspectionResult} onChange={e=>setInspectionResult(e.target.value)}><option value="PASSED">Passed</option><option value="WARNING">Warning</option><option value="VIOLATION">Violation</option></select><input className={input} value={violation} onChange={e=>setViolation(e.target.value)} placeholder="Violation type (required for violation)"/><input className={input} type="number" min="0" value={fine} onChange={e=>setFine(e.target.value)} placeholder="Fine ₹"/><textarea className={input+" sm:col-span-2"} rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Inspection notes"/><button disabled={busy||!vehicleId} onClick={inspect} className={btn+" sm:col-span-2"}>Save secure inspection</button></div></div>
      <div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Secure inspection history ({history.length})</h3></div>{history.length===0?<p className="p-4 text-sm text-slate-500">No live inspection records visible.</p>:<div className="divide-y">{history.map(h=><article key={h.id} className="p-4 text-sm"><strong>{h.inspection_result} • ₹{h.fine_amount}</strong><p className="text-slate-600">Vehicle {h.vehicle_id} • Driver {h.driver_profile_id} • {h.inspected_at}</p>{h.violation_type&&<p>Violation: {h.violation_type}</p>}{h.notes&&<p>{h.notes}</p>}</article>)}</div>}</div>
    </>}
    {roles.includes('passenger')&&<><div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900"><CarFront className="inline h-4 w-4 mr-2"/>Create secure passenger ride</h3><p className="text-xs text-slate-500">Server computes fare and enforces passenger role; labels-only ride supported by current RPC.</p></div><div className="p-4 grid sm:grid-cols-2 gap-3">{[['passengerName','Passenger name'],['passengerPhone','Phone (optional)'],['pickupLabel','Pickup location'],['destinationLabel','Destination'],['distanceKm','Distance in km']].map(([k,label])=><input key={k} className={input} value={rideForm[k]} onChange={e=>setRideForm(f=>({...f,[k]:e.target.value}))} placeholder={label} type={k==='distanceKm'?'number':'text'} min={k==='distanceKm'?'0.01':undefined}/>)}<button disabled={busy} onClick={requestRide} className={btn+" sm:col-span-2"}>Create live ride request</button></div></div><div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">My secure rides ({rides.length})</h3></div>{rides.length===0?<p className="p-4 text-sm text-slate-500">No secure ride requests yet.</p>:<div className="divide-y">{rides.map(r=><article key={r.id} className="p-4 flex flex-wrap justify-between gap-3 text-sm"><div><strong>{r.pickup_label} → {r.destination_label}</strong><p>{r.distance_km} km • ₹{r.estimated_fare} • {r.status}</p><p className="text-xs text-slate-500">{r.id}</p></div>{r.status==='DRIVER_ACCEPTED'&&<div className="flex gap-2"><button disabled={busy} onClick={()=>confirmRide(r.id,true)} className={btn}>Confirm driver</button><button disabled={busy} onClick={()=>confirmRide(r.id,false)} className={secondary}>Decline</button></div>}</article>)}</div>}</div></>}
    {roles.includes('driver')&&<><div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Eligible live dispatch ({dispatch.length})</h3><p className="text-xs text-slate-500">Backend returns dispatch-safe fields only and verifies driver/vehicle/documents.</p></div>{dispatch.length===0?<p className="p-4 text-sm text-slate-500">No available dispatches or driver is not currently eligible.</p>:<div className="divide-y">{dispatch.map(d=><article key={d.ride_id} className="p-4 flex flex-wrap justify-between gap-3 text-sm"><div><strong>{d.pickup_label} → {d.destination_label}</strong><p>{d.distance_km} km • ₹{d.estimated_fare} • expires {d.expires_at}</p><p className="text-xs text-slate-500">{d.ride_id}</p></div><button disabled={busy} onClick={()=>sendOffer(d.ride_id)} className={btn}>Offer to take ride</button></article>)}</div>}</div><div className={card}><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">My ride offers / trips ({offers.length})</h3></div>{offers.length===0?<p className="p-4 text-sm text-slate-500">No live offers yet.</p>:<div className="divide-y">{offers.map(o=><article key={o.id} className="p-4 flex flex-wrap justify-between gap-3 text-sm"><div><strong>Offer {o.status}</strong><p>Ride {o.ride_id} • {o.offered_at}</p><p className="text-xs text-slate-500">{o.id}</p></div><div className="flex flex-wrap gap-2">{o.status==='OFFERED'&&<><button disabled={busy} onClick={()=>offerDecision(o.id,'ACCEPTED')} className={btn}>Accept offer</button><button disabled={busy} onClick={()=>offerDecision(o.id,'REJECTED')} className={secondary}>Reject</button></>}{o.status==='ACCEPTED'&&<><button disabled={busy} onClick={()=>progress(o.ride_id,'DRIVER_ARRIVING')} className={secondary}>Driver arriving</button><button disabled={busy} onClick={()=>progress(o.ride_id,'IN_PROGRESS')} className={secondary}>Start trip</button><button disabled={busy} onClick={()=>progress(o.ride_id,'COMPLETED')} className={btn}>Complete</button><button disabled={busy} onClick={()=>progress(o.ride_id,'CANCELLED_BY_DRIVER')} className={secondary}>Cancel trip</button></>}</div></article>)}</div>}</div></>}
    <p className="text-xs text-slate-500">Secure tools never treat local demo roles as authorization. Missing database grants, migration errors or unconfigured private storage are shown rather than bypassed.</p>
  </section>;
}
