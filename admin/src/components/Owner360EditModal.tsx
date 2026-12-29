import React, { useEffect, useState } from 'react';
import { Save, ShieldCheck, X } from 'lucide-react';
import { Owner360Profile } from '../types';

interface Props { profile: Owner360Profile; saving: boolean; onClose: () => void; onSave: (profilePatch: Record<string, unknown>, detailsPatch: Record<string, unknown>) => Promise<void>; }
const profileKeys = ['full_name','phone','address','property'] as const;
const detailKeys = ['date_of_birth','gender','bio','business_name','business_type','business_categories','business_description','established_year','website','alternate_phone','alternate_email','whatsapp_number','preferred_contact_method','address_line1','address_line2','city','state','pincode','country','latitude','longitude'] as const;
const labels: Record<string,string> = {full_name:'Owner full name',phone:'Primary phone',address:'Residential address',property:'Legacy business name',date_of_birth:'Date of birth',gender:'Gender',bio:'About owner',business_name:'Business name',business_type:'Business type',business_categories:'Business categories (comma separated)',business_description:'Business description',established_year:'Established year',website:'Website',alternate_phone:'Alternate phone',alternate_email:'Alternate email',whatsapp_number:'WhatsApp number',preferred_contact_method:'Preferred contact method',address_line1:'Address line 1',address_line2:'Address line 2',city:'City',state:'State',pincode:'PIN code',country:'Country',latitude:'Latitude',longitude:'Longitude'};
// Keep identity, Auth credentials, account state and verification decisions outside this editable field allowlist.
const cls='mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-400/60';
export const Owner360EditModal: React.FC<Props> = ({profile,saving,onClose,onSave}) => {
 const [p,setP]=useState<Record<string,string>>({});
 const [d,setD]=useState<Record<string,string>>({});
 const [error,setError]=useState('');
 useEffect(()=>{
  setP(Object.fromEntries(profileKeys.map(k=>[k,String((profile.profile as any)[k]??'')])));
  setD(Object.fromEntries(detailKeys.map(k=>{const v=profile.details?.[k];return [k,k==='business_categories'?(Array.isArray(v)?v.join(', '):''):String(v??'')]})));
 },[profile]);
 const field=(key:string,value:string,change:(v:string)=>void, type='text', area=false, required=false)=> <label key={key} className="block text-[10px] font-bold text-slate-400">{labels[key]}{required?' *':''}{area?<textarea rows={3} value={value} onChange={e=>change(e.target.value)} className={cls}/>:<input type={type} required={required} value={value} onChange={e=>change(e.target.value)} className={cls}/>}</label>;
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setError('');if(!p.full_name?.trim()||!p.phone?.trim()){setError('Owner name and primary phone are required.');return}
 const details:Record<string,unknown>={...d,business_categories:(d.business_categories||'').split(',').map(x=>x.trim()).filter(Boolean)};
 for(const k of ['established_year','latitude','longitude']){const raw=d[k]||'';if(raw.trim()!==''&&!Number.isFinite(Number(raw))){setError('Enter valid numeric values for year and map coordinates.');return}details[k]=raw.trim()===''?null:Number(raw)}
 details.date_of_birth=d.date_of_birth||null;
 try{await onSave(p,details)}catch(err:any){setError(err?.message||'Unable to save Owner profile changes.')}}
 const render=(keys:readonly string[],values:Record<string,string>,set:(k:string,v:string)=>void)=>keys.map(k=>field(k,values[k]||'',v=>set(k,v),k==='date_of_birth'?'date':(['established_year','latitude','longitude'].includes(k)?'number':(k==='alternate_email'?'email':'text')),['bio','business_description'].includes(k),['full_name','phone'].includes(k)));
 return <div className="fixed inset-0 z-[910] flex items-center justify-center bg-black/85 p-2 sm:p-5" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!saving)onClose()}}>
 <section role="dialog" aria-modal="true" aria-labelledby="owner-edit-360-title" className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-3xl border border-cyan-400/20 bg-[#071326] text-white shadow-2xl">
 <header className="flex justify-between gap-3 border-b border-slate-800 px-5 py-4"><div><div className="flex items-center gap-2 text-[10px] font-extrabold uppercase tracking-widest text-cyan-300"><ShieldCheck className="h-4 w-4"/> Authorized Owner Editor</div><h2 id="owner-edit-360-title" className="mt-1 text-xl font-extrabold">Edit Owner Profile</h2><p className="mt-1 text-xs text-slate-400">{profile.profile.full_name} · <span className="font-mono text-cyan-300">{profile.profile.owner_code}</span></p></div><button type="button" disabled={saving} onClick={onClose} aria-label="Close editor" className="rounded-xl border border-slate-700 bg-slate-900 p-2"><X className="h-4 w-4"/></button></header>
 <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col"><div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6">
 <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-xs"><b>Protected fields:</b> Owner ID, login email, role, account status, verification decisions and credentials cannot be changed here. Login email changes need a separate verified Auth process.</div>
 <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-4"><h3 className="text-sm font-extrabold">Personal & contact</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{render(profileKeys,p,(k,v)=>setP(old=>({...old,[k]:v})))}</div></section>
 <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-4"><h3 className="text-sm font-extrabold">Business identity</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{render(['business_name','business_type','business_categories','business_description','established_year','website'],d,(k,v)=>setD(old=>({...old,[k]:v})))}</div></section>
 <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-4"><h3 className="text-sm font-extrabold">Additional personal & contact details</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{render(['date_of_birth','gender','bio','alternate_phone','alternate_email','whatsapp_number','preferred_contact_method'],d,(k,v)=>setD(old=>({...old,[k]:v})))}</div></section>
 <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-4"><h3 className="text-sm font-extrabold">Address & map location</h3><div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{render(['address_line1','address_line2','city','state','pincode','country','latitude','longitude'],d,(k,v)=>setD(old=>({...old,[k]:v})))}</div></section>
 {error&&<p role="alert" className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-xs text-rose-200">{error}</p>}
 </div><footer className="flex justify-end gap-2 border-t border-slate-800 px-4 py-3 sm:px-6"><button type="button" disabled={saving} onClick={onClose} className="rounded-xl bg-slate-800 px-4 py-2.5 text-xs font-bold">Cancel</button><button type="submit" disabled={saving} className="rounded-xl bg-cyan-400 px-5 py-2.5 text-xs font-extrabold text-slate-950 disabled:opacity-50"><Save className="mr-1 inline h-4 w-4"/>{saving?'Saving securely…':'Save Owner Changes'}</button></footer></form>
 </section></div>
};
