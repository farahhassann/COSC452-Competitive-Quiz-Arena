import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Filter,
  CheckCircle2,
  XCircle,
  Trash2,
  Loader2,
  ListChecks,
  HelpCircle,
} from 'lucide-react';
const API = import.meta.env.VITE_API_URL || "http://localhost:3000";

export default function ReviewDraftsByPdf({ pdfId, onDone }) {
  const token = localStorage.getItem('teacher_token') || '';
  const headers = useMemo(
    () => (token ? { Authorization: `Bearer ${token}` } : {}),
    [token]
  );

  const [items, setItems] = useState([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [filter, setFilter] = useState('all'); // all | mcq | tf | short

  const load = async () => {
    try {
      setErr('');
      const r = await fetch(`${API}/drafts?pdf_id=${pdfId}`, { headers });
      const j = await r.json();
      setItems(Array.isArray(j) ? j : []);
    } catch (e) {
      setErr('Failed to load drafts');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfId]);

  const approve = async (id) => {
    try {
      await fetch(`${API}/drafts/${id}/approve`, { method: 'POST', headers });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      setErr('Failed to approve this draft');
    }
  };

  const reject = async (id) => {
    try {
      await fetch(`${API}/drafts/${id}/reject`, { method: 'POST', headers });
      setItems((prev) => prev.filter((i) => i.id !== id));
    } catch (e) {
      setErr('Failed to reject this draft');
    }
  };

  const approveAll = async () => {
    if (!items.length) return;
    setBusy(true);
    setErr('');
    try {
      await fetch(`${API}/drafts/approveAll?pdf_id=${pdfId}`, {
        method: 'POST',
        headers,
      });
      await load();
    } catch (e) {
      setErr('Failed to approve all drafts');
    } finally {
      setBusy(false);
    }
  };

  const discardAll = async () => {
    if (!items.length) return;
    setBusy(true);
    setErr('');
    try {
      await fetch(`${API}/drafts/discardAll?pdf_id=${pdfId}`, {
        method: 'POST',
        headers,
      });
      await load();
    } catch (e) {
      setErr('Failed to discard all drafts');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    if (filter === 'all') return items;
    return items.filter((i) => i.type === filter);
  }, [items, filter]);

  const totalCount = items.length;
  const visibleCount = filtered.length;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Top bar */}
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-full flex justify-between items-center">
            <button
              type="button"
              onClick={onDone}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-white border text-xs text-gray-700 hover:bg-gray-50 shadow-sm"
            >
              <ArrowLeft className="w-3 h-3" />
              Back
            </button>

            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white border border-gray-200">
                <ListChecks className="w-3 h-3 text-indigo-600" />
                {visibleCount}/{totalCount} visible
              </span>
            </div>
          </div>

          <div className="space-y-1 mt-2">
            <h1 className="text-2xl font-bold flex items-center justify-center gap-2">
              <ListChecks className="w-6 h-6 text-indigo-600" />
              Review questions for PDF #{pdfId}
            </h1>
            <p className="text-xs text-gray-500">
              Approve the questions you like, or discard the ones you don’t.
            </p>
          </div>
        </div>

        {/* Controls row */}
        <div className="bg-white rounded-2xl shadow-sm p-4 flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-indigo-50 text-[11px] text-indigo-700 border border-indigo-100">
              <HelpCircle className="w-3 h-3" />
              Use filters & batch actions to move faster
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 justify-end">
            <div className="relative">
              <Filter className="w-3 h-3 text-gray-400 absolute left-2 top-1/2 -translate-y-1/2" />
              <select
                className="pl-7 pr-3 py-1.5 border rounded-full text-xs bg-white text-gray-700"
                aria-label="Filter type"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              >
                <option value="all">All types</option>
                <option value="mcq">Multiple choice</option>
                <option value="tf">True / False</option>
                <option value="short">Short answer</option>
              </select>
            </div>

            <button
              disabled={busy || !items.length}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium bg-emerald-500 text-white disabled:opacity-50 hover:bg-emerald-600"
              onClick={approveAll}
            >
              {busy ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <CheckCircle2 className="w-3 h-3" />
              )}
              Approve all
            </button>
            <button
              disabled={busy || !items.length}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium bg-red-50 text-red-600 border-red-200 disabled:opacity-50 hover:bg-red-100"
              onClick={discardAll}
            >
              <Trash2 className="w-3 h-3" />
              Discard all
            </button>
          </div>
        </div>

        {/* Error */}
        {err && (
          <div
            role="alert"
            className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg p-2 text-center"
          >
            {err}
          </div>
        )}

        {/* List of drafts */}
        <div className="bg-white rounded-2xl shadow-sm p-4">
          {busy && !items.length && (
            <div className="flex items-center justify-center gap-2 text-sm text-gray-500 py-6">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading drafts…
            </div>
          )}

          {!busy && filtered.length === 0 ? (
            <div className="text-center py-8 space-y-2">
              <p className="text-sm font-medium text-gray-700">
                No drafts to review
              </p>
              <p className="text-xs text-gray-500">
                {totalCount
                  ? 'Try changing the filter to see other question types.'
                  : 'You can proceed to creating a session when you are ready.'}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((d) => (
                <div
                  key={d.id}
                  className="border border-gray-100 rounded-xl p-3 md:p-4 bg-gray-50/60"
                >
                  {/* Top row: type + pdf */}
                  <div className="flex items-center justify-between gap-2 text-[11px] text-gray-500">
                    <div className="inline-flex items-center gap-1">
                      <span
                        className={
                          'inline-flex items-center gap-1 px-2 py-0.5 rounded-full border ' +
                          (d.type === 'mcq'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-100'
                            : d.type === 'tf'
                            ? 'bg-amber-50 text-amber-700 border-amber-100'
                            : d.type === 'short'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-100'
                            : 'bg-gray-50 text-gray-600 border-gray-200')
                        }
                      >
                        {String(d.type || '').toUpperCase() || 'UNKNOWN'}
                      </span>
                      <span>• PDF #{d.pdf_id}</span>
                    </div>
                    <span className="text-[10px] text-gray-400">
                      Draft ID: {d.id}
                    </span>
                  </div>

                  {/* Question stem */}
                  <div className="mt-2 text-sm font-medium text-gray-900 text-center md:text-left">
                    {d.stem}
                  </div>

                  {/* Choices for MCQ */}
                  {d.type === 'mcq' && (
                    <ul className="list-disc ml-6 mt-2 text-sm text-gray-800 space-y-1">
                      {[d.choice_a, d.choice_b, d.choice_c, d.choice_d]
                        .filter(Boolean)
                        .map((c, i) => (
                          <li key={i}>{c}</li>
                        ))}
                    </ul>
                  )}

                  {/* Answer */}
                  <div className="mt-2 text-xs text-gray-700 text-center md:text-left">
                    <span className="font-semibold">Answer:</span>{' '}
                    <b>{d.answer}</b>
                  </div>

                  {/* Actions */}
                  <div className="mt-3 flex flex-wrap justify-center md:justify-end gap-2">
                    <button
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium bg-emerald-500 text-white hover:bg-emerald-600"
                      onClick={() => approve(d.id)}
                      aria-label="Approve"
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Approve
                    </button>
                    <button
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-xs font-medium bg-white text-gray-700 hover:bg-gray-50"
                      onClick={() => reject(d.id)}
                      aria-label="Reject"
                    >
                      <XCircle className="w-3 h-3 text-red-500" />
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
