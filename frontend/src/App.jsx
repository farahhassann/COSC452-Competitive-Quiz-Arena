// src/App.jsx
import { useEffect, useState } from "react";
import { io } from "socket.io-client";
import TeacherLibrary from "./pages/TeacherLibrary.jsx";
import ReviewDraftsByPdf from "./pages/ReviewDraftsByPdf.jsx";
import TeacherDashboard from "./pages/TeacherDashboard.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:3000";
const socket = io(API, { transports: ['websocket'] });

function App() {
  const [log, setLog] = useState([]);
  const [timeLeft, setTimeLeft] = useState(null);
  const [showHelp, setShowHelp] = useState(false);

  // teacher flow
  const [step, setStep] = useState("home"); // "home" | "lib" | "review" | "dash"
  const [pdfId, setPdfId] = useState(null);

  useEffect(() => {
    const onConnect = () => setLog((p) => [...p, "✅ Connected to server"]);
    const onStatus = (data) =>
      setLog((p) => [...p, `Session status: ${JSON.stringify(data)}`]);
    const onRoundStart = (data) =>
      setLog((p) => [...p, `▶️ Round ${data.round ?? data.index ?? "?"} started`]);
    const onTick = ({ timeLeft }) => setTimeLeft(timeLeft);
    const onLeaderboard = () => setLog((p) => [...p, "🏆 Leaderboard updated"]);
    const onDisconnect = () => setLog((p) => [...p, "❌ Disconnected from server"]);

    socket.on("connect", onConnect);
    socket.on("session:status", onStatus);
    socket.on("round:start", onRoundStart);
    socket.on("timer:tick", onTick);
    socket.on("leaderboard:update", onLeaderboard);
    socket.on("disconnect", onDisconnect);

    return () => {
      socket.off("connect", onConnect);
      socket.off("session:status", onStatus);
      socket.off("round:start", onRoundStart);
      socket.off("timer:tick", onTick);
      socket.off("leaderboard:update", onLeaderboard);
      socket.off("disconnect", onDisconnect);
    };
  }, []);

  // simple teacher home
  const TeacherHome = () => (
    <div className="p-6 grid gap-4">
      <h1 className="text-2xl font-semibold">Teacher Home</h1>
      <div className="grid sm:grid-cols-2 gap-4">
        <button
          className="border rounded-xl p-6 text-left hover:bg-gray-50"
          onClick={() => setStep("lib")}
        >
          <div className="text-lg font-medium">📚 PDF Library</div>
          <div className="text-sm text-gray-500">Upload PDFs and pick one to generate questions.</div>
        </button>

        <button
          className={`border rounded-xl p-6 text-left ${pdfId ? "hover:bg-gray-50" : "opacity-50 cursor-not-allowed"}`}
          onClick={() => pdfId && setStep("dash")}
          title={pdfId ? "" : "Choose a PDF first"}
        >
          <div className="text-lg font-medium">📊 Dashboard</div>
          <div className="text-sm text-gray-500">Host a session with the approved questions.</div>
        </button>
      </div>

      {pdfId && (
        <div className="text-sm text-gray-600">
          Selected PDF ID: <b>{pdfId}</b>
        </div>
      )}
    </div>
  );

  const HelpPanel = () => (
    <div className="mt-3 text-sm text-gray-700">
      <h5 className="font-medium mb-2">Quick: upload to GitHub</h5>
      <ol className="list-decimal pl-5">
        <li>Create an empty repo on github.com (no README).</li>
        <li>Run in project folder:
          <div className="bg-gray-100 rounded p-1 mt-1 text-xs">git init && git add . && git commit -m "init" && git branch -M main && git remote add origin https://github.com/USER/REPO.git && git push -u origin main</div>
        </li>
        <li>Or use GitHub Desktop: File → Add local repository → Publish repository.</li>
      </ol>

      <h5 className="font-medium mb-1 mt-2">Download / clone</h5>
      <ul className="list-disc pl-5">
        <li>Clone: <span className="bg-gray-100 rounded p-1 text-xs">git clone https://github.com/USER/REPO.git</span></li>
        <li>Or GitHub UI: Code → Download ZIP.</li>
        <li>Or zip locally (Windows): Right‑click folder → Send to → Compressed (zipped) folder.</li>
      </ul>
    </div>
  );

  let page = null;
  if (step === "home") {
    page = <TeacherHome />;
  } else if (step === "lib") {
    page = (
      <TeacherLibrary
        onChoosePdf={(id) => {
          setPdfId(id);
          setStep("review"); // go straight to review after choosing
        }}
        onBack={() => setStep("home")}
      />
    );
  } else if (step === "review") {
    page = (
      <ReviewDraftsByPdf
        pdfId={pdfId}
        onDone={() => setStep("dash")} // after approving/rejecting drafts
        onBack={() => setStep("lib")}
      />
    );
  } else if (step === "dash") {
    page = <TeacherDashboard defaultPdfId={pdfId} onBack={() => setStep("home")} />;
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="flex items-center justify-between px-4 py-3 bg-white border-b">
        <div className="flex items-center gap-3">
          <h1 className="font-semibold">🎯 Quiz Tournament Prototype</h1>
          <span className="text-sm text-gray-500">Live Timer: {timeLeft ?? "—"}s</span>
        </div>

        <div className="flex items-center gap-2 text-sm">
          <button
            className={`px-2 py-1 rounded ${step === "home" ? "bg-black text-white" : "border"}`}
            onClick={() => setStep("home")}
          >
            Home
          </button>
          <button
            className={`px-2 py-1 rounded ${step === "lib" ? "bg-black text-white" : "border"}`}
            onClick={() => setStep("lib")}
          >
            Library
          </button>
          <button
            className={`px-2 py-1 rounded ${step === "review" ? "bg-black text-white" : "border"}`}
            disabled={!pdfId}
            onClick={() => pdfId && setStep("review")}
          >
            Review
          </button>
          <button
            className={`px-2 py-1 rounded ${step === "dash" ? "bg-black text-white" : "border"}`}
            disabled={!pdfId}
            onClick={() => pdfId && setStep("dash")}
          >
            Dashboard
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto p-4 grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">{page}</div>

        {/* server event log */}
        <div className="bg-white border rounded-xl p-4">
          <h4 className="font-semibold mb-2">Server Events</h4>
          <button
            className="text-xs text-blue-600 underline mb-2"
            onClick={() => setShowHelp((s) => !s)}
          >
            {showHelp ? "Hide help" : "How to upload / download"}
          </button>
          <div className="h-80 overflow-y-auto text-sm border rounded p-2 bg-gray-50">
            {log.length === 0 ? (
              <p className="text-gray-500">No messages yet…</p>
            ) : (
              log.map((item, i) => <div key={i}>• {item}</div>)
            )}
          </div>
          {showHelp && <HelpPanel />}
        </div>
      </div>
    </div>
  );
}

export default App;
