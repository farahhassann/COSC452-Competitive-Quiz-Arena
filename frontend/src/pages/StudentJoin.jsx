import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, PlayCircle, Users } from 'lucide-react';
const API = import.meta.env.VITE_API_URL || "http://localhost:3000";

export default function StudentJoin() {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const join = async (e) => {
    e.preventDefault();
    setErr('');

    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setErr('Please enter the join code from your teacher.');
      return;
    }

    setBusy(true);
    try {
      const r = await fetch(`${API}/joinByCode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: trimmedCode, player_name: name }),
      });

      if (!r.ok) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || 'Could not join session');
      }

      const j = await r.json();
      nav(`/play/${j.session_id}/${j.player_id}`);
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="frame" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <button
        type="button"
        onClick={() => nav('/')}
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-sm hover:bg-gray-50"
        style={{ position: 'absolute', top: 20, left: 20 }}
      >
        <ArrowLeft className="w-3 h-3" />
        Back
      </button>

      <form onSubmit={join} className="card" style={{ width: '100%', maxWidth: 420, padding: 28, textAlign: 'center' }}>
          <div style={{ display: 'grid', gap: 8 }}>
            <span className="pill" style={{ width: 'fit-content', margin: '0 auto' }}>
              <Users className="w-4 h-4" /> Join the arena
            </span>
            <h1 className="heading" style={{ fontSize: '1.6rem' }}>Enter join code</h1>
          <p className="muted" style={{ fontSize: 13 }}>Join through classroom code!</p>
        </div>

        {err && (
          <div style={{ color: '#f87171', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)', padding: 10, borderRadius: 10, fontSize: 12, marginTop: 12 }}>
            {err}
          </div>
        )}

        <div style={{ display: 'grid', gap: 14, marginTop: 18 }}>
          <div style={{ textAlign: 'left', fontSize: 13, fontWeight: 600 }}>Join code</div>
          <input
            className="input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            required
            placeholder="e.g. WD8LF9"
          />

          <div style={{ textAlign: 'left', fontSize: 13, fontWeight: 600 }}>Your name</div>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            placeholder="Type your name"
          />
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 18 }}
          disabled={busy}
        >
          <PlayCircle className="w-4 h-4" />
          {busy ? 'Joining…' : 'Join quiz'}
        </button>
      </form>
    </div>
  );
}
