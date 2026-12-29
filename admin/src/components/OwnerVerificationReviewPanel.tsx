import React, { useState } from 'react';
import { ShieldCheck } from 'lucide-react';

interface OwnerVerificationReviewPanelProps {
  documents: Array<Record<string, any>>;
  auditHistory: Array<Record<string, any>>;
  onReviewDocument: (documentId: string, status: 'under_review' | 'approved' | 'rejected', adminNote: string) => Promise<void>;
}

export const OwnerVerificationReviewPanel: React.FC<OwnerVerificationReviewPanelProps> = ({ documents, auditHistory, onReviewDocument }) => {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const review = async (id: string, status: 'under_review' | 'approved' | 'rejected') => {
    const note = notes[id] || '';
    if (status === 'rejected' && !note.trim()) {
      setError('Add an Admin remark before requesting a re-upload.');
      return;
    }
    setBusyId(id);
    setError('');
    try {
      await onReviewDocument(id, status, note);
      setNotes((current) => ({ ...current, [id]: '' }));
    } catch (reason: any) {
      setError(reason?.message || 'Unable to update document review.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-800 bg-[#0a1a31] p-5">
      <div className="flex items-center gap-2 text-sm font-extrabold"><ShieldCheck className="w-4 h-4 text-cyan-300" /> Verification & documents</div>
      <p className="mt-1 text-[10px] text-slate-500">Private documents open through temporary signed links. Every review decision is recorded in the verification audit log.</p>
      {documents.length === 0
        ? <div className="mt-4 rounded-xl border border-dashed border-slate-700 p-5 text-center text-xs text-slate-400">No verification documents have been submitted by this owner.</div>
        : <div className="mt-4 space-y-3">
          {documents.map((document) => {
            const id = String(document.id);
            const finalDecision = ['approved', 'rejected'].includes(String(document.status));
            const statusClass = document.status === 'approved'
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              : document.status === 'rejected'
                ? 'border-rose-500/25 bg-rose-500/10 text-rose-300'
                : 'border-amber-500/25 bg-amber-500/10 text-amber-300';
            return <div key={id} className="rounded-xl border border-slate-800 bg-slate-950/45 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-xs font-bold text-white">{String(document.document_type || 'Document').replaceAll('_', ' ')}</div>
                  <div className="mt-1 text-[10px] text-slate-500">Submitted {document.submitted_at ? new Date(document.submitted_at).toLocaleString() : '—'}{document.reviewed_at ? ' · Reviewed ' + new Date(document.reviewed_at).toLocaleString() : ''}</div>
                </div>
                <span className={'rounded-full border px-2.5 py-1 text-[10px] font-bold ' + statusClass}>{String(document.status || 'pending').replaceAll('_', ' ')}</span>
              </div>
              {document.admin_note && <p className="mt-2 text-xs text-slate-300">Admin remark: {document.admin_note}</p>}
              {document.signed_url
                ? <a href={document.signed_url} target="_blank" rel="noreferrer" className="inline-flex mt-3 text-xs font-bold text-cyan-300 hover:text-cyan-200">Preview private document</a>
                : <div className="mt-3 text-[10px] text-slate-500">Document preview unavailable.</div>}
              {!finalDecision && <div className="mt-4 space-y-2">
                <textarea value={notes[id] || ''} onChange={(event) => setNotes((current) => ({ ...current, [id]: event.target.value }))} rows={2} maxLength={1200} placeholder="Admin remark (required when requesting re-upload)" className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-cyan-400/60" />
                <div className="flex flex-wrap gap-2">
                  <button disabled={busyId === id} onClick={() => void review(id, 'under_review')} className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[10px] font-bold text-amber-200 disabled:opacity-50">Mark under review</button>
                  <button disabled={busyId === id} onClick={() => void review(id, 'approved')} className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[10px] font-bold text-emerald-200 disabled:opacity-50">Approve</button>
                  <button disabled={busyId === id || !(notes[id] || '').trim()} onClick={() => void review(id, 'rejected')} className="rounded-lg border border-rose-500/25 bg-rose-500/10 px-3 py-2 text-[10px] font-bold text-rose-200 disabled:opacity-50">Reject & request re-upload</button>
                </div>
              </div>}
            </div>;
          })}
        </div>}
      {error && <p role="alert" className="mt-3 text-xs text-rose-300">{error}</p>}
      {auditHistory.length > 0 && <div className="mt-5 border-t border-slate-800 pt-4">
        <div className="text-[10px] uppercase tracking-wider font-bold text-slate-500">Verification audit history</div>
        <div className="mt-3 space-y-2">
          {auditHistory.map((entry) => <div key={entry.id} className="flex flex-wrap justify-between gap-2 text-[10px] text-slate-400">
            <span>{String(entry.previous_status).replaceAll('_', ' ')} → <strong className="text-slate-200">{String(entry.new_status).replaceAll('_', ' ')}</strong>{entry.admin_note ? ' · ' + entry.admin_note : ''}</span>
            <span>{entry.created_at ? new Date(entry.created_at).toLocaleString() : ''}</span>
          </div>)}
        </div>
      </div>}
    </section>
  );
};
