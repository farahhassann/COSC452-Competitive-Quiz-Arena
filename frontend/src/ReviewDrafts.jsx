// ./ReviewDrafts.jsx
import { useEffect, useMemo, useState } from 'react';
import { useParams, useLocation, useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

const API = import.meta?.env?.VITE_API_URL || 'http://localhost:3000';

export default function ReviewDrafts({ pdfId: pdfIdProp }) {
  const { pdfId: pdfIdFromParam } = useParams();
  const location = useLocation();
  const { search } = location;
  const nav = useNavigate();

  const pdfId = useMemo(() => {
    const fromQS = Number(new URLSearchParams(search).get('pdf_id')) || null;
    const fromState = location.state?.pdfId || null;
    const fromParam = Number(pdfIdFromParam) || null;
    const id =
      pdfIdProp ||
      fromState ||
      fromParam ||
      fromQS ||
      Number(localStorage.getItem('selectedPdfId')) ||
      null;
    return id || null;
  }, [pdfIdProp, pdfIdFromParam, search, location.state]);

  const [drafts, setDrafts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [polling, setPolling] = useState(false);
  const [error, setError] = useState('');
  const [busyAction, setBusyAction] = useState(false);

  const fetchDrafts = async (id) => {
    if (!id) return;
    setError('');
    try {
      const r = await fetch(`${API}/drafts?pdf_id=${id}`);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw new Error(j.error || `Failed to load drafts (${r.status})`);
      }
      setDrafts(Array.isArray(j) ? j : []);
    } catch (e) {
      console.error(e);
      setError(e.message || 'Failed to load drafts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!pdfId) return;
    setLoading(true);
    fetchDrafts(pdfId);
  }, [pdfId]);

  useEffect(() => {
    if (!pdfId) return;
    if (drafts.length > 0) return;
    setPolling(true);
    const t = setInterval(() => fetchDrafts(pdfId), 2000);
    return () => {
      clearInterval(t);
      setPolling(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfId, drafts.length === 0]);

  const runAction = async (fn) => {
    setBusyAction(true);
    setError('');
    try {
      await fn();
      await fetchDrafts(pdfId);
    } catch (e) {
      console.error(e);
      setError(e.message || 'Action failed');
    } finally {
      setBusyAction(false);
    }
  };

  const approve = (id) => runAction(() => fetch(`${API}/drafts/${id}/approve`, { method: 'POST' }));
  const reject = (id) => runAction(() => fetch(`${API}/drafts/${id}/reject`, { method: 'POST' }));
  const approveAll = () => runAction(() => fetch(`${API}/drafts/approveAll?pdf_id=${pdfId}`, { method: 'POST' }));
  const discardAll = () => runAction(() => fetch(`${API}/drafts/discardAll?pdf_id=${pdfId}`, { method: 'POST' }));

  if (!pdfId) {
    return (
      <div className="frame centered-stack">
        <div className="card" style={{ maxWidth: 520, display: 'grid', gap: 10 }}>
          <h1 className="heading" style={{ fontSize: '1.4rem' }}>No PDF selected</h1>
          <p className="muted" style={{ fontSize: 13 }}>Go back to the library and choose a PDF to review.</p>
          <a className="btn btn-primary" href="/teacher/library">Go to Library</a>
        </div>
      </div>
    );
  }

  return (
    <div className="frame centered-stack" style={{ position: 'relative' }}>
      <button
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-sm hover:bg-gray-50"
        onClick={() => nav('/teacher/library')}
        style={{ position: 'absolute', top: 20, left: 20 }}
      >
        <ArrowLeft className="w-3 h-3" />
        Back
      </button>
      <div className="card" style={{ width: '100%', maxWidth: 900, display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <h1 className="heading" style={{ fontSize: '1.6rem', margin: 0 }}>Review Drafts</h1>
          <button className="btn btn-primary" onClick={() => nav('/teacher/dashboard' + (pdfId ? `?pdf_id=${pdfId}` : ''))}>
            Go to Dashboard
          </button>
        </div>

        <div className="muted" style={{ fontSize: 13, display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>PDF ID: <b>{pdfId}</b></span>
          <button className="btn btn-secondary btn-sm" onClick={() => fetchDrafts(pdfId)} disabled={loading || busyAction}>
            Refresh
          </button>
        </div>

        {error && <div style={{ color: '#f87171' }}>{error}</div>}

        {loading ? (
          <div className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Spinner /> Loading drafts…
          </div>
        ) : drafts.length === 0 ? (
          <div className="muted" style={{ textAlign: 'center' }}>
            {polling ? 'Waiting for AI to finish… (refreshes automatically)' : 'No drafts found yet. If generation just started, please wait a moment.'}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn btn-primary" onClick={approveAll} disabled={busyAction}>Approve All</button>
              <button className="btn btn-secondary" onClick={discardAll} disabled={busyAction}>Discard All</button>
            </div>

            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: 10 }}>
              {drafts.map((d) => (
                <li key={d.id} className="card" style={{ textAlign: 'left' }}>
                  <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>Draft #{d.id} • Type: <b>{d.type}</b></div>
                  <div style={{ fontWeight: 700, marginBottom: 8 }}>{d.stem}</div>

                  {d.type === 'mcq' && (
                    <ol className="list-disc ml-5 text-sm space-y-1 mb-2">
                      {['choice_a','choice_b','choice_c','choice_d'].map((key, idx) => {
                        const label = String.fromCharCode(65 + idx);
                        const val = d[key];
                        if (!val) return null;
                        const isAnswer = (d.answer || '').trim().toLowerCase() === (val || '').trim().toLowerCase();
                        return (
                          <li key={key}>
                            {label}. {val} {isAnswer ? <b>(answer)</b> : null}
                          </li>
                        );
                      })}
                    </ol>
                  )}

                  {d.type === 'tf' && (
                    <div className="text-sm mb-2">Answer: <b>{(d.answer || '').toUpperCase()}</b></div>
                  )}

                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn btn-primary" onClick={() => approve(d.id)} disabled={busyAction}>Approve</button>
                    <button className="btn btn-secondary" onClick={() => reject(d.id)} disabled={busyAction}>Reject</button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}

function Spinner() {
  return <span className="inline-block w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />;
}
