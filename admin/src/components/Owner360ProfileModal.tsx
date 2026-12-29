import React from 'react';
import { Building2, Copy, MapPin, ShieldCheck, UserRound, X } from 'lucide-react';
import { Owner360Profile, Owner360Property, UserProfile } from '../types';
import { shortDate } from '../lib/supabase';
import { OwnerVerificationReviewPanel } from './OwnerVerificationReviewPanel';
import { OwnerAdminNotesPanel } from './OwnerAdminNotesPanel';
import { Owner360EditModal } from './Owner360EditModal';
import { useState } from 'react';

interface Owner360ProfileModalProps {
  owner: UserProfile;
  profile: Owner360Profile | null;
  loading: boolean;
  onClose: () => void;
  onReviewDocument: (documentId: string, status: 'under_review' | 'approved' | 'rejected', adminNote: string) => Promise<void>;
  onOpenProperty: (property: Owner360Property) => void;
  onSetAccountStatus: (status: 'active' | 'disabled') => Promise<void>;
  onSaveNote: (note: string, noteType: 'internal' | 'follow_up' | 'support', followUpAt: string | null, isPinned: boolean, noteId: string | null) => Promise<void>;
  onSaveOwnerEdit: (profilePatch: Record<string, unknown>, detailsPatch: Record<string, unknown>) => Promise<void>;
}

const valueOrDash = (value: unknown) => {
  if (value === null || value === undefined || String(value).trim() === '') return 'Not provided';
  if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not provided';
  return String(value);
};

const Field = ({ label, value }: { label: string; value: unknown }) => (
  <div className="min-w-0 rounded-xl border border-slate-800/80 bg-slate-950/45 px-3.5 py-3">
    <div className="text-[9px] uppercase tracking-[0.16em] text-slate-500 font-bold">{label}</div>
    <div className="mt-1.5 text-xs font-semibold text-slate-200 break-words">{valueOrDash(value)}</div>
  </div>
);

export const Owner360ProfileModal: React.FC<Owner360ProfileModalProps> = ({ owner, profile, loading, onClose, onReviewDocument, onOpenProperty, onSetAccountStatus, onSaveNote, onSaveOwnerEdit }) => {
  const [editOwnerOpen, setEditOwnerOpen] = useState(false);
  const [savingOwnerEdit, setSavingOwnerEdit] = useState(false);
  const data = profile?.profile || owner;
  const details = profile?.details || {};
  const properties = profile?.properties || [];
  const verified = Boolean(profile?.documents?.length) && profile!.documents.every((document) => document.status === 'approved');
  const verificationInProgress = profile?.documents?.some((document) => ['pending', 'under_review'].includes(String(document.status)));
  const verificationRejected = profile?.documents?.some((document) => document.status === 'rejected');
  const verificationLabel = verified ? 'Verified' : verificationRejected ? 'Action required' : verificationInProgress ? 'In review' : 'Not submitted';
  const categories = [
    ['Hostels / PGs', 'hostels'],
    ['Tiffin / Mess', 'tiffins'],
    ['Libraries', 'libraries'],
    ['Cafes', 'cafes'],
    ['Bookstores', 'bookstores'],
  ] as const;
  const copyOwnerId = () => {
    const value = String(data.owner_code || '');
    if (value && navigator.clipboard?.writeText) void navigator.clipboard.writeText(value);
  };

  return (
    <div className="fixed inset-0 z-[850] flex items-center justify-center bg-black/80 backdrop-blur-sm p-2 sm:p-5" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="owner-360-title" className="w-full max-w-6xl max-h-[94vh] overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#071326] text-white shadow-2xl flex flex-col">
        <header className="flex items-start justify-between gap-4 border-b border-slate-800 px-5 py-4 sm:px-7">
          <div className="min-w-0">
            <div className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-cyan-300">Owner 360° Profile</div>
            <h2 id="owner-360-title" className="mt-1 text-xl sm:text-2xl font-extrabold">{data.full_name || 'Owner profile'}</h2>
            <div className="mt-1 text-xs text-slate-400">{data.owner_code || 'Owner ID pending'} · {details.business_name || data.property || 'Business not added'}</div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {profile && <button type="button" onClick={() => setEditOwnerOpen(true)} className="rounded-xl border border-cyan-400/25 bg-cyan-400/10 px-3 py-2 text-[10px] font-extrabold text-cyan-200 hover:bg-cyan-400/15">Edit Owner</button>}
            <button type="button" onClick={onClose} className="rounded-xl border border-slate-700 bg-slate-900 p-2 text-slate-300 hover:text-white" aria-label="Close Owner 360 profile"><X className="w-4 h-4" /></button>
          </div>
        </header>
        <div className="overflow-y-auto p-4 sm:p-7 space-y-5">
          {loading ? <div className="py-20 text-center text-sm text-slate-400">Loading secure Owner 360° profile…</div>
            : !profile ? <div className="py-16 text-center text-sm text-rose-300">Owner profile data could not be loaded. Close and try again.</div>
            : <>
              <section className="grid grid-cols-1 lg:grid-cols-[1.3fr_1fr] gap-4">
                <div className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                  <div className="flex flex-wrap items-center gap-4">
                    {profile.profile_photo_url ? <img src={profile.profile_photo_url} alt="Owner profile" className="h-20 w-20 rounded-2xl border border-slate-700 object-cover" /> : <div className="h-20 w-20 rounded-2xl bg-slate-800 flex items-center justify-center"><UserRound className="w-8 h-8 text-slate-500" /></div>}
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] uppercase tracking-widest text-slate-500">Personal identity</div>
                      <div className="mt-1 text-lg font-extrabold text-white">{data.full_name || 'Owner name not provided'}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-cyan-300">{data.owner_code || 'ID pending'}</span>
                        <button onClick={copyOwnerId} className="rounded-md p-1 text-slate-500 hover:text-white" title="Copy Owner ID" aria-label="Copy Owner ID"><Copy className="w-3.5 h-3.5" /></button>
                        <span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${['disabled','inactive','blocked','suspended'].includes(String(data.status || 'active').toLowerCase()) ? 'border-rose-500/30 bg-rose-500/10 text-rose-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>{['disabled','inactive','blocked','suspended'].includes(String(data.status || 'active').toLowerCase()) ? 'Disabled' : 'Active'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    <Field label="Total properties" value={properties.length} />
                    <Field label="Verification" value={verificationLabel} />
                    <Field label="Joined" value={shortDate(profile.auth?.created_at || data.created_at)} />
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div><div className="text-[10px] uppercase tracking-widest text-slate-500">Business identity</div><div className="mt-1 text-base font-extrabold">{details.business_name || data.property || 'Business not added'}</div></div>
                    {profile.business_logo_url ? <img src={profile.business_logo_url} alt="Business logo" className="h-14 w-14 rounded-xl border border-slate-700 bg-white/5 object-contain p-1.5" /> : <div className="h-14 w-14 rounded-xl bg-slate-800 flex items-center justify-center"><Building2 className="w-6 h-6 text-slate-500" /></div>}
                  </div>
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <Field label="Business type" value={details.business_type} />
                    <Field label="Categories" value={details.business_categories} />
                    <Field label="Business city" value={details.city} />
                    <Field label="Website" value={details.website} />
                  </div>
                </div>
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="text-sm font-extrabold">Personal information</div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  <Field label="Full name" value={data.full_name} />
                  <Field label="Owner ID" value={data.owner_code} />
                  <Field label="Date of birth" value={details.date_of_birth} />
                  <Field label="Gender" value={details.gender} />
                  <Field label="About owner" value={details.bio} />
                  <Field label="Account created" value={profile.auth?.created_at || data.created_at} />
                  <Field label="Profile updated" value={details.updated_at} />
                </div>
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="text-sm font-extrabold">Business information</div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  <Field label="Business name" value={details.business_name || data.property} />
                  <Field label="Business type" value={details.business_type} />
                  <Field label="Categories" value={details.business_categories} />
                  <Field label="Established year" value={details.established_year} />
                  <Field label="Website" value={details.website} />
                  <Field label="Business description" value={details.business_description} />
                </div>
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="flex items-center gap-2 text-sm font-extrabold"><MapPin className="w-4 h-4 text-cyan-300" /> Address & location</div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  <Field label="Address line 1" value={details.address_line1 || data.address} />
                  <Field label="Address line 2" value={details.address_line2} />
                  <Field label="City" value={details.city} />
                  <Field label="State" value={details.state} />
                  <Field label="PIN code" value={details.pincode} />
                  <Field label="Country" value={details.country} />
                  <Field label="Latitude" value={details.latitude} />
                  <Field label="Longitude" value={details.longitude} />
                </div>
                {details.latitude != null && details.longitude != null && <a className="inline-flex mt-3 text-xs font-bold text-cyan-300 hover:text-cyan-200" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(details.latitude) + ',' + String(details.longitude))}`}>Open registered location in Google Maps</a>}
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="flex items-center gap-2 text-sm font-extrabold"><ShieldCheck className="w-4 h-4 text-cyan-300" /> Account & contact snapshot</div>
                <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
                  <Field label="Phone" value={data.phone} />
                  <Field label="Email" value={data.email} />
                  <Field label="Email verification" value={profile.auth?.email_confirmed_at ? 'Verified' : 'Not verified'} />
                  <Field label="Phone verification" value={profile.auth?.phone_confirmed_at ? 'Verified' : 'Not verified'} />
                  <Field label="Last login" value={profile.auth?.last_sign_in_at ? new Date(profile.auth.last_sign_in_at).toLocaleString() : 'No login recorded'} />
                  <Field label="Preferred contact" value={details.preferred_contact_method} />
                  <Field label="Alternate phone" value={details.alternate_phone} />
                  <Field label="WhatsApp" value={details.whatsapp_number} />
                </div>
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                  <div className="text-[10px] text-slate-500">Account access changes require confirmation and are saved with an audit record.</div>
                  <button onClick={() => void onSetAccountStatus(['disabled','inactive','blocked','suspended'].includes(String(data.status || 'active').toLowerCase()) ? 'active' : 'disabled')} className={['disabled','inactive','blocked','suspended'].includes(String(data.status || 'active').toLowerCase()) ? 'rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-200' : 'rounded-xl border border-rose-500/25 bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-200'}>
                    {['disabled','inactive','blocked','suspended'].includes(String(data.status || 'active').toLowerCase()) ? 'Reactivate owner' : 'Suspend owner'}
                  </button>
                </div>
              </section>
              <OwnerVerificationReviewPanel
                documents={profile.documents}
                auditHistory={profile.verification_activity}
                onReviewDocument={onReviewDocument}
              />
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="flex items-center gap-2 text-sm font-extrabold"><Building2 className="w-4 h-4 text-cyan-300" /> Linked property summary</div>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2.5">
                  {categories.map(([label, table]) => <Field key={table} label={label} value={properties.filter((property) => property.property_table === table).length} />)}
                </div>
                <p className="mt-3 text-[10px] text-slate-500">Counts include only records connected by the permanent Owner account ID.</p>
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="flex items-center justify-between gap-3">
                  <div className="text-sm font-extrabold">Owner properties</div>
                  <span className="text-[10px] font-bold text-cyan-300">{properties.length} linked listings</span>
                </div>
                {properties.length === 0
                  ? <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-400">No property records are currently linked to this Owner ID.</div>
                  : <div className="mt-4 space-y-3">
                    {properties.map((property) => {
                      const typeSlug: Record<string, string> = { hostels: 'hostel', tiffins: 'tiffin', libraries: 'library', cafes: 'cafe', bookstores: 'bookstore' };
                      const publicType = typeSlug[property.property_table];
                      const publicHref = property.slug && publicType ? '/properties/' + publicType + '/' + encodeURIComponent(property.slug) + '/' : '';
                      const hasImage = typeof property.image === 'string' && /^https?:\/\//i.test(property.image);
                      return <div key={property.property_table + ':' + property.id} className="flex flex-col sm:flex-row gap-3 rounded-xl border border-slate-800 bg-slate-950/45 p-3.5">
                        {hasImage ? <img src={property.image || ''} alt="" className="h-20 w-full sm:w-28 rounded-lg object-cover border border-slate-800" /> : <div className="h-20 w-full sm:w-28 rounded-lg bg-slate-900 flex items-center justify-center"><Building2 className="w-6 h-6 text-slate-600" /></div>}
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-white">{property.name || 'Unnamed property'}</div>
                          <div className="mt-1 text-[10px] text-slate-400">{String(property.property_table).replaceAll('_', ' ')} · {property.area || 'Area not provided'} · {property.city || 'City not provided'}</div>
                          <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                            <span className="rounded-full border border-slate-700 bg-slate-900 px-2 py-1 text-slate-300">{property.status || 'Status not set'}</span>
                            <span className={property.verified ? 'rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-1 text-emerald-300' : 'rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-amber-300'}>{property.verified ? 'Verified listing' : 'Not verified'}</span>
                            <span className="text-slate-500">Added {property.created_at ? shortDate(property.created_at) : '—'}</span>
                          </div>
                        </div>
                        <div className="flex sm:flex-col flex-wrap gap-2 shrink-0">
                          {publicHref && <a href={publicHref} target="_blank" rel="noreferrer" className="rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-3 py-2 text-center text-[10px] font-bold text-cyan-200">View listing</a>}
                          {property.google_maps_url && <a href={property.google_maps_url} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-center text-[10px] font-bold text-slate-300">Map</a>}
                          <button onClick={() => onOpenProperty(property)} className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-200">Manage</button>
                        </div>
                      </div>;
                    })}
                  </div>}
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
                <div className="text-sm font-extrabold">Activity history</div>
                <p className="mt-1 text-[10px] text-slate-500">Owner-level Admin actions and activity recorded against this Owner's linked property IDs.</p>
                {profile.activity.length === 0
                  ? <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-400">No Admin or property activity entries are recorded for this Owner yet.</div>
                  : <div className="mt-4 space-y-2.5">
                    {profile.activity.slice(0, 40).map((entry) => {
                      const metadata = entry.details && typeof entry.details === 'object' ? entry.details : {};
                      const detailText = metadata.new_status ? 'Status: ' + metadata.new_status : metadata.name || metadata.area || metadata.admin_note || '';
                      return <div key={entry.id} className="flex flex-col sm:flex-row sm:items-start justify-between gap-1.5 rounded-xl border border-slate-800 bg-slate-950/45 p-3">
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-200">{String(entry.action || 'Activity').replaceAll('_', ' ')}</div>
                          <div className="mt-1 text-[10px] text-slate-500">{String(entry.entity_type || 'owner').replaceAll('_', ' ')}{detailText ? ' · ' + String(detailText) : ''}</div>
                          {entry.actor_email && <div className="mt-1 text-[10px] text-slate-600">By {entry.actor_email}</div>}
                        </div>
                        <div className="shrink-0 text-[10px] text-slate-500">{entry.created_at ? new Date(entry.created_at).toLocaleString() : '—'}</div>
                      </div>;
                    })}
                  </div>}
              </section>
              <OwnerAdminNotesPanel notes={profile.notes || []} onSaveNote={onSaveNote} />
              <section className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                <Field label="Account created" value={profile.auth?.created_at ? new Date(profile.auth.created_at).toLocaleString() : data.created_at ? new Date(data.created_at).toLocaleString() : null} />
                <Field label="Profile last updated" value={details.updated_at ? new Date(details.updated_at).toLocaleString() : null} />
                <Field label="Verification documents" value={profile.documents.length} />
              </section>
            </>}
        </div>
        {editOwnerOpen && profile && <Owner360EditModal
          profile={profile}
          saving={savingOwnerEdit}
          onClose={() => { if (!savingOwnerEdit) setEditOwnerOpen(false); }}
          onSave={async (profilePatch, detailsPatch) => {
            setSavingOwnerEdit(true);
            try {
              await onSaveOwnerEdit(profilePatch, detailsPatch);
              setEditOwnerOpen(false);
            } finally {
              setSavingOwnerEdit(false);
            }
          }}
        />}
      </section>
    </div>
  );
};
