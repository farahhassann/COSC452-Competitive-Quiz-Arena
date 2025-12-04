import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileText, Loader2, Trash2 } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';

export default function TeacherLibrary({ onChoosePdf, onBack }) {
  const nav = useNavigate();
  const token = localStorage.getItem('teacher_token') || '';
  const [list, setList] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [genState, setGenState] = useState({});
  const inputRef = useRef(null);

  const headers = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);

  async function refresh() {
    try {
      const r = await fetch(`${API}/pdfs`, { headers });
      const j = await r.json();
      const rows = Array.isArray(j) ? j : [];
      setList(rows);

      setGenState((prev) => {
        const next = { ...prev };
        for (const p of rows) {
          if (next[p.id] === 'generating') continue;
          if ((p.draft_count ?? 0) > 0) next[p.id] = 'ready';
          else if (next[p.id] == null) next[p.id] = 'idle';
        }
        return next;
      });
    } catch (e) {
      console.error(e);
      setError('Failed to load PDFs.');
    }
  }

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const anyGenerating = Object.values(genState).some((v) => v === 'generating');
    if (!anyGenerating) return;

    const t = setInterval(async () => {
      try {
        const ids = Object.entries(genState)
          .filter(([, v]) => v === 'generating')
          .map(([k]) => Number(k));
        for (const pdfId of ids) {
          const r = await fetch(`${API}/drafts?pdf_id=${pdfId}`, { headers });
          if (!r.ok) continue;
          const drafts = await r.json();
          if (Array.isArray(drafts) && drafts.length > 0) {
            setGenState((s) => ({ ...s, [pdfId]: 'ready' }));
            setList((lst) =>
              lst.map((it) => (it.id === pdfId ? { ...it, draft_count: drafts.length } : it))
            );
          }
        }
      } catch {
        // ignore polling errors
      }
    }, 2000);

    return () => clearInterval(t);
  }, [genState, headers]);

  const startGeneration = async (pdfId) => {
    try {
      setGenState((s) => ({ ...s, [pdfId]: 'generating' }));
      const g = await fetch(`${API}/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          pdf_id: pdfId,
          count: 20,
          items_per_chunk: 5,
          max_chunks: 6,
        }),
      });
      if (!g.ok) {
        const gj = await g.json().catch(() => ({}));
        setGenState((s) => ({ ...s, [pdfId]: 'error' }));
        setError(gj.error || 'Failed to start generation. Check your model server.');
      }
    } catch (err) {
      console.error(err);
      setGenState((s) => ({ ...s, [pdfId]: 'error' }));
      setError('Generation failed to start.');
    }
  };

  const upload = async (file) => {
    if (!file) return;
    setError('');

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Please upload a .pdf file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setError('File too large (max 25MB).');
      return;
    }

    setBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const r = await fetch(`${API}/pdfs/upload`, {
        method: 'POST',
        body: form,
        headers,
      });
      const j = await r.json();
      if (!r.ok) {
        setError(j.error || 'Upload failed');
        return;
      }
      const pdfId = j.id;
      setList((lst) => [
        { id: pdfId, filename: j.filename, draft_count: 0, question_count: 0 },
        ...lst,
      ]);

      await startGeneration(pdfId);
    } catch (err) {
      console.error(err);
      setError('Upload/Generate failed.');
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const statusOf = (id) => genState[id] || 'idle';

  const goReview = (id) => {
    localStorage.setItem('selectedPdfId', String(id));
    const url = `/teacher/review/${id}?pdf_id=${id}`;
    if (onChoosePdf) onChoosePdf(id);
    nav(url, { state: { pdfId: id } });
    // immediate hard redirect fallback to avoid blank page
    window.location.assign(url);
  };

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return list;
    return list.filter((p) => (p.filename || `pdf-${p.id}`).toLowerCase().includes(q));
  }, [filter, list]);

  return (
    <div className="frame centered-stack">
      <div style={{ width: '100%', maxWidth: 980, display: 'grid', gap: 16 }}>
        <div style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
          {onBack && (
            <button type="button" onClick={onBack} className="btn btn-ghost" style={{ fontSize: 13 }}>
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          )}
          <div className="card" style={{ width: '100%' }}>
            <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
              <span className="pill">
                <FileText className="w-4 h-4" /> PDF Library
              </span>
              <h1 className="heading">Manage & Generate Questions</h1>
              <p className="muted" style={{ fontSize: 13 }}>
                Upload a PDF, let the AI draft questions, then review and approve for your arena.
              </p>
            </div>
          </div>
        </div>

        <div className="card" style={{ display: 'grid', gap: 16 }}>
          <div style={{ display: 'grid', gap: 12, justifyItems: 'center' }}>
            <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
              <FileText className="w-4 h-4" />
              Upload PDF
              <input
                ref={inputRef}
                type="file"
                accept="application/pdf"
                style={{ display: 'none' }}
                onChange={(e) => upload(e.target.files?.[0])}
              />
            </label>
            <p className="muted" style={{ fontSize: 12 }}>PDF only • Max 25MB</p>
            <input
              type="text"
              className="input"
              style={{ maxWidth: 320 }}
              placeholder="Search by filename..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>

          {busy && (
            <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'center' }}>
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading your PDFs…
            </div>
          )}
          {error && (
            <div style={{ color: '#f87171', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)', padding: 10, borderRadius: 12, textAlign: 'center' }}>
              {error}
            </div>
          )}

          {list.length === 0 ? (
            <div className="muted" style={{ textAlign: 'center', padding: 20 }}>No PDFs yet. Upload one to get started.</div>
          ) : (
            <div style={{ display: 'grid', gap: 12 }}>
              {filtered.map((p) => {
                const st = statusOf(p.id);
                const generating = st === 'generating';
                const ready = st === 'ready';
                const errored = st === 'error';

                const handleDelete = () => {
                  const ok = window.confirm('Delete this PDF from your library view? This cannot be undone.');
                  if (!ok) return;
                  setList((lst) => lst.filter((row) => row.id !== p.id));
                  setGenState((s) => {
                    const next = { ...s };
                    delete next[p.id];
                    return next;
                  });
                };

                return (
                  <div key={p.id} className="card" style={{ textAlign: 'left' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{p.filename || `PDF #${p.id}`}</div>
                        <div className="muted" style={{ fontSize: 12 }}>
                          Drafts: {p.draft_count ?? 0} • Approved: {p.question_count ?? 0}
                        </div>
                        <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          {generating && (
                            <span className="gen-pill" data-tip="cannot cancel generation in progress">
                              <span className="gen-dot" />
                              <span className="gen-dot" />
                              <span className="gen-dot" />
                              <span>AI generating…</span>
                            </span>
                          )}
                          {ready && <span className="pill" style={{ color: '#22c55e', borderColor: 'rgba(34,197,94,0.4)', background: 'rgba(34,197,94,0.12)' }}>Ready to review</span>}
                          {errored && <span className="pill" style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.4)', background: 'rgba(248,113,113,0.12)' }}>Generation failed</span>}
                          {st === 'idle' && !generating && !ready && !errored && <span className="pill">Idle</span>}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                        {st === 'idle' && (
                          <button
                            className="btn btn-primary"
                            onClick={() => startGeneration(p.id)}
                            disabled={busy}
                          >
                            Generate questions
                          </button>
                        )}
                        {generating && (
                          <span className="gen-pill" data-tip="cannot cancel generation in progress">
                            <span className="gen-dot" />
                            <span className="gen-dot" />
                            <span className="gen-dot" />
                            <span>Generating…</span>
                          </span>
                        )}
                        <button
                          className="btn btn-secondary"
                          onClick={() => !generating && goReview(p.id)}
                          disabled={generating}
                          title={generating ? 'Please wait until questions are generated' : undefined}
                        >
                          {ready ? 'Review drafts' : 'Open'}
                        </button>
                        <button
                          className="btn btn-ghost"
                          style={{ color: '#f87171', borderColor: 'rgba(248,113,113,0.5)' }}
                          onClick={handleDelete}
                          title="Delete this PDF from the list"
                        >
                          <Trash2 className="w-4 h-4" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
