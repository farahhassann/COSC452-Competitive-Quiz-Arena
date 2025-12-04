import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { ArrowLeft, MonitorPlay, Maximize2, X, Crown } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const socket = io(API, { transports: ['websocket'] });
const SESSION_STORAGE_KEY = 'host_session';

export default function TeacherDashboard({ defaultPdfId = null, onBack }) {
  const token = localStorage.getItem('teacher_token') || '';
  const headers = useMemo(() => (token ? { Authorization: `Bearer ${token}` } : {}), [token]);
  const nav = useNavigate();

  const [pdfId, setPdfId] = useState(() => {
    if (defaultPdfId) return defaultPdfId;
    const qs = new URLSearchParams(window.location.search);
    const fromQS = Number(qs.get('pdf_id')) || null;
    const fromLS = Number(localStorage.getItem('selectedPdfId')) || null;
    return fromQS || fromLS || null;
  });

  useEffect(() => {
    if (defaultPdfId) setPdfId(defaultPdfId);
  }, [defaultPdfId]);

  const [sessionId, setSessionId] = useState(null);
  const [joinCode, setJoinCode] = useState(null);
  const [players, setPlayers] = useState([]);
  const [leaders, setLeaders] = useState([]);
  const [pairingsList, setPairingsList] = useState([]);
  const [round, setRound] = useState(0);
  const [status, setStatus] = useState('idle');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [showCodeModal, setShowCodeModal] = useState(false);
  const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
  const [showPairTip, setShowPairTip] = useState(false);

  useEffect(() => {
    if (pdfId) localStorage.setItem('selectedPdfId', String(pdfId));
  }, [pdfId]);

  // -------- SOCKET EVENTS --------
  useEffect(() => {
    const onPlayerJoin = (p) => {
      setPlayers((prev) => {
        if (prev.find((x) => x.id === p.player_id)) return prev;
        return [...prev, { id: p.player_id, display_name: p.player_name }];
      });
    };
    const onLeaders = (rows) => setLeaders(rows || []);
    const onStatus = ({ status, round }) => {
      if (status) setStatus(status);
      if (round !== undefined) setRound(round);
    };
    const onRoundStart = ({ index }) => setRound(index);
    const onPairingsUpdate = () => {
      if (sessionId) loadPairings(sessionId);
    };

    socket.on('player:join', onPlayerJoin);
    socket.on('leaderboard:update', onLeaders);
    socket.on('session:status', onStatus);
    socket.on('round:start', onRoundStart);
    socket.on('pairings:update', onPairingsUpdate);

    return () => {
      socket.off('player:join', onPlayerJoin);
      socket.off('leaderboard:update', onLeaders);
      socket.off('session:status', onStatus);
      socket.off('round:start', onRoundStart);
      socket.off('pairings:update', onPairingsUpdate);
    };
  }, [sessionId]);

  // -------- LOADERS --------
  async function loadPairings(sid) {
    try {
      const r = await fetch(`${API}/sessions/${sid}/pairings`, { headers });
      if (r.ok) {
        const j = await r.json();
        setPairingsList(j.pairs || []);
      }
    } catch {}
  }

  // auto-refresh players & leaderboard every second
  useEffect(() => {
    let interval;
    if (sessionId) {
      const fetchSnapshots = async () => {
        try {
          const [pRes, lRes] = await Promise.all([
            fetch(`${API}/sessions/${sessionId}/players`, { headers }),
            fetch(`${API}/sessions/${sessionId}/leaderboard`, { headers }),
          ]);
          if (pRes.ok) setPlayers(await pRes.json());
          if (lRes.ok) setLeaders(await lRes.json());
        } catch {}
      };
      fetchSnapshots();
      loadPairings(sessionId);
      interval = setInterval(fetchSnapshots, 1000);
    }
    return () => clearInterval(interval);
  }, [sessionId, headers]);

  // auto-refresh status/round so the page stays live without manual reload
  useEffect(() => {
    if (!sessionId) return;
    const t = setInterval(async () => {
      try {
        const r = await fetch(`${API}/sessions/${sessionId}/status`, { headers });
        if (!r.ok) return;
        const j = await r.json();
        if (j.status) setStatus(j.status);
        if (j.round !== undefined) setRound(j.round);
      } catch {}
    }, 2000);
    return () => clearInterval(t);
  }, [sessionId, headers]);

  // Persist/re-hydrate session so the dashboard stays populated after reloads/navigation
  useEffect(() => {
    if (!pdfId || sessionId) return;
    try {
      const raw = localStorage.getItem(SESSION_STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved?.sessionId || saved.pdfId !== pdfId) return;

      setSessionId(saved.sessionId);
      setJoinCode(saved.joinCode ?? null);

      fetch(`${API}/sessions/${saved.sessionId}/status`, { headers })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!j) {
            localStorage.removeItem(SESSION_STORAGE_KEY);
            return;
          }
          if (j.status) setStatus(j.status);
          if (j.round !== undefined) setRound(j.round);
        })
        .catch(() => {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        });
    } catch {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, [pdfId, sessionId, headers]);

  useEffect(() => {
    if (sessionId) {
      socket.emit('join:session', { session_id: sessionId, player_id: 0 });
    }
  }, [sessionId]);

  // -------- ACTIONS --------
  const createSession = async () => {
    if (!pdfId) return;
    setBusy(true);
    setErr('');
    try {
      const r = await fetch(`${API}/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({ title: 'Quiz Session', pdf_id: pdfId, limit: 10 }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || 'Failed to create session');

      const sid = j.session_id ?? j.id;
      setSessionId(sid);
      setJoinCode(j.join_code ?? j.code ?? String(sid));
      setStatus('lobby');
      setRound(0);
      setPlayers([]);
      setLeaders([]);
      setPairingsList([]);
      try {
        localStorage.setItem(
          SESSION_STORAGE_KEY,
          JSON.stringify({ sessionId: sid, joinCode: j.join_code ?? j.code ?? String(sid), pdfId })
        );
      } catch {}

      socket.emit('join:session', { session_id: sid, player_id: 0 });
    } catch (e) {
      console.error(e);
      setErr(e.message || 'Could not create session');
    } finally {
      setBusy(false);
    }
  };

  const generatePairings = async () => {
    if (!sessionId) return;
    setBusy(true);
    await fetch(`${API}/sessions/${sessionId}/pairings/generate`, { method: 'POST', headers });
    await loadPairings(sessionId);
    setBusy(false);
  };

  const startSession = async () => {
    if (!sessionId) return;
    setBusy(true);
    await fetch(`${API}/sessions/${sessionId}/start`, { method: 'POST', headers });
    await generatePairings();
    setBusy(false);
  };

  const nextRound = async () => {
    if (!sessionId) return;
    setBusy(true);
    await fetch(`${API}/sessions/${sessionId}/next`, { method: 'POST', headers });
    await generatePairings();
    setBusy(false);
  };

  const endSession = async () => {
    if (!sessionId) return;
    setBusy(true);
    await fetch(`${API}/sessions/${sessionId}/end`, { method: 'POST', headers });
    setStatus('ended');
    setPlayers([]);
    setLeaders([]);
    setPairingsList([]);
    setJoinCode(null);
    setSessionId(null);
    setRound(0);
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {}
    setBusy(false);
  };

  const handleBack = async () => {
    if (sessionId && status === 'live') {
      const ok = window.confirm(
        'End the current session and return to the library? This will stop the quiz for all students.'
      );
      if (!ok) return;
      await endSession();
    }

    if (onBack) {
      onBack();
    } else {
      nav('/teacher/library');
    }
  };

  // -------- UI --------
  if (!pdfId) {
    return (
      <div className="min-h-screen p-6 bg-gray-50">
        <div className="max-w-3xl mx-auto bg-white border rounded-xl p-6">
          <h1 className="text-xl font-semibold mb-2">Select a PDF first</h1>
          <p className="text-sm text-gray-600 mb-4">
            Go to the library, choose a PDF, review the generated questions, then return here to host a session.
          </p>
          <a className="underline" href="/teacher/library">Go to Library</a>
        </div>
      </div>
    );
  }

  return (

    <div className="frame centered-stack">
      <div className="card" style={{ width: '100%', maxWidth: 540, margin: '0 auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 24, padding: 32 }}>
        {/* Header / Back button */}
        <div className="flex flex-col items-center text-center gap-2 relative" style={{ minHeight: 48, width: '100%' }}>
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 px-3 py-1 rounded-full border btn-ghost text-sm"
            style={{ position: 'absolute', left: 0, top: -6 }}
          >
            <ArrowLeft className="w-4 h-4" />
            Back
          </button>
          <h1 className="text-2xl font-bold flex items-center justify-center gap-2 mt-1">
            <MonitorPlay className="w-6 h-6 text-indigo-600" />
            Live Session Dashboard
          </h1>
          {pdfId && (
            <p className="text-xs text-gray-500">
              From PDF <span className="font-semibold">#{pdfId}</span>
            </p>
          )}
        </div>

        {err && <div role="alert" className="text-sm text-red-600 border border-red-200 rounded p-2 w-full">{err}</div>}

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
          <div style={{ fontSize: 13, color: '#6b7280', fontWeight: 600, marginBottom: 2 }}>
            {pdfId && (
              <span>From PDF <span style={{ color: '#0f172a', fontWeight: 700 }}>#{pdfId}</span></span>
            )}
          </div>
          <div style={{
            display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 18,
            background: 'rgba(76,201,240,0.06)', borderRadius: 12, padding: 16, marginBottom: 8, width: '100%',
          }}>
            <button
              disabled={busy}
              className="px-4 py-2 rounded bg-black text-white disabled:opacity-60"
              onClick={createSession}
              aria-label="Create new session"
              title="Create new session"
            >
              + Create Session
            </button>
            <div className="text-sm">Session ID: <b>{sessionId ?? '—'}</b></div>
            <div className="flex items-center gap-1">
              <span className="text-sm">Join code:</span>
              <button
                className="px-3 py-1 rounded-full border bg-indigo-50 text-indigo-700 text-sm disabled:opacity-60"
                disabled={!joinCode}
                onClick={() => setShowCodeModal(true)}
                title="Session code"
              >
                Session code
              </button>
              <button
                className="ml-2 px-2 py-1 border rounded text-xs"
                disabled={!joinCode}
                onClick={() => {
                  navigator.clipboard.writeText(String(joinCode || ''));
                }}
                title="Copy join code"
                aria-label="Copy join code"
              >
                Copy
              </button>
            </div>
            <div className="text-sm">Status: <b>{status}</b></div>
            <div className="text-sm">Round: <b>{round}</b></div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button disabled={!sessionId || busy} className="px-3 py-2 rounded border" onClick={startSession} title="Start session (go live)">Start</button>
              <button disabled={!sessionId || busy} className="px-3 py-2 rounded border" onClick={nextRound} title="Advance to next round">Next</button>
              <button disabled={!sessionId || busy} className="px-3 py-2 rounded border" onClick={endSession} title="End session">End</button>
            </div>
          </div>
          <p className="text-xs text-gray-500" style={{ marginTop: 8, textAlign: 'center' }}>
            Share the <b>join code</b> with students. Players & leaderboard update automatically.
          </p>
        </div>

        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Players Box */}
          <div className="border rounded-xl p-4 w-full" style={{ marginBottom: 0, background: '#132437', color: '#f3f4f6' }}>
            <section aria-labelledby="players">
              <h2 id="players" className="font-semibold mb-2">Players</h2>
              {players.length === 0 ? (
                <div className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>Waiting for players…</div>
            ) : (
              <ul className="list-disc ml-5" style={{ color: 'inherit' }}>
                {players.map((p) => (
                  <li key={p.id} style={{ color: 'inherit' }}>{(p.display_name || p.player_name || p.name || `Player ${p.id}`)} <span className="text-xs" style={{ color: 'rgba(255,255,255,0.6)' }}>#{p.id}</span></li>
                ))}
              </ul>
            )}
            </section>
          </div>

          {/* Leaderboard Box */}
          <div className="border rounded-xl p-4 w-full" style={{ marginBottom: 0, background: '#132437', color: '#f3f4f6' }}>
            <section aria-labelledby="leaders">
              <div className="flex items-center gap-2 mb-2">
                <Crown className="w-4 h-4 text-amber-500" />
                <h2 id="leaders" className="font-semibold">Leaderboard</h2>
                <button
                  onClick={() => setShowLeaderboardModal(true)}
                  className="ml-2 px-2 py-1 border rounded text-xs"
                  title="Display leaderboard"
                >
                  Display leaderboard
                </button>
              </div>
              {leaders.length === 0 ? (
                <div className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>No scores yet.</div>
            ) : (
                <div className="grid gap-2">
                {leaders.map((r, i) => {
                  const colors = ['#dbeafe', '#fef9c3', '#dcfce7', '#ffe4e6', '#e0f2fe', '#ede9fe'];
                  const bg = colors[i % colors.length];
                  return (
                    <div
                      key={i}
                      className="flex items-center justify-between px-3 py-2 rounded-lg shadow-sm"
                      style={{ background: bg, transition: 'transform 0.2s', transform: `translateY(${i}px)`, color: '#0b1220' }}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold" style={{ color: '#374151' }}>#{i + 1}</span>
                        <span className="font-semibold">{r.player || r.player_name || r.name || 'Player'}</span>
                      </div>
                      <span className="text-sm font-bold">{r.points ?? r.score ?? 0}</span>
                    </div>
                  );
                })}
              </div>
            )}
            </section>
          </div>

          {/* Pairings Box */}
          <div className="border rounded-xl p-4 w-full relative" style={{ marginBottom: 0, background: '#132437', color: '#f3f4f6' }}>
            <section aria-labelledby="pairings">
              <h2
                id="pairings"
                className="font-semibold mb-2 inline-flex items-center gap-1 cursor-help"
                onMouseEnter={() => setShowPairTip(true)}
                onMouseLeave={() => setShowPairTip(false)}
              >
                Pairings (Round {round})
              </h2>
              {showPairTip && (
                <div className="absolute z-10 bg-white border rounded-lg shadow-md p-2 text-xs text-gray-700" style={{ right: 12, top: 8, width: 220 }}>
                  Players are paired in twos to compete head-to-head this round.
                </div>
              )}
              {pairingsList.length === 0 ? (
                <div className="text-sm" style={{ color: 'rgba(255,255,255,0.7)' }}>No pairings yet.</div>
              ) : (
                <ul className="ml-5 list-disc" style={{ color: 'inherit' }}>
                  {pairingsList.map((p, i) => (
                    <li key={i} style={{ color: 'inherit' }}>
                      {(p.A_name || p.A_player_name || `#${p.A_id}`)} vs {p.B_id ? (p.B_name || p.B_player_name || `#${p.B_id}`) : <i>BYE</i>}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </div>

      {showCodeModal && (
        <div
          onClick={() => setShowCodeModal(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 99999,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: 16,
              boxShadow: '0 20px 40px rgba(2,6,23,0.2)',
              padding: 24,
              width: 'min(720px, 96%)',
              maxHeight: '85vh',
              overflowY: 'auto',
              position: 'relative',
            }}
          >
            <button
              onClick={() => setShowCodeModal(false)}
                aria-label="Close session code"
              style={{
                position: 'absolute',
                right: 12,
                top: 12,
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                color: '#374151',
              }}
            >
              <X className="w-5 h-5" />
            </button>

            <div style={{ display: 'grid', gap: 18, alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 12, letterSpacing: '0.15em', color: '#374151', marginBottom: 8 }}>Session code</div>
                <div style={{ border: '1px solid rgba(0,0,0,0.08)', padding: '18px 20px', borderRadius: 10, background: '#f8fafc' }}>
                  <div style={{ fontSize: 44, fontWeight: 900, letterSpacing: '0.08em', color: '#0b1220' }}>{joinCode ?? '—'}</div>
                </div>
                <div style={{ marginTop: 8, fontSize: 15, color: '#0b1220', fontWeight: 700 }}>Join the session!</div>
              </div>

              <div style={{ textAlign: 'left' }}>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 10 }}>Players joined</div>
                {players.length === 0 ? (
                  <div style={{ color: '#374151' }}>No players yet.</div>
                ) : (
                  <div style={{ display: 'grid', gap: 8 }}>
                    {players.map((p) => (
                      <div
                        key={p.id}
                        style={{ border: '1px solid rgba(15,23,42,0.06)', padding: '8px 10px', borderRadius: 8, background: '#ffffff', boxShadow: 'inset 0 -1px 0 rgba(2,6,23,0.02)', color: '#0b1220' }}
                      >
                        {p.display_name || p.player_name || `#${p.id}`}
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: 14, display: 'flex', gap: 8 }}>
                  <button
                    onClick={async () => {
                      await startSession();
                      setShowCodeModal(false);
                    }}
                    disabled={!sessionId || busy}
                    style={{ padding: '8px 12px', borderRadius: 8, border: 'none', background: '#0f172a', color: '#fff', cursor: 'pointer' }}
                  >
                    Start game
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      {showLeaderboardModal && (
        <div className="modal-overlay" onClick={() => setShowLeaderboardModal(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Leaderboard</h2>
              <button onClick={() => setShowLeaderboardModal(false)} className="btn btn-ghost">Close</button>
            </div>

            <div style={{ display: 'grid', gap: 10 }}>
              {leaders.length === 0 ? (
                <div style={{ color: '#374151', fontSize: 16 }}>No scores yet.</div>
              ) : (
                leaders.map((r, i) => (
                  <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px', borderRadius: 10, background: '#f8fafc', fontSize: 20, fontWeight: 700, color: '#0b1220' }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      <span style={{ fontSize: 16, color: '#374151' }}>#{i + 1}</span>
                      <span>{r.player}</span>
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 900 }}>{r.points}</div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
