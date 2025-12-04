import { useEffect, useState, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { ArrowLeft, Hourglass, Award, PlayCircle } from 'lucide-react';

const API = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const socket = io(API, { transports: ['websocket'] });

export default function Play() {
  const { sessionId, playerId } = useParams();
  const session_id = Number(sessionId);
  const player_id = Number(playerId);
  const nav = useNavigate();

  const [sessionStatus, setSessionStatus] = useState('checking');
  const [index, setIndex] = useState(0);
  const [totalRounds, setTotalRounds] = useState(null);
  const [q, setQ] = useState(null);
  const [answer, setAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [awaitingOpp, setAwaitingOpp] = useState(false);
  const [opp, setOpp] = useState(null);
  const [pairResult, setPairResult] = useState(null);
  const [leaders, setLeaders] = useState([]);
  const [feedback, setFeedback] = useState('');

  const answeredRoundRef = useRef(null); // track which round we submitted
  const questionStartRef = useRef(Date.now());

  useEffect(() => {
    socket.emit('join:session', { session_id, player_id });
  }, [session_id, player_id]);

  // initial status
  useEffect(() => {
    (async () => {
      const r = await fetch(`${API}/sessions/${session_id}/status`);
      const j = await r.json();
      if (!r.ok) { setSessionStatus('ended'); return; }
      setSessionStatus(j.status || 'lobby');
      setIndex(j.round ?? 0);
      setTotalRounds(j.total_rounds ?? null);
      if (j.status === 'live') {
        await Promise.all([fetchQ(j.round ?? 0), fetchOpponent(j.round ?? 0)]);
      }
    })();
  }, [session_id]);

  // periodic status/leaderboard refresh so players see changes without manual reload
  useEffect(() => {
    const t = setInterval(async () => {
      try {
        const r = await fetch(`${API}/sessions/${session_id}/status`);
        if (!r.ok) return;
        const j = await r.json();
        if (j.status) setSessionStatus(j.status);
        if (j.round !== undefined) setIndex(j.round);
        if (j.total_rounds !== undefined) setTotalRounds(j.total_rounds);
        if (j.status === 'live') {
          fetchQ(j.round ?? 0);
          fetchOpponent(j.round ?? 0);
        }
      } catch {}
    }, 2500);
    return () => clearInterval(t);
  }, [session_id]);

  // socket listeners
  useEffect(() => {
    const onStatus = async ({ status, round }) => {
      if (status) setSessionStatus(status);
      if (round !== undefined) setIndex(round);
      setAnswer(''); setSubmitted(false); setAwaitingOpp(false); setPairResult(null); setFeedback('');
      if (status === 'live') {
        await Promise.all([fetchQ(round ?? 0), fetchOpponent(round ?? 0)]);
      }
    };

    const onRoundStart = async ({ index }) => {
      setIndex(index);
      setAnswer(''); setSubmitted(false); setAwaitingOpp(false); setPairResult(null); setFeedback('');
      await Promise.all([fetchQ(index), fetchOpponent(index)]);
    };
    const onLeaders = rows => setLeaders(rows || []);
    const onPair = (payload) => {
      if (payload.round !== index) return;
      const meInPair = payload.A.id === player_id || payload.B.id === player_id;
      if (!meInPair) return;
      setPairResult(payload);
      setAwaitingOpp(false);
    };

    socket.on('session:status', onStatus);
    socket.on('round:start', onRoundStart);
    socket.on('leaderboard:update', onLeaders);
    socket.on('pair:result', onPair);

    return () => {
      socket.off('session:status', onStatus);
      socket.off('round:start', onRoundStart);
      socket.off('leaderboard:update', onLeaders);
      socket.off('pair:result', onPair);
    };
  }, [index, player_id, session_id]);

  // Listen for pairings:update so the student refetches their opponent
  useEffect(() => {
    const onPairingsUpdate = () => fetchOpponent(index);
    socket.on('pairings:update', onPairingsUpdate);
    return () => socket.off('pairings:update', onPairingsUpdate);
  }, [index]);

  // fallback leaderboard polling to keep it live
  useEffect(() => {
    const loadLeaders = async () => {
      try {
        const r = await fetch(`${API}/sessions/${session_id}/leaderboard`);
        if (r.ok) setLeaders(await r.json());
      } catch {}
    };
    loadLeaders();
    const t = setInterval(loadLeaders, 2500);
    return () => clearInterval(t);
  }, [session_id]);


  const fetchQ = async (idx) => {
    const r = await fetch(`${API}/sessions/${session_id}/question?index=${idx}`);
    const j = await r.json();
    if (r.ok) {
      setQ(j.question);
      setAnswer('');
      setSubmitted(false);
      setAwaitingOpp(false);
      questionStartRef.current = Date.now();
    }
  };

  const fetchOpponent = async (idx) => {
    const r = await fetch(`${API}/sessions/${session_id}/opponent?player_id=${player_id}&round=${idx}`);
    const j = await r.json();
    setOpp(j.opponent); // {id,name} or null (bye)
  };

  const playSelectTone = (freq = 520) => {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.18);
    } catch {}
  };

  const handleSelect = (val) => {
    if (submitted) return;
    setAnswer(val);
    setFeedback(`Locked in ${val}`);
    playSelectTone(560);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!q || submitted || !answer) return;

    const elapsedMs = Math.max(0, Date.now() - (questionStartRef.current || Date.now()));

    const r = await fetch(`${API}/sessions/${session_id}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        player_id,
        question_id: q.id,
        answer,
        index,
        time_ms: elapsedMs
      })
    });
    const j = await r.json();

    if (!r.ok) {
      if (j?.error === 'already submitted') {
        setSubmitted(true);
        setAwaitingOpp(false);
      }
      return;
    }

    setSubmitted(true);
    setAwaitingOpp(true);
    setFeedback(j.correct ? 'Correct! Nice job.' : 'Sent! Waiting for results.');
  };

  // ---------- UI states ----------
  if (sessionStatus === 'checking' || sessionStatus === 'lobby') {
    return (
      <div className="frame centered-stack" style={{ position: 'relative', overflow: 'hidden' }}>
        <style>{`
          @keyframes floatDots { 0% { transform: translateY(0); } 50% { transform: translateY(-8px);} 100% { transform: translateY(0);} }
          @keyframes pulseBar { 0% { width: 10%; opacity: 0.6;} 50% { width: 70%; opacity: 1;} 100% { width: 20%; opacity: 0.7;} }
        `}</style>
        <button
          type="button"
          onClick={() => nav('/student')}
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-sm hover:bg-gray-50"
          style={{ position: 'absolute', left: 20, top: 20 }}
        >
          <ArrowLeft className="w-3 h-3" />
          Leave
        </button>
        <div className="card" style={{ maxWidth: 520, width: '100%', textAlign: 'center', position: 'relative' }}>
          <div className="pill" style={{ justifyContent: 'center', marginBottom: 10 }}>
            <Hourglass className="w-4 h-4" /> Waiting Room
          </div>
          <h1 className="heading" style={{ fontSize: '1.8rem' }}>Get Ready!</h1>
          <p className="muted" style={{ fontSize: 14, marginBottom: 10 }}>Your host will start the quiz any moment.</p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, margin: '12px 0' }}>
            {[1,2,3].map((n) => (
              <span key={n} style={{ width: 12, height: 12, borderRadius: '999px', background: '#6366f1', animation: 'floatDots 1.2s ease-in-out infinite', animationDelay: `${n * 0.15}s` }} />
            ))}
          </div>
          <div style={{ background: '#f3f4f6', borderRadius: 999, height: 8, overflow: 'hidden', position: 'relative' }}>
            <div style={{ background: 'linear-gradient(90deg,#6366f1,#22d3ee)', height: '100%', borderRadius: 999, animation: 'pulseBar 1.6s ease-in-out infinite' }} />
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: 13 }}>We are pairing players and loading your first question.</p>
        </div>
      </div>
    );
  }

  if (sessionStatus === 'ended') {
    const placementIndex = leaders.findIndex((r) => Number(r.player_id) === player_id);
    const placementLabel = placementIndex >= 0 ? placementIndex + 1 : 'outside top 10';
    return (
      <div className="frame centered-stack">
        <style>{`
          @keyframes bounceText { 0%,100% { transform: translateY(0);} 50% { transform: translateY(-6px);} }
        `}</style>
        <div className="card" style={{ maxWidth: 440 }}>
          <div style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
            <div className="pill">
              <Award className="w-4 h-4" /> Session ended
            </div>
            <h1 className="heading" style={{ fontSize: '1.6rem', animation: 'bounceText 1.4s ease-in-out infinite' }}>Thanks for playing</h1>
            <div className="muted" style={{ fontSize: 14 }}>
              You finished <b>{placementLabel}</b> on the leaderboard.
            </div>
            <div style={{ display: 'grid', gap: 6, width: '100%' }}>
              <p className="muted" style={{ fontSize: 13 }}>Top players</p>
              {leaders.length === 0 ? (
                <div className="muted">See you next time.</div>
              ) : (
                <ol style={{ textAlign: 'left', paddingLeft: 18 }}>
                  {leaders.map((r, i) => (
                    <li key={i}>
                      <span className="muted">{i + 1}.</span> <b>{r.player}</b> • {r.points} pts
                    </li>
                  ))}
                </ol>
              )}
            </div>
            {/* removed: Screen is alive message; bounce effect moved to heading above */}
            <button className="btn btn-secondary" onClick={() => nav('/student')}>Back</button>
          </div>
        </div>
      </div>
    );
  }

  // live quiz screen
  const meIsA = pairResult && pairResult.A.id === player_id;
  const myStats = pairResult ? (meIsA ? pairResult.A : pairResult.B) : null;
  const oppStats = pairResult ? (meIsA ? pairResult.B : pairResult.A) : null;
  const questionProgress = `${index + 1}/${totalRounds ?? '?'}`;
  const displayTimer = 60;

  // If submitted and awaiting opponent, show waiting screen
  if (submitted && awaitingOpp) {
    return (
      <div className="frame centered-stack" style={{ position: 'relative', paddingTop: 60 }}>
        <style>{`
          @keyframes floatDots { 0% { transform: translateY(0); } 50% { transform: translateY(-8px);} 100% { transform: translateY(0);} }
        `}</style>
        <button
          type="button"
          className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-sm hover:bg-gray-50"
          style={{ position: 'absolute', top: 20, left: 20 }}
          onClick={() => nav('/student')}
        >
          <ArrowLeft className="w-3 h-3" />
          Back
        </button>
        <div className="card" style={{ maxWidth: 520, width: '100%', textAlign: 'center' }}>
          <div className="pill" style={{ justifyContent: 'center', marginBottom: 10 }}>
            <Hourglass className="w-4 h-4" /> Submitted
          </div>
          <h1 className="heading" style={{ fontSize: '1.8rem', marginBottom: 12 }}>Waiting for opponent</h1>
          <p className="muted" style={{ fontSize: 14, marginBottom: 20 }}>
            Your answer has been submitted. Waiting for your opponent to finish…
          </p>
          <div style={{ display: 'flex', justifyContent: 'center', gap: 8, margin: '20px 0' }}>
            {[1,2,3].map((n) => (
              <span key={n} style={{ width: 12, height: 12, borderRadius: '999px', background: '#6366f1', animation: 'floatDots 1.2s ease-in-out infinite', animationDelay: `${n * 0.15}s` }} />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="frame centered-stack" style={{ position: 'relative', paddingTop: 60 }}>
      <button
        type="button"
        className="inline-flex items-center gap-2 px-3 py-1 rounded-full border bg-white text-sm hover:bg-gray-50"
        style={{ position: 'absolute', top: 20, left: 20 }}
        onClick={() => nav('/student')}
      >
        <ArrowLeft className="w-3 h-3" />
        Back
      </button>

      <div style={{ width: '100%', maxWidth: 760, display: 'grid', gap: 16, textAlign: 'center' }}>
        <div className="card">
          <div style={{ display: 'grid', gap: 6 }}>
            <span className="pill" style={{ justifySelf: 'center' }}>
              <PlayCircle className="w-4 h-4" /> Session #{session_id}
            </span>
            <h1 className="heading" style={{ fontSize: '1.6rem' }}>
              Question {index + 1}
            </h1>
            <p className="muted" style={{ fontSize: 13 }}>
              Timer: {displayTimer}s • Opponent: <b>{opp ? opp.name : 'BYE'}</b>
            </p>
          </div>
        </div>

        <div className="card" style={{ textAlign: 'left' }}>
          {!q ? (
            <div className="muted" style={{ textAlign: 'center' }}>Loading…</div>
          ) : (
            <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
              <div style={{ fontWeight: 800, fontSize: '1.4rem', lineHeight: 1.3 }}>{q.stem}</div>
              {q.type === 'mcq' && (
                <div style={{ display: 'grid', gap: 10 }}>
                  {['choice_a','choice_b','choice_c','choice_d'].map((k, i) => (
                    q[k] ? (
                      <div
                        key={k}
                        className={`answer-option ${answer === 'ABCD'[i] ? 'selected' : ''}`}
                        onClick={() => handleSelect('ABCD'[i])}
                      >
                        <span style={{ fontWeight: 700 }}>{'ABCD'[i]}.</span>
                        <span>{q[k]}</span>
                      </div>
                    ) : null
                  ))}
                </div>
              )}
              {q.type === 'tf' && (
                <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fit,minmax(140px,1fr))' }}>
                  {['T','F'].map((val) => (
                    <div
                      key={val}
                      className={`answer-option ${answer === val ? 'selected' : ''}`}
                      onClick={() => handleSelect(val)}
                    >
                      <span style={{ fontWeight: 700 }}>{val === 'T' ? 'True' : 'False'}</span>
                    </div>
                  ))}
                </div>
              )}

              {feedback && <div className="muted">{feedback}</div>}

              <div style={{ display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'center' }}>
                <button disabled={!answer || submitted} className="btn btn-primary">
                  Submit
                </button>
              </div>
            </form>
          )}

          {pairResult && (
            <div className="card" style={{ marginTop: 14, textAlign: 'center' }}>
              <div className="heading" style={{ fontSize: '1.1rem' }}>Round result</div>
              <div className="muted" style={{ fontSize: 13 }}>
                You: {myStats.corr} correct • {myStats.time} ms<br />
                Opponent: {oppStats.corr} correct • {oppStats.time} ms
              </div>
            </div>
          )}
        </div>

        <div className="card">
          <h2 className="heading" style={{ fontSize: '1.2rem', marginBottom: 8 }}>Leaderboard</h2>
          {leaders.length === 0 ? <div className="muted">No scores yet.</div> : (
            <div className="grid gap-2">
              {leaders.map((r, i) => {
                const colors = ['#dbeafe', '#fef9c3', '#dcfce7', '#ffe4e6', '#e0f2fe', '#ede9fe'];
                const bg = colors[i % colors.length];
                return (
                  <div key={i} style={{ background: bg, borderRadius: 12, padding: '8px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-gray-600">#{i + 1}</span>
                      <span className="font-semibold">{r.player}</span>
                    </div>
                    <span className="text-sm font-bold">{r.points}</span>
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
