// src/main.jsx
import React, { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route, useNavigate, useParams } from 'react-router-dom';

import App from './App';
import Landing from './pages/Landing';
import TeacherAuth from './pages/TeacherAuth';
import TeacherDashboard from './pages/TeacherDashboard';
import StudentJoin from './pages/StudentJoin';
import Play from './pages/Play';
import ReviewDrafts from './ReviewDrafts';
import TeacherLibrary from './pages/TeacherLibrary';

import './index.css';

function BrandBanner() {
  return (
    <div className="brand-banner">
      Competitive Quiz Arena
    </div>
  );
}

function useGlobalClickTone() {
  useEffect(() => {
    const playTone = () => {
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 420;
        gain.gain.setValueAtTime(0.12, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.12);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.12);
      } catch {
        // ignore audio errors (e.g., autoplay restrictions)
      }
    };

    const handler = (e) => {
      const btn = e.target.closest && e.target.closest('button');
      if (btn) playTone();
    };
    document.addEventListener('click', handler);
    return () => document.removeEventListener('click', handler);
  }, []);
}

function useRequireTeacher() {
  const nav = useNavigate();
  useEffect(() => {
    const teacher = localStorage.getItem('teacher');
    if (!teacher) nav('/teacher');
  }, [nav]);
  return true;
}

function TeacherLibraryRoute() {
  useRequireTeacher();
  const nav = useNavigate();
  return (
    <TeacherLibrary
      onBack={() => nav('/')}
      onChoosePdf={(id) => {
        localStorage.setItem('selectedPdfId', String(id));
        nav(`/teacher/review/${id}`);
      }}
    />
  );
}

function ReviewDraftsRoute() {
  useRequireTeacher();
  const nav = useNavigate();
  const { pdfId } = useParams();
  const pdfFromState = history.state?.usr?.pdfId;
  // Reuse your existing ReviewDrafts component, but drive it with the route param via querystring or prop.
  // If your ReviewDrafts reads pdf_id from the querystring, this push keeps it compatible:
  return <ReviewDrafts pdfId={Number(pdfFromState ?? pdfId)} />;
}

function TeacherDashboardRoute() {
  useRequireTeacher();
  return <TeacherDashboard />;
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrandBanner />
    <BrowserRouter>
      <GlobalSounds />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/teacher" element={<TeacherAuth />} />
        <Route path="/teacher/library" element={<TeacherLibraryRoute />} />
        <Route path="/teacher/review/:pdfId" element={<ReviewDraftsRoute />} />
        
        <Route path="/teacher/dashboard" element={<TeacherDashboardRoute />} />
        <Route path="/student" element={<StudentJoin />} />
        <Route path="/play/:sessionId/:playerId" element={<Play />} />
        {/* keep existing dev routes */}
        <Route path="/dev" element={<App />} />
      </Routes>
    </BrowserRouter>
    <HelpButton />
  </React.StrictMode>
);

function GlobalSounds() {
  useGlobalClickTone();
  return null;
}

function HelpButton() {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <button
        aria-label="Help"
        title="Help & documentation"
        className="help-button"
        onClick={() => setOpen((s) => !s)}
      >
        i
      </button>

      {open && (
        <div className="modal-overlay" onClick={() => setOpen(false)}>
          <div className="modal-box" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 720 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h3 style={{ margin: 0 }}>Help & Documentation</h3>
              <button className="btn btn-ghost" onClick={() => setOpen(false)} aria-label="Close help">Close</button>
            </div>

            <section style={{ marginBottom: 12 }}>
              <h4 style={{ margin: '6px 0' }}>1. Goal of the game</h4>
              <p className="muted">Host quizzes generated from PDFs. Students join with a session code to answer questions in rounds and compete for points on the leaderboard.</p>
            </section>

            <section style={{ marginBottom: 12 }}>
              <h4 style={{ margin: '6px 0' }}>2. How to play / use</h4>
              <ol className="muted">
                <li>As a teacher: Go to the library, select a PDF and review questions.</li>
                <li>Create a session, share the join code with students, then Start the session.</li>
                <li>Advance rounds with Next. Students answer questions; the leaderboard updates automatically.</li>
              </ol>
            </section>

            <section>
              <h4 style={{ margin: '6px 0' }}>3. Report a problem</h4>
              <p className="muted">Email one of the contacts below with details:</p>
              <ul>
                <li><a href="mailto:10001366@ku.ac.ae">10001366@ku.ac.ae</a></li>
                <li><a href="mailto:100060665@ku.ac.ae">100060665@ku.ac.ae</a></li>
                <li><a href="mailto:100060382@ku.ac.ae">100060382@ku.ac.ae</a></li>
                <li><a href="mailto:100060812@ku.ac.ae">100060812@ku.ac.ae</a></li>
              </ul>
            </section>
          </div>
        </div>
      )}
    </>
  );
}
