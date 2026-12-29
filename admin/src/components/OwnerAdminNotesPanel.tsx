import React, { useState } from 'react';
import { CalendarClock, FileText, Pin, Save, X } from 'lucide-react';

interface OwnerAdminNotesPanelProps {
  notes: Array<Record<string, any>>;
  onSaveNote: (note: string, noteType: 'internal' | 'follow_up' | 'support', followUpAt: string | null, isPinned: boolean, noteId: string | null) => Promise<void>;
}

const localDateTimeValue = (value: unknown) => {
  if (!value) return '';
  const date = new Date(String(value));
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
};

export const OwnerAdminNotesPanel: React.FC<OwnerAdminNotesPanelProps> = ({ notes, onSaveNote }) => {
  const [note, setNote] = useState('');
  const [noteType, setNoteType] = useState<'internal' | 'follow_up' | 'support'>('internal');
  const [followUpAt, setFollowUpAt] = useState('');
  const [isPinned, setIsPinned] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setNote('');
    setNoteType('internal');
    setFollowUpAt('');
    setIsPinned(false);
    setEditingId(null);
    setError('');
  };

  const save = async () => {
    if (!note.trim()) {
      setError('Write an internal note before saving.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSaveNote(note.trim(), noteType, followUpAt ? new Date(followUpAt).toISOString() : null, isPinned, editingId);
      reset();
    } catch (reason: any) {
      setError(reason?.message || 'Unable to save Admin note.');
    } finally {
      setSaving(false);
    }
  };

  const edit = (item: Record<string, any>) => {
    setEditingId(String(item.id));
    setNote(String(item.note || ''));
    setNoteType(item.note_type || 'internal');
    setFollowUpAt(localDateTimeValue(item.follow_up_at));
    setIsPinned(Boolean(item.is_pinned));
    setError('');
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
      <div className="flex items-center gap-2 text-sm font-extrabold"><FileText className="w-4 h-4 text-cyan-300" /> Admin notes & internal records</div>
      <p className="mt-1 text-[10px] text-slate-500">Private to authorized Admin / Director accounts. Owners cannot read these notes; note changes are recorded in the security audit trail.</p>
      <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/45 p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-200">{editingId ? 'Edit internal note' : 'Add internal note'}</div>
          {editingId && <button onClick={reset} className="inline-flex items-center gap-1 text-[10px] text-slate-400 hover:text-white"><X className="w-3 h-3" /> Cancel edit</button>}
        </div>
        <textarea value={note} onChange={(event) => setNote(event.target.value)} rows={3} maxLength={2000} placeholder="Add an internal note, support remark or follow-up details…" className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-white outline-none focus:border-cyan-400/60" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <select value={noteType} onChange={(event) => setNoteType(event.target.value as any)} className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-200"><option value="internal">Internal note</option><option value="follow_up">Follow-up</option><option value="support">Support remark</option></select>
          <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-300"><CalendarClock className="w-3.5 h-3.5 text-slate-500" /><input type="datetime-local" value={followUpAt} onChange={(event) => setFollowUpAt(event.target.value)} className="min-w-0 w-full bg-transparent text-xs outline-none" /></label>
          <label className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2.5 text-xs text-slate-300"><input type="checkbox" checked={isPinned} onChange={(event) => setIsPinned(event.target.checked)} /> Pin this note</label>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="text-[10px] text-slate-500">{note.length}/2000 characters</div>
          <button disabled={saving || !note.trim()} onClick={() => void save()} className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/25 bg-cyan-500/10 px-3.5 py-2.5 text-[10px] font-bold text-cyan-200 disabled:opacity-50"><Save className="w-3.5 h-3.5" />{saving ? 'Saving…' : editingId ? 'Update note' : 'Save note'}</button>
        </div>
        {error && <p role="alert" className="text-xs text-rose-300">{error}</p>}
      </div>
      <div className="mt-4 space-y-2.5">
        {notes.length === 0 ? <div className="rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-400">No internal notes have been added for this Owner.</div> : notes.map((item) => (
          <div key={item.id} className="rounded-xl border border-slate-800 bg-slate-950/45 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2"><span className="text-[10px] uppercase tracking-wider font-bold text-cyan-300">{String(item.note_type || 'internal').replaceAll('_', ' ')}</span>{item.is_pinned && <Pin className="w-3 h-3 text-amber-300" />}</div>
              <button onClick={() => edit(item)} className="text-[10px] font-bold text-slate-400 hover:text-cyan-200">Edit</button>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-slate-200">{item.note}</p>
            <div className="mt-3 flex flex-wrap justify-between gap-2 text-[10px] text-slate-500">
              <span>{item.author_email || 'Admin'} · {item.created_at ? new Date(item.created_at).toLocaleString() : ''}</span>
              {item.follow_up_at && <span>Follow-up: {new Date(item.follow_up_at).toLocaleString()}</span>}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};
