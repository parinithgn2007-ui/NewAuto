import React, { useEffect, useState } from 'react';
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient';
import { getCurrentUserRoles } from '../lib/authService';
import { reviewSecureNightPermit } from '../lib/securePs05Service';
import { ShieldCheck, RefreshCw, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';

export default function SecureEnforcementPanel({ session }) {
  const [roles, setRoles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [permits, setPermits] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setBusy(true); setError(''); setNotice('');
    try {
      if (!isSupabaseConfigured || !supabase) throw new Error('Configure Supabase to use live enforcement tools.');
      if (!session?.user) throw new Error('Sign in with a secure account first.');
      const actualRoles = await getCurrentUserRoles();
      setRoles(actualRoles);
      if (!actualRoles.some(r => ['police','admin'].includes(r))) {
        setDrivers([]); setPermits([]); setVehicles([]); setDocuments([]);
        throw new Error('Live review is restricted to provisioned police/admin accounts. Demo role switching does not grant permissions.');
      }
      const [d, p, v, docs] = await Promise.all([
        supabase.from('driver_profiles').select('id,full_name,mobile,address,license_number,license_valid_until,vehicle_number,vehicle_type,rc_number,insurance_valid_until,verification_status,vehicle_status').in('verification_status',['PENDING','PENDING_VERIFICATION','PENDING_REVIEW']).order('created_at',{ascending:false}).limit(100),
        supabase.from('night_permits').select('id,driver_id,vehicle_number,requested_valid_until,status,created_at').eq('status','PENDING').order('created_at',{ascending:false}).limit(100),
        supabase.from('vehicles').select('id,driver_profile_id,vehicle_number,vehicle_type,rc_number,status,created_at').eq('status','PENDING').order('created_at',{ascending:false}).limit(100),
        supabase.from('driver_documents').select('id,driver_profile_id,vehicle_id,document_type,storage_path,valid_until,status,submitted_at,review_remarks').eq('status','PENDING').order('submitted_at',{ascending:false}).limit(100),
      ]);
      if (d.error) throw d.error;
      if (p.error) throw p.error;
      if (v.error) throw v.error;
      if (docs.error) throw docs.error;
      setDrivers(d.data || []); setPermits(p.data || []); setVehicles(v.data || []); setDocuments(docs.data || []);
    } catch(e) { setError(e.message || 'Unable to load live review queue.'); }
    finally { setBusy(false); }
  };
  useEffect(() => { load(); }, [session?.user?.id]);

  const reviewDriver = async (row, approved) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: rpcError } = await supabase.rpc('ps05_review_driver', {
        p_driver_profile_id: row.id, p_decision: approved ? 'VERIFIED' : 'REJECTED',
        p_remarks: approved ? 'Reviewed in NewAuto secure enforcement panel' : 'Rejected in NewAuto secure enforcement panel',
      });
      if (rpcError) throw rpcError;
      setNotice(`Driver ${row.full_name} / ${row.vehicle_number} ${approved ? 'approved' : 'rejected'} by live PS-05 review.`);
      await load();
    } catch(e) { setError(e.message || 'Driver review failed.'); }
    finally { setBusy(false); }
  };
  const reviewVehicle = async (row, approved) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: rpcError } = await supabase.rpc('ps05_review_vehicle', { p_vehicle_id: row.id, p_decision: approved ? 'APPROVED' : 'REJECTED', p_remarks: approved ? 'Reviewed in NewAuto secure enforcement panel' : 'Rejected in NewAuto secure enforcement panel' });
      if (rpcError) throw rpcError;
      setNotice(`Vehicle ${row.vehicle_number} ${approved ? 'approved' : 'rejected'} by live PS-05 review.`);
      await load();
    } catch(e) { setError(e.message || 'Vehicle review failed.'); }
    finally { setBusy(false); }
  };
  const reviewPermit = async (row, approved) => {
    setBusy(true); setError(''); setNotice('');
    try {
      await reviewSecureNightPermit({permitId:row.id,approved,validUntil:row.requested_valid_until,remarks:approved?'Reviewed in NewAuto secure enforcement panel':'Rejected in NewAuto secure enforcement panel'});
      setNotice(`Night permit for ${row.vehicle_number} ${approved ? 'approved' : 'rejected'} by live PS-05 review.`);
      await load();
    } catch(e) { setError(e.message || 'Permit review failed.'); }
    finally { setBusy(false); }
  };

  const reviewDocument = async (row, approved) => {
    setBusy(true); setError(''); setNotice('');
    try {
      const { error: rpcError } = await supabase.rpc('ps05_review_driver_document', { p_document_id: row.id, p_decision: approved ? 'APPROVED' : 'REJECTED', p_remarks: approved ? 'Reviewed in NewAuto secure enforcement panel' : 'Rejected in NewAuto secure enforcement panel' });
      if (rpcError) throw rpcError;
      setNotice(`Driver document ${row.document_type} ${approved ? 'approved' : 'rejected'} by live PS-05 review.`);
      await load();
    } catch(e) { setError(e.message || 'Document review failed.'); }
    finally { setBusy(false); }
  };
  const openDocument = async (row) => {
    setError('');
    try {
      const { data, error: storageError } = await supabase.storage.from('ps05-driver-documents').createSignedUrl(row.storage_path, 120);
      if (storageError) throw storageError;
      if (!data?.signedUrl) throw new Error('Could not create a temporary private document link.');
      window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    } catch(e) { setError(e.message || 'Unable to open private document.'); }
  };

  return <section className="mx-auto max-w-5xl space-y-5">
    <header className="rounded-2xl bg-navy-900 text-white p-5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3"><ShieldCheck className="h-7 w-7 text-autoamber-400"/><div><h2 className="text-xl font-bold">Secure Police / Admin Review</h2><p className="text-sm text-navy-200">Live Supabase queues • server-side role checks</p></div></div>
      <button onClick={load} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm hover:bg-white/20 disabled:opacity-50"><RefreshCw className={`h-4 w-4 ${busy?'animate-spin':''}`}/> Refresh queue</button>
    </header>
    <div className="rounded-xl border border-autoamber-200 bg-autoamber-50 p-3 text-sm text-autoamber-950">This panel uses real authenticated roles and database RPCs. The Navbar demo role selector is only a local preview and cannot authorize reviews.</div>
    {error && <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 p-3 text-sm text-rose-800 flex gap-2"><AlertCircle className="h-4 w-4 shrink-0"/>{error}</div>}
    {notice && <div role="status" className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">{notice}</div>}
    {roles.some(r=>['police','admin'].includes(r)) && <>
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden"><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Pending driver verification <span className="text-xs font-medium text-slate-500">({drivers.length})</span></h3></div>
        {drivers.length===0?<p className="p-5 text-sm text-slate-500">No pending driver profiles found.</p>:<div className="divide-y">{drivers.map(row=><article key={row.id} className="p-4 space-y-2"><div className="flex flex-wrap justify-between gap-2"><strong>{row.full_name} • {row.vehicle_number || 'Vehicle pending'}</strong><span className="text-xs rounded-full bg-amber-100 px-2 py-1 text-amber-800">{row.verification_status} / {row.vehicle_status}</span></div><p className="text-sm text-slate-600">{row.mobile} • {row.address}</p><p className="text-xs text-slate-500">DL: {row.license_number} (until {row.license_valid_until}) • RC: {row.rc_number} • Insurance: {row.insurance_valid_until}</p><div className="flex gap-2"><button disabled={busy} onClick={()=>reviewDriver(row,true)} className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><CheckCircle2 className="h-4 w-4"/> Approve</button><button disabled={busy} onClick={()=>reviewDriver(row,false)} className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"><XCircle className="h-4 w-4"/> Reject</button></div></article>)}</div>}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden"><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Pending driver document review <span className="text-xs font-medium text-slate-500">({documents.length})</span></h3><p className="text-xs text-slate-500">Private files open through short-lived signed links.</p></div>
        {documents.length===0?<p className="p-5 text-sm text-slate-500">No pending driver documents found.</p>:<div className="divide-y">{documents.map(row=><article key={row.id} className="p-4 flex flex-wrap items-center justify-between gap-3"><div><strong>{row.document_type}</strong><p className="text-sm text-slate-600">Valid until {row.valid_until || 'Not specified'} • Submitted {row.submitted_at || 'date unavailable'}</p><p className="text-xs text-slate-400">Document {row.id} • Driver record {row.driver_profile_id}</p>{row.review_remarks && <p className="text-xs text-slate-500">Previous remarks: {row.review_remarks}</p>}</div><div className="flex flex-wrap gap-2"><button disabled={busy} onClick={()=>openDocument(row)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50">View private file</button><button disabled={busy} onClick={()=>reviewDocument(row,true)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Approve</button><button disabled={busy} onClick={()=>reviewDocument(row,false)} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Reject</button></div></article>)}</div>}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden"><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Pending vehicle approval <span className="text-xs font-medium text-slate-500">({vehicles.length})</span></h3></div>
        {vehicles.length===0?<p className="p-5 text-sm text-slate-500">No pending vehicles found.</p>:<div className="divide-y">{vehicles.map(row=><article key={row.id} className="p-4 flex flex-wrap items-center justify-between gap-3"><div><strong>{row.vehicle_number} • {row.vehicle_type}</strong><p className="text-sm text-slate-600">RC: {row.rc_number} • Vehicle status {row.status}</p><p className="text-xs text-slate-400">Vehicle record {row.id}</p></div><div className="flex gap-2"><button disabled={busy} onClick={()=>reviewVehicle(row,true)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Approve</button><button disabled={busy} onClick={()=>reviewVehicle(row,false)} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Reject</button></div></article>)}</div>}
      </div>
      <div className="rounded-xl border border-slate-200 bg-white shadow-card overflow-hidden"><div className="p-4 border-b bg-slate-50"><h3 className="font-bold text-navy-900">Night permit applications <span className="text-xs font-medium text-slate-500">({permits.length})</span></h3></div>
        {permits.length===0?<p className="p-5 text-sm text-slate-500">No pending night permits found.</p>:<div className="divide-y">{permits.map(row=><article key={row.id} className="p-4 flex flex-wrap items-center justify-between gap-3"><div><strong>{row.vehicle_number}</strong><p className="text-sm text-slate-600">Requested until {row.requested_valid_until} • Status {row.status}</p><p className="text-xs text-slate-400">Application {row.id}</p></div><div className="flex gap-2"><button disabled={busy} onClick={()=>reviewPermit(row,true)} className="rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Approve</button><button disabled={busy} onClick={()=>reviewPermit(row,false)} className="rounded-lg bg-rose-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">Reject</button></div></article>)}</div>}
      </div>
    </>}
  </section>;
}
