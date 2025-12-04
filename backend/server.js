// backend/server.js
import 'dotenv/config';
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server } from 'socket.io';
import mysql from 'mysql2/promise';
import multer from 'multer';

// route factories
import makeGenerateRoutes from './routes.generate.js';
import makeQuestionRoutes from './routes.questions.js';
import makeSessionRoutes from './routes.sessions.js';
import makeDraftRoutes from './routes.drafts.js';
import makePdfRoutes from './routes.pdfs.js';

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// DB pool (top-level await is fine in Node 18+ ESM)
const db = await mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
});

// Multer for uploads
const upload = multer({ dest: 'uploads/' });

// Helper: register route arrays (supports optional r.middleware)
function registerRoutes(routeList) {
  for (const r of routeList) {
    const method = r.method?.toLowerCase();
    if (!app[method]) throw new Error(`Unknown HTTP method: ${r.method} on ${r.path}`);
    if (Array.isArray(r.middleware) && r.middleware.length) {
      app[method](r.path, ...r.middleware, r.handler);
    } else {
      app[method](r.path, r.handler);
    }
  }
}

// Register all routes
registerRoutes(makePdfRoutes(db, upload));   // 📚 PDFs library + upload
registerRoutes(makeGenerateRoutes(db));      // 🧠 PDF -> drafts via LLM
registerRoutes(makeDraftRoutes(db));         // ✍️ approve/reject drafts
registerRoutes(makeQuestionRoutes(db));      // ❓ question helpers (if any)
registerRoutes(makeSessionRoutes(db, io));   // 🧑‍🏫 sessions/tournament

// Socket.io
io.on('connection', (socket) => {
  console.log('socket connected', socket.id);

  socket.on('join:session', ({ session_id }) => {
    socket.join(`session:${session_id}`);
  });

  socket.on('disconnect', () => {
    console.log('socket disconnected', socket.id);
  });
});

// Health
app.get('/health', (_, res) => res.json({ ok: true }));

// Listen
const port = process.env.PORT || 3000;
server.listen(port, () => console.log(`✅ API running on :${port}`));
