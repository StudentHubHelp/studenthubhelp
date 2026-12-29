import React, { useState } from 'react';
import { StudentAvatarPreview } from './StudentAvatarPreview';
import { UserProfile, PropertyItem, StudentBooking, ReviewItem } from '../types';
import { fmtDate, normalizePhone } from '../lib/supabase';
import { Student360Profile } from '../types';
import { X, User, Phone, Mail, MapPin, Calendar, Building, BookOpen, Star, ShieldCheck, Ban, CheckCircle, Trash2, Copy, GraduationCap } from 'lucide-react';

interface UserProfileModalProps {
  user: UserProfile | null;
  properties: PropertyItem[];
  bookings: StudentBooking[];
  reviews: ReviewItem[];
  onClose: () => void;
  onToggleStatus: (id: string, currentlyDisabled: boolean) => void;
  onDeleteUser: (id: string) => void;
  onViewProperty: (property: PropertyItem) => void;
  student360Profile?: Student360Profile | null;
  student360Loading?: boolean;
  onSaveStudentProfile?: (studentId: string, profilePatch: Record<string, unknown>, detailsPatch: Record<string, unknown>, preferencesPatch: Record<string, unknown>) => Promise<void>;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  user,
  properties,
  bookings,
  reviews,
  onClose,
  onToggleStatus,
  onDeleteUser,
  onViewProperty,
  student360Profile,
  student360Loading = false,
  onSaveStudentProfile,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState<Record<string, string>>({});
  const [isPhotoPreviewOpen, setIsPhotoPreviewOpen] = useState(false);
  if (!user) return null;

  const role = user.role || 'user';
  const isOwner = role.toLowerCase() === 'owner';
  const status = user.status || user.account_status || 'active';
  const isDisabled = ['disabled', 'inactive', 'blocked', 'suspended'].includes(status.toLowerCase());
  const phone = user.phone || '';
  const email = user.email || '';
  const normPhone = normalizePhone(phone);

  // Match properties for owner
  const matchedProperties = (properties || []).filter((p) => {
    return (
      (p.owner_id && String(p.owner_id) === String(user.id)) ||
      (normPhone && normalizePhone(p.phone) === normPhone)
    );
  });

  // Match bookings and reviews for student
  const userBookings = student360Profile?.bookings || (bookings || []).filter((b) => String(b.student_id) === String(user.id));
  const userReviews = student360Profile?.reviews || (reviews || []).filter((r) => String(r.student_id || r.user_id) === String(user.id));
  const studentReports = student360Profile?.reports || [];
  const studentActivity = student360Profile?.activity || [];
  const propertyLabel = (record: any) => {
    if (record.property_name) return record.property_name;
    const rawType = String(record.property_table || record.property_type || '').toLowerCase();
    const normalizedType = rawType.endsWith('s') ? rawType : ({ hostel: 'hostels', pg: 'hostels', tiffin: 'tiffins', mess: 'tiffins', library: 'libraries', cafe: 'cafes', bookstore: 'bookstores' } as Record<string, string>)[rawType] || rawType;
    const match = properties.find((property) =>
      String(property.id) === String(record.property_id) &&
      (!normalizedType || String((property as any)._source_table || '').toLowerCase() === normalizedType)
    );
    return match?.name || record.property_id || 'Listing';
  };

  const studentDetails = student360Profile?.details || {};
  const studentPreferences = student360Profile?.preferences || {};
  const studentAuth = student360Profile?.auth || {};
  const displayValue = (value: any) => {
    if (value === null || value === undefined || String(value).trim() === '') return 'Not provided';
    if (Array.isArray(value)) return value.length ? value.join(', ') : 'Not provided';
    return String(value);
  };
  const studentInfoRows = [
    ['Gender', studentDetails.gender],
    ['Date of Birth', studentDetails.date_of_birth],
    ['Current City', studentDetails.current_city],
    ['Current State', studentDetails.current_state],
    ['College / Institute', studentDetails.college_institute],
    ['Course', studentDetails.course],
    ['Education Level', studentDetails.education_level],
    ['Current Year', studentDetails.current_year],
    ['Coaching Institute', studentDetails.coaching_institute],
    ['Study Stream', studentDetails.study_stream],
    ['Preferred Study City', studentDetails.preferred_study_city],
    ['Preferred Area', studentDetails.preferred_area || studentPreferences.preferred_area],
    ['Preferred Category', studentPreferences.preferred_type],
    ['Monthly Budget', studentPreferences.preferred_budget ? `₹${studentPreferences.preferred_budget}` : null],
    ['Accommodation', studentDetails.accommodation_preference || studentDetails.hostel_pg_preference],
    ['Food Preference', studentDetails.food_preference],
    ['Study Space', studentDetails.study_space_preference],
    ['Study Environment', studentDetails.preferred_study_environment],
    ['Interests', studentDetails.interests],
  ];

  return (
    <div
      className="fixed inset-0 z-[500] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="relative w-full h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92vh] max-w-5xl overflow-y-auto rounded-none sm:rounded-3xl shadow-2xl border border-slate-700/60 bg-[#081026] text-white p-4 sm:p-6 font-sans animate-in zoom-in-95 duration-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-4">
            {(student360Profile?.avatar_url || user.avatar_url) ? (
              <button
                type="button"
                onClick={() => setIsPhotoPreviewOpen(true)}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-800 border border-slate-700 shadow-lg overflow-hidden shrink-0 cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-cyan-400"
                title="View full-size profile photo"
                aria-haspopup="dialog"
                aria-label="View full-size student profile photo"
              >
                <img src={student360Profile?.avatar_url || user.avatar_url} alt={user.full_name || 'Student profile'} className="w-full h-full object-cover" />
              </button>
            ) : (
              <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 text-slate-950 flex items-center justify-center font-bold text-2xl shadow-lg overflow-hidden shrink-0">
                {user.full_name ? user.full_name.charAt(0).toUpperCase() : <User className="w-7 h-7" />}
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-xl font-bold text-white">{user.full_name || 'User Profile'}</h3>
                <span
                  className={`text-[10px] uppercase font-extrabold px-2.5 py-0.5 rounded-full border ${
                    isOwner
                      ? 'bg-blue-500/20 text-blue-300 border-blue-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {role}
                </span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                    isDisabled
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                      : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  }`}
                >
                  {isDisabled ? 'Disabled' : 'Active'}
                </span>
              </div>
              {!isOwner ? (
                <div className="flex items-center gap-2 mt-1.5">
                  <span className="text-sm font-mono font-extrabold tracking-wide text-cyan-300">{student360Profile?.profile?.student_code || user.student_code || 'Student ID pending'}</span>
                  {(student360Profile?.profile?.student_code || user.student_code) && (
                    <button type="button" onClick={() => navigator.clipboard?.writeText(String(student360Profile?.profile?.student_code || user.student_code || ''))} className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-white" title="Copy Student ID"><Copy className="w-3.5 h-3.5" /></button>
                  )}
                </div>
              ) : <p className="text-xs text-slate-400 mt-1 font-mono">Account ID: #{user.id}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-9 h-9 rounded-full bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700 flex items-center justify-center transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {student360Loading && (
          <div className="my-4 rounded-xl border border-cyan-500/20 bg-cyan-500/5 px-4 py-3 text-xs text-cyan-200 flex items-center gap-2">
            <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-300/30 border-t-cyan-300 animate-spin" />
            Loading secure student information…
          </div>
        )}

        {/* Contact info grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 my-5">
          <div className="bg-[#0d1838] border border-slate-800/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <Phone className="w-3.5 h-3.5 text-amber-400" /> Phone
            </div>
            <div className="text-sm font-bold text-slate-200 mt-1">{phone || '—'}</div>
          </div>
          <div className="bg-[#0d1838] border border-slate-800/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <Mail className="w-3.5 h-3.5 text-amber-400" /> Email
            </div>
            <div className="text-sm font-bold text-slate-200 mt-1 truncate" title={email}>{email || '—'}</div>
          </div>
          <div className="bg-[#0d1838] border border-slate-800/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <MapPin className="w-3.5 h-3.5 text-amber-400" /> Location
            </div>
            <div className="text-sm font-bold text-slate-200 mt-1 truncate">{user.address || user.city || '—'}</div>
          </div>
          <div className="bg-[#0d1838] border border-slate-800/80 rounded-2xl p-3.5">
            <div className="flex items-center gap-2 text-slate-400 text-xs font-semibold">
              <Calendar className="w-3.5 h-3.5 text-amber-400" /> Joined
            </div>
            <div className="text-sm font-bold text-slate-200 mt-1">{fmtDate(user.created_at)}</div>
          </div>
        </div>

        {!isOwner && (
          <div className="space-y-4 mb-5">
            <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
              <div className="flex items-center justify-between gap-3 mb-3">
                <h4 className="text-sm font-bold text-cyan-300 flex items-center gap-2"><User className="w-4 h-4" /> Personal & Academic Details</h4>
                {onSaveStudentProfile && !isEditing && <button type="button" onClick={() => {
                  setEditError('');
                  setEditForm({
                    full_name: user.full_name || '',
                    phone: user.phone || '',
                    address: user.address || '',
                    gender: studentDetails.gender || '',
                    date_of_birth: studentDetails.date_of_birth || '',
                    current_city: studentDetails.current_city || '',
                    current_state: studentDetails.current_state || '',
                    college_institute: studentDetails.college_institute || '',
                    course: studentDetails.course || '',
                    education_level: studentDetails.education_level || '',
                    current_year: studentDetails.current_year || '',
                    coaching_institute: studentDetails.coaching_institute || '',
                    study_stream: studentDetails.study_stream || '',
                    preferred_study_city: studentDetails.preferred_study_city || '',
                    preferred_area: studentDetails.preferred_area || studentPreferences.preferred_area || '',
                    preferred_type: studentPreferences.preferred_type || '',
                    preferred_budget: studentPreferences.preferred_budget == null ? '' : String(studentPreferences.preferred_budget),
                    accommodation_preference: studentDetails.accommodation_preference || '',
                    hostel_pg_preference: studentDetails.hostel_pg_preference || '',
                    food_preference: studentDetails.food_preference || '',
                    study_space_preference: studentDetails.study_space_preference || '',
                    preferred_study_environment: studentDetails.preferred_study_environment || '',
                    bio: studentDetails.bio || '',
                  });
                  setIsEditing(true);
                }} className="text-xs font-bold px-3 py-2 rounded-lg bg-cyan-500/10 border border-cyan-400/20 text-cyan-200 hover:bg-cyan-500/20">Edit Details</button>}
              </div>
              {isEditing ? (
                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {[
                    ['full_name','Full Name'],['phone','Phone'],['address','Address'],['gender','Gender'],['date_of_birth','Date of Birth'],['current_city','Current City'],['current_state','Current State'],['college_institute','College / Institute'],['course','Course'],['education_level','Education Level'],['current_year','Current Year'],['coaching_institute','Coaching Institute'],['study_stream','Study Stream'],['preferred_study_city','Preferred Study City'],['preferred_area','Preferred Area'],['preferred_type','Preferred Category'],['preferred_budget','Monthly Budget (₹)'],['accommodation_preference','Accommodation'],['hostel_pg_preference','Hostel / PG Preference'],['food_preference','Food Preference'],['study_space_preference','Study Space'],['preferred_study_environment','Study Environment'],['bio','About Student']
                  ].map(([key,label]) => (
                    <label key={key} className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                      {label}
                      <input
                        type={key === 'date_of_birth' ? 'date' : key === 'preferred_budget' ? 'number' : 'text'}
                        min={key === 'preferred_budget' ? '0' : undefined}
                        value={editForm[key] || ''}
                        onChange={(event) => setEditForm((prev) => ({ ...prev, [key]: event.target.value }))}
                        className="mt-1 w-full rounded-lg bg-[#081026] border border-slate-700 px-3 py-2 text-xs normal-case text-white outline-none focus:border-cyan-400"
                      />
                    </label>
                  ))}
                  {editError && <p className="sm:col-span-2 lg:col-span-3 text-xs text-rose-300">{editError}</p>}
                  <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2">
                    <button type="button" disabled={isSaving} onClick={() => setIsEditing(false)} className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 text-xs font-bold">Cancel</button>
                    <button type="button" disabled={isSaving || !editForm.full_name?.trim()} onClick={async () => {
                      setIsSaving(true); setEditError('');
                      try {
                        await onSaveStudentProfile?.(user.id,
                          { full_name: editForm.full_name.trim(), phone: editForm.phone.trim(), address: editForm.address.trim() },
                          {
                            gender: editForm.gender, date_of_birth: editForm.date_of_birth, current_city: editForm.current_city,
                            current_state: editForm.current_state, college_institute: editForm.college_institute, course: editForm.course,
                            education_level: editForm.education_level, current_year: editForm.current_year, coaching_institute: editForm.coaching_institute,
                            study_stream: editForm.study_stream, preferred_study_city: editForm.preferred_study_city, preferred_area: editForm.preferred_area,
                            accommodation_preference: editForm.accommodation_preference, hostel_pg_preference: editForm.hostel_pg_preference,
                            food_preference: editForm.food_preference, study_space_preference: editForm.study_space_preference,
                            preferred_study_environment: editForm.preferred_study_environment, bio: editForm.bio,
                          },
                          { preferred_type: editForm.preferred_type, preferred_area: editForm.preferred_area, preferred_budget: editForm.preferred_budget }
                        );
                        setIsEditing(false);
                      } catch (error: any) {
                        setEditError(error?.message || 'Unable to save student details.');
                      } finally { setIsSaving(false); }
                    }} className="px-4 py-2 rounded-lg bg-cyan-500 text-slate-950 text-xs font-extrabold disabled:opacity-50">{isSaving ? 'Saving…' : 'Save Changes'}</button>
                  </div>
                </div>
              ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {studentInfoRows.slice(0, 10).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl bg-[#0d1838] border border-slate-800/70 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 font-bold">{label}</div>
                    <div className="text-xs font-semibold text-slate-200 mt-1 break-words">{displayValue(value)}</div>
                  </div>
                ))}
              </div>
              )}
              {!isEditing && studentDetails.bio && <p className="mt-3 rounded-xl bg-[#0d1838] border border-slate-800/70 p-3 text-xs leading-relaxed text-slate-300">{studentDetails.bio}</p>}
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
              <h4 className="text-sm font-bold text-cyan-300 flex items-center gap-2 mb-3"><GraduationCap className="w-4 h-4" /> Student Preferences</h4>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {studentInfoRows.slice(10).map(([label, value]) => (
                  <div key={label} className="min-w-0 rounded-xl bg-[#0d1838] border border-slate-800/70 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 font-bold">{label}</div>
                    <div className="text-xs font-semibold text-slate-200 mt-1 break-words">{displayValue(value)}</div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
              <h4 className="text-sm font-bold text-cyan-300 flex items-center gap-2 mb-3"><ShieldCheck className="w-4 h-4" /> Account Verification & Access</h4>
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  ['Email Verification', studentAuth.email_confirmed_at ? 'Verified' : 'Not verified'],
                  ['Phone Verification', studentAuth.phone_confirmed_at ? 'Verified' : 'Not verified'],
                  ['Sign-in Provider', studentAuth.app_provider],
                  ['Last Login', studentAuth.last_sign_in_at ? fmtDate(studentAuth.last_sign_in_at) : 'No login record'],
                ].map(([label, value]) => (
                  <div key={label} className="rounded-xl bg-[#0d1838] border border-slate-800/70 p-3">
                    <div className="text-[10px] uppercase tracking-wide text-slate-500 font-bold">{label}</div>
                    <div className="text-xs font-semibold text-slate-200 mt-1 break-words">{displayValue(value)}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {/* Role-specific section */}
        {isOwner ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                <Building className="w-4 h-4" /> Connected Properties ({matchedProperties.length})
              </h4>
              <span className="text-[11px] text-slate-400">Matched by Owner ID & Phone</span>
            </div>
            {matchedProperties.length ? (
              <div className="grid sm:grid-cols-2 gap-3">
                {matchedProperties.map((prop) => (
                  <div
                    key={prop.id}
                    onClick={() => {
                      onClose();
                      onViewProperty(prop);
                    }}
                    className="bg-[#0d1838] hover:bg-[#14224d] border border-slate-800 hover:border-amber-500/40 rounded-2xl p-4 transition-all cursor-pointer group"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h5 className="font-bold text-sm text-slate-200 group-hover:text-amber-300 transition-colors">
                        {prop.name || 'Property'}
                      </h5>
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20">
                        {prop.category || 'Hostel'}
                      </span>
                    </div>
                    <div className="text-xs text-slate-400 mt-2 flex items-center gap-1.5">
                      <MapPin className="w-3 h-3 text-slate-500" />
                      {prop.area || 'Kota'} • {prop.phone || 'No phone'}
                    </div>
                    {prop.price && (
                      <div className="text-xs font-bold text-emerald-400 mt-2">
                        {String(prop.price)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-6 rounded-2xl bg-[#0d1838] border border-slate-800 text-center text-xs text-slate-400">
                No active property listings currently linked to this owner's phone ({phone || 'none'}).
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2 mb-2">
                <BookOpen className="w-4 h-4" /> Bookings & Admissions ({userBookings.length})
              </h4>
              {userBookings.length ? (
                <div className="space-y-2">
                  {userBookings.map((b) => (
                    <div key={b.id} className="bg-[#0d1838] border border-slate-800 rounded-xl p-3 flex items-center justify-between">
                      <div>
                        <div className="font-bold text-sm text-slate-200">{propertyLabel(b)}</div>
                        <div className="text-xs text-slate-400 mt-0.5">
                          {b.category || b.property_table || 'Booking'} • Duration: {b.duration || (b.duration_months ? `${b.duration_months} months` : '—')} • Start: {fmtDate(b.joined_date || b.start_date || b.created_at)}{b.left_date ? ` • Left: ${fmtDate(b.left_date)}` : ''}
                        </div>
                      </div>
                      <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
                        {b.status || 'Active'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#0d1838] border border-slate-800 text-xs text-slate-400">
                  No property bookings on record.
                </div>
              )}
            </div>

            <div>
              <h4 className="text-sm font-bold text-amber-300 flex items-center gap-2 mb-2">
                <Star className="w-4 h-4" /> Reviews Given ({userReviews.length})
              </h4>
              {userReviews.length ? (
                <div className="space-y-2">
                  {userReviews.map((r) => (
                    <div key={r.id} className="bg-[#0d1838] border border-slate-800 rounded-xl p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-200">{propertyLabel(r)}</span>
                        <span className="text-xs font-bold text-amber-400 flex items-center gap-1">
                          <Star className="w-3 h-3 fill-amber-400" /> {r.rating ?? r.pending_rating ?? '—'} / 5
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-1 italic">"{r.review || r.review_text || r.published_review_text || r.pending_review_text || r.comment || '—'}"</p>
                      <div className="text-[10px] text-slate-500 mt-2">{r.status || 'Submitted'} · {fmtDate(r.created_at)}</div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#0d1838] border border-slate-800 text-xs text-slate-400">
                  No public reviews submitted yet.
                </div>
              )}
            </div>
          </div>
        )}

        {!isOwner && (
          <div className="space-y-4 mt-5">
            <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
              <h4 className="text-sm font-bold text-cyan-300 flex items-center gap-2 mb-3"><ShieldCheck className="w-4 h-4" /> Support & Reports ({studentReports.length})</h4>
              {studentReports.length ? (
                <div className="space-y-2">
                  {studentReports.map((report: any) => (
                    <div key={report.id} className="rounded-xl bg-[#0d1838] border border-slate-800 p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold text-slate-200">{report.reason || 'Support request'}</span>
                        <span className="text-[10px] uppercase font-bold rounded-full px-2 py-1 bg-cyan-500/10 text-cyan-300">{report.status || 'Submitted'}</span>
                      </div>
                      <p className="text-xs text-slate-300 mt-2 whitespace-pre-wrap">{report.message || 'No additional description.'}</p>
                      <p className="text-[10px] text-slate-500 mt-2">{fmtDate(report.created_at)}{report.resolved_at ? ` • Resolved ${fmtDate(report.resolved_at)}` : ''}</p>
                    </div>
                  ))}
                </div>
              ) : <p className="text-xs text-slate-400 rounded-xl bg-[#0d1838] p-3">No support requests recorded.</p>}
            </section>

            <div className="grid md:grid-cols-2 gap-4">
              <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
                <h4 className="text-sm font-bold text-cyan-300 mb-3">Saved Properties ({student360Profile?.saved_properties?.length || 0})</h4>
                {(student360Profile?.saved_properties || []).length ? (student360Profile?.saved_properties || []).map((item: any) => (
                  <div key={`${item.property_table}-${item.property_id}`} className="text-xs text-slate-300 py-2 border-b border-slate-800 last:border-0">{item.property_table} · {item.property_id}</div>
                )) : <p className="text-xs text-slate-400">No saved properties.</p>}
              </section>
              <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
                <h4 className="text-sm font-bold text-cyan-300 mb-3">Compared Properties ({student360Profile?.comparisons?.length || 0})</h4>
                {(student360Profile?.comparisons || []).length ? (student360Profile?.comparisons || []).map((item: any) => (
                  <div key={`${item.property_table}-${item.property_id}`} className="text-xs text-slate-300 py-2 border-b border-slate-800 last:border-0">{item.property_table} · {item.property_id}</div>
                )) : <p className="text-xs text-slate-400">No property comparisons.</p>}
              </section>
            </div>

            <section className="rounded-2xl border border-slate-800 bg-[#0a1530] p-4">
              <h4 className="text-sm font-bold text-cyan-300 mb-3">Account Activity History ({studentActivity.length})</h4>
              {studentActivity.length ? studentActivity.map((item: any) => (
                <div key={item.id} className="flex items-start justify-between gap-3 py-2 border-b border-slate-800 last:border-0">
                  <div>
                    <p className="text-xs font-semibold text-slate-200">{item.action || 'Account activity'}</p>
                    <p className="text-[10px] text-slate-500 mt-1">{item.details?.summary || item.details?.description || item.entity_type || 'Student account'}</p>
                  </div>
                  <time className="text-[10px] text-slate-500 whitespace-nowrap">{fmtDate(item.created_at)}</time>
                </div>
              )) : <p className="text-xs text-slate-400">No admin activity history recorded yet.</p>}
            </section>
          </div>
        )}

        {/* Footer actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-5 mt-5 border-t border-slate-800">
          <div className="flex gap-2">
            {phone && (
              <a
                href={`tel:${phone}`}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Phone className="w-3.5 h-3.5" /> Call User
              </a>
            )}
            {email && (
              <a
                href={`mailto:${email}`}
                className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
              >
                <Mail className="w-3.5 h-3.5" /> Send Email
              </a>
            )}
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                const action = isDisabled ? 'enable' : 'disable';
                if (window.confirm(`Are you sure you want to ${action} this student account?`)) onToggleStatus(user.id, isDisabled);
              }}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                isDisabled
                  ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 border border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 border border-amber-500/30'
              }`}
            >
              {isDisabled ? (
                <>
                  <CheckCircle className="w-3.5 h-3.5" /> Enable Account
                </>
              ) : (
                <>
                  <Ban className="w-3.5 h-3.5" /> Disable Account
                </>
              )}
            </button>

            <button
              onClick={() => onDeleteUser(user.id)}
              className="px-4 py-2.5 rounded-xl bg-rose-500/20 text-rose-300 hover:bg-rose-500/30 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      </div>
      <StudentAvatarPreview
        src={student360Profile?.avatar_url || user.avatar_url || null}
        alt={`${user.full_name || 'Student'} profile photo`}
        open={isPhotoPreviewOpen}
        onClose={() => setIsPhotoPreviewOpen(false)}
      />
    </div>
  );
};
