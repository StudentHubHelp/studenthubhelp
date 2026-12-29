import React, { useEffect, useMemo, useState } from 'react';
import { BriefcaseBusiness, Building2, CalendarDays, CheckCircle2, Clock3, Eye, Filter, Mail, MapPin, Phone, Search, ShieldAlert, UserRound, XCircle } from 'lucide-react';
import { PropertyItem, UserProfile } from '../types';
import { supabase, normalizePhone, shortDate } from '../lib/supabase';

type OwnerDirectoryRow = UserProfile & {
  owner_code?: string;
  details?: Record<string, any>;
  profile_photo_url?: string | null;
  business_logo_url?: string | null;
  verification_status?: 'not_submitted' | 'in_review' | 'action_required' | 'verified';
  verification_documents_count?: number;
};

interface OwnerManagementViewProps {
  owners: UserProfile[];
  properties: PropertyItem[];
  onOpenOwner: (owner: UserProfile) => void;
}

const disabledStatuses = ['disabled', 'inactive', 'blocked', 'suspended'];

function getVerificationStatus(statuses: string[]): OwnerDirectoryRow['verification_status'] {
  if (!statuses.length) return 'not_submitted';
  if (statuses.some((status) => status === 'rejected')) return 'action_required';
  if (statuses.every((status) => status === 'approved')) return 'verified';
  return 'in_review';
}

function verificationLabel(status?: OwnerDirectoryRow['verification_status']) {
  if (status === 'verified') return 'Verified';
  if (status === 'action_required') return 'Action required';
  if (status === 'in_review') return 'In review';
  return 'Not submitted';
}

export const OwnerManagementView: React.FC<OwnerManagementViewProps> = ({ owners, properties, onOpenOwner }) => {
  const [directory, setDirectory] = useState<OwnerDirectoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] = useState('all');
  const [cityFilter, setCityFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  useEffect(() => {
    let active = true;
    const loadDirectory = async () => {
      setLoading(true);
      setLoadError('');
      try {
        if (!owners.length) {
          if (active) setDirectory([]);
          return;
        }
        const [detailsResult, documentsResult] = await Promise.all([
          supabase.from('owner_profile_details').select('*'),
          supabase.from('owner_verification_documents').select('owner_id,status'),
        ]);
        if (detailsResult.error) throw detailsResult.error;
        if (documentsResult.error) throw documentsResult.error;

        const detailsByOwner = new Map<string, Record<string, any>>();
        (detailsResult.data || []).forEach((details: any) => detailsByOwner.set(String(details.owner_id), details));
        const docsByOwner = new Map<string, string[]>();
        (documentsResult.data || []).forEach((document: any) => {
          const key = String(document.owner_id);
          docsByOwner.set(key, [...(docsByOwner.get(key) || []), String(document.status || 'pending').toLowerCase()]);
        });

        const rows = await Promise.all(owners.map(async (owner) => {
          const details = detailsByOwner.get(String(owner.id)) || {};
          const statuses = docsByOwner.get(String(owner.id)) || [];
          const signImage = async (path: unknown) => {
            const value = String(path || '').trim();
            if (!value) return null;
            const { data, error } = await supabase.storage.from('owner-profile-media').createSignedUrl(value, 15 * 60);
            if (error) {
              console.warn('Owner directory image could not be signed:', error.message);
              return null;
            }
            return data?.signedUrl || null;
          };
          const [profilePhoto, businessLogo] = await Promise.all([
            signImage(details.profile_photo_path),
            signImage(details.business_logo_path),
          ]);
          return {
            ...owner,
            owner_code: owner.owner_code || '',
            details,
            profile_photo_url: profilePhoto,
            business_logo_url: businessLogo,
            verification_status: getVerificationStatus(statuses),
            verification_documents_count: statuses.length,
          } as OwnerDirectoryRow;
        }));
        if (active) setDirectory(rows);
      } catch (error: any) {
        if (active) setLoadError(error?.message || 'Unable to load owner profile details.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void loadDirectory();
    return () => { active = false; };
  }, [owners]);

  const rowsWithMetrics = useMemo(() => directory.map((owner) => {
    const linkedProperties = properties.filter((property) => String(property.owner_id || '') === String(owner.id));
    return { ...owner, linkedProperties, totalProperties: linkedProperties.length };
  }), [directory, properties]);

  const cities = useMemo(() => Array.from(new Set(rowsWithMetrics.map((owner) => String(owner.details?.city || '').trim()).filter(Boolean))).sort(), [rowsWithMetrics]);

  const filteredRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rowsWithMetrics.filter((owner) => {
      const disabled = disabledStatuses.includes(String(owner.status || 'active').toLowerCase());
      const haystack = [
        owner.owner_code, owner.full_name, owner.details?.business_name, owner.phone, owner.email,
        owner.details?.alternate_phone, owner.details?.city, owner.details?.state, owner.details?.pincode,
      ].map((value) => String(value || '').toLowerCase()).join(' ');
      const categoryMatch = categoryFilter === 'all' || owner.linkedProperties.some((property) =>
        String((property as any)._source_table || property.category || property.property_type || '').toLowerCase().includes(categoryFilter)
      );
      return (!query || haystack.includes(query))
        && (statusFilter === 'all' || (statusFilter === 'active' && !disabled) || (statusFilter === 'disabled' && disabled))
        && (verificationFilter === 'all' || owner.verification_status === verificationFilter)
        && (cityFilter === 'all' || String(owner.details?.city || '') === cityFilter)
        && categoryMatch;
    });
  }, [rowsWithMetrics, search, statusFilter, verificationFilter, cityFilter, categoryFilter]);

  const activeCount = rowsWithMetrics.filter((owner) => !disabledStatuses.includes(String(owner.status || 'active').toLowerCase())).length;
  const verifiedCount = rowsWithMetrics.filter((owner) => owner.verification_status === 'verified').length;
  const totalListings = rowsWithMetrics.reduce((sum, owner) => sum + owner.totalProperties, 0);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-cyan-300 text-[10px] font-extrabold uppercase tracking-[0.2em]"><BriefcaseBusiness className="w-4 h-4" /> Account Directory</div>
          <h2 className="text-2xl md:text-3xl font-serif font-extrabold text-white mt-1">Owner Management</h2>
          <p className="text-xs text-slate-400 mt-1">Owner identities, business profiles, verification and linked listings.</p>
        </div>
        <div className="text-xs text-slate-400">{filteredRows.length} of {rowsWithMetrics.length} owners</div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <div className="rounded-2xl border border-slate-800 bg-[#081026] p-4"><div className="text-[10px] uppercase tracking-wider text-slate-500">Total owners</div><div className="text-2xl font-bold text-white mt-1">{rowsWithMetrics.length}</div></div>
        <div className="rounded-2xl border border-slate-800 bg-[#081026] p-4"><div className="text-[10px] uppercase tracking-wider text-slate-500">Active accounts</div><div className="text-2xl font-bold text-emerald-300 mt-1">{activeCount}</div></div>
        <div className="rounded-2xl border border-slate-800 bg-[#081026] p-4"><div className="text-[10px] uppercase tracking-wider text-slate-500">Verified owners</div><div className="text-2xl font-bold text-cyan-300 mt-1">{verifiedCount}</div></div>
        <div className="rounded-2xl border border-slate-800 bg-[#081026] p-4"><div className="text-[10px] uppercase tracking-wider text-slate-500">Linked listings</div><div className="text-2xl font-bold text-amber-300 mt-1">{totalListings}</div></div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#081026] p-3 md:p-4 space-y-3">
        <div className="flex flex-col xl:flex-row gap-3">
          <label className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search Owner ID, name, business, phone, email…" className="w-full rounded-xl border border-slate-700 bg-slate-950/70 pl-10 pr-10 py-3 text-sm text-white outline-none focus:border-cyan-400/60" />
            {search && <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white" aria-label="Clear search"><XCircle className="w-4 h-4" /></button>}
          </label>
          <div className="flex flex-wrap gap-2 items-center"><Filter className="w-4 h-4 text-slate-500" />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-xs text-slate-200"><option value="all">All accounts</option><option value="active">Active</option><option value="disabled">Suspended / disabled</option></select>
            <select value={verificationFilter} onChange={(event) => setVerificationFilter(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-xs text-slate-200"><option value="all">All verification</option><option value="not_submitted">Not submitted</option><option value="in_review">In review</option><option value="action_required">Action required</option><option value="verified">Verified</option></select>
            <select value={cityFilter} onChange={(event) => setCityFilter(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-xs text-slate-200"><option value="all">All cities</option>{cities.map((city) => <option key={city} value={city}>{city}</option>)}</select>
            <select value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-3 text-xs text-slate-200"><option value="all">All categories</option><option value="hostels">Hostels / PGs</option><option value="tiffins">Tiffin / Mess</option><option value="libraries">Libraries</option><option value="cafes">Cafes</option><option value="bookstores">Bookstores</option></select>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#081026] overflow-hidden">
        {loading ? <div className="p-12 text-center text-sm text-slate-400">Loading secure owner directory…</div>
          : loadError ? <div className="p-8 text-center"><ShieldAlert className="w-8 h-8 text-rose-400 mx-auto mb-2" /><div className="text-sm font-bold text-white">Owner details could not be loaded</div><p className="text-xs text-slate-400 mt-1">{loadError}</p></div>
          : filteredRows.length === 0 ? <div className="p-12 text-center text-sm text-slate-400">No owners match these filters.</div>
          : <div className="overflow-x-auto"><table className="w-full min-w-[1120px] text-left text-xs">
            <thead className="bg-slate-950/80 text-[10px] uppercase tracking-wider text-slate-500"><tr>
              <th className="p-4">Owner</th><th className="p-4">Owner ID</th><th className="p-4">Business</th><th className="p-4">Contact</th><th className="p-4">Properties</th><th className="p-4">Verification</th><th className="p-4">Account</th><th className="p-4">Joined</th><th className="p-4 text-right">Action</th>
            </tr></thead>
            <tbody className="divide-y divide-slate-800/80">
              {filteredRows.map((owner) => {
                const disabled = disabledStatuses.includes(String(owner.status || 'active').toLowerCase());
                const photo = owner.profile_photo_url;
                const logo = owner.business_logo_url;
                return <tr key={owner.id} className="hover:bg-slate-800/40 transition-colors">
                  <td className="p-4"><div className="flex items-center gap-3">
                    {photo ? <img src={photo} alt="" className="w-10 h-10 rounded-xl object-cover border border-slate-700" /> : <div className="w-10 h-10 rounded-xl bg-slate-800 flex items-center justify-center text-cyan-200 font-bold"><UserRound className="w-4 h-4" /></div>}
                    <div><div className="font-bold text-white">{owner.full_name || 'Owner profile'}</div><div className="text-[10px] text-slate-500">{owner.details?.city || owner.city || 'Location not provided'}</div></div>
                  </div></td>
                  <td className="p-4"><button onClick={() => onOpenOwner(owner)} className="font-mono font-bold text-cyan-300 hover:text-amber-300">{owner.owner_code || 'ID pending'}</button></td>
                  <td className="p-4"><div className="flex items-center gap-2.5">{logo ? <img src={logo} alt="" className="w-8 h-8 rounded-lg object-contain bg-white/5 border border-slate-700" /> : <div className="w-8 h-8 rounded-lg bg-slate-800 flex items-center justify-center"><Building2 className="w-3.5 h-3.5 text-slate-500" /></div>}<div><div className="font-semibold text-slate-200">{owner.details?.business_name || owner.property || 'Business not added'}</div><div className="text-[10px] text-slate-500">{owner.details?.business_type || 'Business type not provided'}</div></div></div></td>
                  <td className="p-4"><div className="space-y-1.5 text-slate-300">{owner.phone ? <div className="flex items-center gap-1.5"><Phone className="w-3 h-3 text-slate-500" />{owner.phone}</div> : <div className="text-slate-500">Phone not provided</div>}{owner.email ? <div className="flex items-center gap-1.5"><Mail className="w-3 h-3 text-slate-500" />{owner.email}</div> : <div className="text-slate-500">Email not provided</div>}</div></td>
                  <td className="p-4"><div className="font-bold text-white">{owner.totalProperties}</div><div className="text-[10px] text-slate-500">{owner.linkedProperties.length} linked records</div></td>
                  <td className="p-4"><span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-bold ${owner.verification_status === 'verified' ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300' : owner.verification_status === 'action_required' ? 'border-rose-500/25 bg-rose-500/10 text-rose-300' : 'border-amber-500/25 bg-amber-500/10 text-amber-300'}`}>{owner.verification_status === 'verified' ? <CheckCircle2 className="w-3 h-3" /> : <Clock3 className="w-3 h-3" />}{verificationLabel(owner.verification_status)}</span></td>
                  <td className="p-4"><span className={`rounded-full border px-2.5 py-1 text-[10px] font-bold ${disabled ? 'border-rose-500/25 bg-rose-500/10 text-rose-300' : 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'}`}>{disabled ? 'Disabled' : 'Active'}</span></td>
                  <td className="p-4 text-slate-400 whitespace-nowrap"><div className="flex items-center gap-1.5"><CalendarDays className="w-3 h-3" />{shortDate(owner.created_at)}</div></td>
                  <td className="p-4 text-right"><button onClick={() => onOpenOwner(owner)} className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/20 bg-cyan-400/10 px-3 py-2 text-[10px] font-bold text-cyan-200 hover:bg-cyan-400/15"><Eye className="w-3.5 h-3.5" /> View profile</button></td>
                </tr>;
              })}
            </tbody>
          </table></div>}
      </div>
      <p className="text-[10px] text-slate-500">Property totals use exact owner account links only. Private profile photos and business logos are shown through short-lived signed URLs.</p>
    </div>
  );
};
