import React, { useState, useEffect } from 'react';
import { LogIn, UserPlus, ShieldCheck, LoaderCircle } from 'lucide-react';
import { signInAccount, signUpAccount, signOutAccount, getCurrentUserRoles } from '../lib/authService';
import { loadMySecureDriverProfile, saveMySecureDriverProfile, uploadMyDriverDocument, registerSecureDriver, applySecureNightPermit } from '../lib/securePs05Service';

/**
 * Standalone auth panel. Integrate into App shell only after the Stage 1 SQL
 * has been applied to a test Supabase project and signup/session behavior verified.
 */
export default function AuthPanel({ session = null, onAuthenticated, onSignedOut }) {
  const [mode, setMode] = useState('signin');
  const [role, setRole] = useState('passenger');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [currentRoles, setCurrentRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(false);
  const [driverProfile, setDriverProfile] = useState(null);
  const [profileName, setProfileName] = useState('');
  const [profilePhone, setProfilePhone] = useState('');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileMessage, setProfileMessage] = useState('');
  const [profileError, setProfileError] = useState('');
  const [documentType, setDocumentType] = useState('license');
  const [documentFile, setDocumentFile] = useState(null);
  const [vehicleNumber, setVehicleNumber] = useState('');
  const [vehicleType, setVehicleType] = useState('Auto Rickshaw');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiry, setLicenseExpiry] = useState('');
  const [rcNumber, setRcNumber] = useState('');
  const [insuranceExpiry, setInsuranceExpiry] = useState('');
  const [address, setAddress] = useState('');
  const [permitExpiry, setPermitExpiry] = useState('');

  useEffect(() => {
    let active = true;
    if (!session?.user) {
      setCurrentRoles([]);
      return () => { active = false; };
    }
    setRolesLoading(true);
    getCurrentUserRoles()
      .then(async (roles) => {
        if (!active) return;
        setCurrentRoles(roles);
        if (roles.includes('driver')) {
          try {
            const profile = await loadMySecureDriverProfile();
            if (active) { setDriverProfile(profile); setProfileName(profile?.full_name || session.user.user_metadata?.full_name || ''); setProfilePhone(profile?.mobile || session.user.user_metadata?.phone || ''); }
          } catch (profileError) { if (active) setProfileError(profileError?.message || 'Unable to load driver profile.'); }
        }
      })
      .catch((e) => { if (active) setError(e?.message || 'Unable to load account roles.'); })
      .finally(() => { if (active) setRolesLoading(false); });
    return () => { active = false; };
  }, [session?.user?.id]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (mode === 'signup') {
        const result = await signUpAccount({ email, password, fullName, phone, role });
        setMessage(result.session
          ? 'Account created and role assigned. You are signed in.'
          : 'Account created. Check your email to confirm, then sign in to finish role assignment.');
        if (result.session) onAuthenticated?.(result.session, role);
        if (result.user && !result.session) setMode('signin');
      } else {
        const result = await signInAccount({ email, password });
        onAuthenticated?.(result.session, null);
        setMessage('Signed in successfully.');
      }
    } catch (e) {
      setError(e?.message || 'Authentication failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  const logout = async () => {
    setBusy(true);
    setError('');
    try {
      await signOutAccount();
      onSignedOut?.();
      setMessage('Signed out.');
    } catch (e) {
      setError(e?.message || 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 shadow-card">
      <div className="mb-5 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-800 text-autoamber-400">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-navy-900">NewAuto Account</h2>
          <p className="text-xs text-slate-500">Secure identity • PS-05 Shivamogga</p>
        </div>
      </div>

      {session ? (
        <div className="rounded-xl bg-emerald-50 p-4">
          <p className="font-semibold text-emerald-900">You are signed in</p>
          <p className="mt-1 break-all text-sm text-emerald-800">{session.user?.email}</p>
          <p className="mt-2 text-xs text-emerald-900">Verified database roles: {rolesLoading ? 'Loading…' : currentRoles.length ? currentRoles.join(', ') : 'No role assigned yet'}</p>
          <button type="button" className="btn-secondary mt-4" onClick={logout} disabled={busy}>
            {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : <LogIn className="mr-2 h-4 w-4" />}
            Sign out
          </button>
        </div>
      ) : (
        <>
          <div className="mb-4 grid grid-cols-2 rounded-lg bg-slate-100 p-1">
            <button type="button" onClick={() => setMode('signin')}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${mode === 'signin' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500'}`}>
              Sign in
            </button>
            <button type="button" onClick={() => setMode('signup')}
              className={`rounded-md px-3 py-2 text-sm font-semibold ${mode === 'signup' ? 'bg-white text-navy-900 shadow-sm' : 'text-slate-500'}`}>
              Create account
            </button>
          </div>
          <form onSubmit={submit} className="space-y-3">
            {mode === 'signup' && <>
              <label className="block text-sm font-medium text-slate-700">Full name
                <input className="field mt-1" autoComplete="name" value={fullName} onChange={e => setFullName(e.target.value)} required />
              </label>
              <label className="block text-sm font-medium text-slate-700">Phone (optional)
                <input className="field mt-1" autoComplete="tel" type="tel" value={phone} onChange={e => setPhone(e.target.value)} />
              </label>
              <label className="block text-sm font-medium text-slate-700">Account type
                <select className="field mt-1" value={role} onChange={e => setRole(e.target.value)}>
                  <option value="passenger">Passenger / Citizen</option>
                  <option value="driver">Auto Driver</option>
                </select>
              </label>
            </>}
            <label className="block text-sm font-medium text-slate-700">Email
              <input className="field mt-1" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} required />
            </label>
            <label className="block text-sm font-medium text-slate-700">Password (minimum 8 characters)
              <input className="field mt-1" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={e => setPassword(e.target.value)} required />
            </label>
            <button className="btn-primary w-full" type="submit" disabled={busy}>
              {busy ? <LoaderCircle className="mr-2 h-4 w-4 animate-spin" /> : mode === 'signin' ? <LogIn className="mr-2 h-4 w-4" /> : <UserPlus className="mr-2 h-4 w-4" />}
              {busy ? 'Please wait…' : mode === 'signin' ? 'Sign in securely' : 'Create account'}
            </button>
          </form>
        </>
      )}
      {message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {session && currentRoles.includes('driver') && <div className="mt-5 border-t pt-5">
        <h3 className="font-semibold text-slate-800">Driver profile & private documents</h3>
        <p className="mt-1 text-xs text-slate-500">Your secure backend profile. Uploaded files go to the private PS-05 document bucket.</p>
        <form className="mt-3 space-y-3" onSubmit={async (e) => { e.preventDefault(); setProfileBusy(true); setProfileError(''); setProfileMessage(''); try { const saved = await saveMySecureDriverProfile({ fullName: profileName, phone: profilePhone }); setDriverProfile(saved); setProfileMessage('Profile saved. Police verification is still required.'); } catch (err) { setProfileError(err.message || 'Profile save failed.'); } finally { setProfileBusy(false); } }}>
          <label className="block text-sm">Full name<input className="field mt-1" value={profileName} onChange={e=>setProfileName(e.target.value)} required /></label>
          <label className="block text-sm">Phone<input className="field mt-1" type="tel" value={profilePhone} onChange={e=>setProfilePhone(e.target.value)} /></label>
          <p className="text-xs">Profile status: {driverProfile?.verification_status || 'Not submitted'}</p>
          <button className="btn-primary" type="submit" disabled={profileBusy}>{profileBusy ? 'Saving…' : 'Save secure driver profile'}</button>
        </form>
        <form className="mt-5 border-t pt-4 space-y-3" onSubmit={async(e)=>{e.preventDefault();setProfileBusy(true);setProfileError('');setProfileMessage('');try{await registerSecureDriver({driver_name:profileName,phone:profilePhone,address,license_number:licenseNumber,license_valid_until:licenseExpiry,vehicle_number:vehicleNumber,vehicle_type:vehicleType,rc_number:rcNumber,insurance_valid_until:insuranceExpiry});setProfileMessage('Driver and vehicle registration submitted for police verification.');}catch(err){setProfileError(err.message||'Registration failed.');}finally{setProfileBusy(false);}}}>
          <h4 className="font-semibold text-slate-800">Vehicle & document details</h4>
          <label className="block text-sm">Address<input className="field mt-1" value={address} onChange={e=>setAddress(e.target.value)} required /></label>
          <label className="block text-sm">Vehicle registration number<input className="field mt-1" value={vehicleNumber} onChange={e=>setVehicleNumber(e.target.value.toUpperCase())} required /></label>
          <label className="block text-sm">Vehicle type<select className="field mt-1" value={vehicleType} onChange={e=>setVehicleType(e.target.value)}><option>Auto Rickshaw</option><option>Electric Auto</option></select></label>
          <label className="block text-sm">Driving licence number<input className="field mt-1" value={licenseNumber} onChange={e=>setLicenseNumber(e.target.value)} required /></label>
          <label className="block text-sm">Licence valid until<input className="field mt-1" type="date" value={licenseExpiry} onChange={e=>setLicenseExpiry(e.target.value)} required /></label>
          <label className="block text-sm">RC number<input className="field mt-1" value={rcNumber} onChange={e=>setRcNumber(e.target.value)} required /></label>
          <label className="block text-sm">Insurance valid until<input className="field mt-1" type="date" value={insuranceExpiry} onChange={e=>setInsuranceExpiry(e.target.value)} required /></label>
          <button className="btn-primary" type="submit" disabled={profileBusy}>{profileBusy?'Submitting…':'Submit driver & vehicle for police review'}</button>
        </form>
        <form className="mt-4 border-t pt-4 space-y-3" onSubmit={async(e)=>{e.preventDefault();setProfileBusy(true);setProfileError('');setProfileMessage('');try{await applySecureNightPermit(permitExpiry);setProfileMessage('Night permit application submitted for police approval.');}catch(err){setProfileError(err.message||'Permit application failed.');}finally{setProfileBusy(false);}}}>
          <h4 className="font-semibold text-slate-800">Night permit</h4>
          <label className="block text-sm">Requested validity date<input className="field mt-1" type="date" value={permitExpiry} onChange={e=>setPermitExpiry(e.target.value)} required /></label>
          <button className="btn-secondary" type="submit" disabled={profileBusy}>{profileBusy?'Submitting…':'Apply for night permit'}</button>
        </form>
        <div className="mt-4 grid sm:grid-cols-2 gap-3">
          <label className="block text-sm">Document type<select className="field mt-1" value={documentType} onChange={e=>setDocumentType(e.target.value)}><option value="license">Driving licence</option><option value="registration">Vehicle RC</option><option value="insurance">Insurance</option><option value="photo">Driver photograph</option><option value="other">Other</option></select></label>
          <label className="block text-sm">Private file<input className="field mt-1" type="file" accept="image/jpeg,image/png,application/pdf" onChange={e=>setDocumentFile(e.target.files?.[0] || null)} /></label>
        </div>
        <button className="btn-secondary mt-3" type="button" disabled={!documentFile || profileBusy} onClick={async()=>{setProfileBusy(true);setProfileError('');setProfileMessage('');try{await uploadMyDriverDocument(documentFile,documentType);setProfileMessage('Document uploaded to private storage.');setDocumentFile(null);}catch(err){setProfileError(err.message||'Upload failed.');}finally{setProfileBusy(false);}}}>Upload private document</button>
        {profileMessage && <p role="status" className="mt-3 rounded bg-emerald-50 p-2 text-sm text-emerald-800">{profileMessage}</p>}
        {profileError && <p role="alert" className="mt-3 rounded bg-rose-50 p-2 text-sm text-rose-800">{profileError}</p>}
      </div>}
      <p className="mt-4 text-[11px] leading-relaxed text-slate-500">Police and administrator accounts are provisioned by authorized staff. Public registration cannot grant enforcement privileges.</p>
    </section>
  );
}
