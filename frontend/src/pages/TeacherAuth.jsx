import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, LogIn, Eye, EyeOff, Info } from 'lucide-react';

const DEMO_USER = 'teacher';
const DEMO_PASS = '1234';

export default function TeacherAuth() {
  const [username, setUsername] = useState('');
  const [pass, setPass] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const nav = useNavigate();

  const submit = (e) => {
    e.preventDefault();
    setErr('');
    setBusy(true);

    setTimeout(() => {
      if (username === DEMO_USER && pass === DEMO_PASS) {
        localStorage.setItem('teacher', DEMO_USER);
        localStorage.setItem('teacher_token', 'demo-teacher');
        nav('/teacher/library');
      } else {
        setErr('Incorrect username or password. Hint: teacher / 1234');
      }
      setBusy(false);
    }, 400);
  };

  return (
    <div className="frame" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative' }}>
      <button
        type="button"
        onClick={() => nav('/')}
        className="btn btn-ghost"
        style={{ position: 'absolute', top: 24, left: 24, fontSize: 12 }}
      >
        <ArrowLeft className="w-4 h-4" /> Back
      </button>

      <form onSubmit={submit} className="card" style={{ width: '100%', maxWidth: 420, padding: 28, textAlign: 'center' }}>
        <div style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
          <p className="pill" style={{ margin: '0 auto' }}>Host controls</p>
          <h1 className="heading">Teacher login</h1>
          <p className="muted" style={{ fontSize: 13 }}>Enter the demo credentials to start hosting.</p>
        </div>

        <div className="pill" style={{ width: 'fit-content', margin: '0 auto 14px', fontSize: 12 }}>
          <Info className="w-3 h-3" />
          Demo: <b>teacher</b> / <b>1234</b>
        </div>

        {err && (
          <div style={{ color: '#f87171', background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.25)', padding: 10, borderRadius: 10, fontSize: 12, marginBottom: 12 }}>
            {err}
          </div>
        )}

        <div style={{ display: 'grid', gap: 14 }}>
          <div style={{ textAlign: 'left', fontSize: 13, fontWeight: 600 }}>Username</div>
          <input
            className="input"
            type="text"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            placeholder="teacher"
          />

          <div style={{ display: 'grid', gap: 8 }}>
            <div style={{ textAlign: 'left', fontSize: 13, fontWeight: 600 }}>Password</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <input
                className="input"
                style={{ flex: 1 }}
                type={showPass ? 'text' : 'password'}
                value={pass}
                onChange={(e) => setPass(e.target.value)}
                required
                placeholder="1234"
              />
              <button
                type="button"
                className="btn btn-ghost"
                style={{ padding: '10px 12px' }}
                onClick={() => setShowPass((s) => !s)}
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <button
          className="btn btn-primary"
          style={{ width: '100%', marginTop: 18 }}
          disabled={busy}
        >
          <LogIn className="w-4 h-4" />
          {busy ? 'Signing in…' : 'Log in'}
        </button>
      </form>
    </div>
  );
}
