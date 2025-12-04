// src/pages/Landing.jsx
import { useNavigate } from 'react-router-dom';
import { GraduationCap, User2 } from 'lucide-react';

export default function Landing() {
  const nav = useNavigate();

  return (
    <div className="frame" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div className="card" style={{ width: '100%', maxWidth: 420, padding: 32, textAlign: 'center' }}>
        <div style={{ display: 'grid', gap: 8 }}>
          <span className="pill" style={{ width: 'fit-content', margin: '0 auto' }}>Competitive quiz arena</span>
          <h1 className="heading">Competitive Quiz Arena</h1>
          <p className="muted" style={{ fontSize: 14 }}>Learn and compete with classmates!</p>
        </div>

        <div style={{ display: 'grid', gap: 12, marginTop: 24 }}>
          <button
            className="btn btn-primary"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
            onClick={() => nav('/teacher')}
          >
            <GraduationCap className="w-5 h-5" />
            I’m a Teacher
          </button>

          <button
            className="btn btn-secondary"
            style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}
            onClick={() => nav('/student')}
          >
            <User2 className="w-5 h-5" />
            I’m a Student
          </button>
        </div>
      </div>
    </div>
  );
}
