// backend/routes.generate.js
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// pdf-parse (CJS)
const pdfParse = require('pdf-parse');
if (typeof pdfParse !== 'function') {
  throw new Error('pdf-parse did not export a function — use pdf-parse@1.1.1.');
}

const OLLAMA_URL = process.env.OLLAMA_URL ?? 'http://localhost:11434';
const MAX_CHUNKS = Number(process.env.MAX_CHUNKS ?? 4);
const CHUNK_LEN  = Number(process.env.CHUNK_LEN ?? 800);

function chunkText(text, maxLen = CHUNK_LEN) {
  const parts = text.split(/\n\s*\n|\r\n\r\n/);
  const chunks = [];
  let buf = '';
  for (const p of parts) {
    if ((buf + ' ' + p).length > maxLen) { if (buf) chunks.push(buf.trim()); buf = p; }
    else { buf += (buf ? ' ' : '') + p; }
  }
  if (buf) chunks.push(buf.trim());
  return chunks.filter(c => c.length > 60);
}

function extractJSONArray(s) {
  if (!s || typeof s !== 'string') return null;
  const start = s.indexOf('[');
  const end = s.lastIndexOf(']');
  if (start === -1 || end === -1 || end <= start) return null;
  try { return JSON.parse(s.slice(start, end + 1)); } catch { return null; }
}

async function llamaGenerate(chunk, { itemsPerChunk = 2 } = {}) {
  const system = `You are an assessment author. Output ONLY a JSON array of items like:
[
  {
    "type": "mcq",
    "stem": "Question text...",
    "choices": ["A", "B", "C", "D"],
    "answer": "B"
  },
  {
    "type": "tf",
    "stem": "Statement that is either true or false.",
    "answer": "T"
  }
]

STRICT RULES:
- Only two types are allowed: "mcq" and "tf".
- For "mcq":
  - Include keys: type, stem, choices, answer.
  - choices MUST be an array of EXACTLY 4 short options (strings).
  - answer MUST be exactly one of the 4 choices.
- For "tf":
  - Include keys: type, stem, answer.
  - Do NOT include a "choices" field for tf items.
  - answer MUST be either "T" or "F" (you may internally decide if the statement is true or false).
- NEVER create options like "Unknown", "Unsure", "Not sure", etc.
- Every item MUST have a non-empty "stem" and a valid "answer".`;

  const prompt = `${system}

Source:
${chunk}

Instructions:
- Emit ${itemsPerChunk} items (as many as possible up to ${itemsPerChunk}).
- No explanations, no commentary, no markdown.
- Output ONLY a single JSON array as shown above.
- Stems should be concise and clearly tied to the source text.`;

  const res = await fetch(`${OLLAMA_URL}/api/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: process.env.OLLAMA_MODEL ?? 'llama3',
      prompt,
      options: { temperature: 0.2 },
      stream: false
    })
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Ollama error ${res.status}: ${msg}`);
  }

  const data = await res.json().catch(() => ({}));
  const arr = extractJSONArray(data?.response) ?? [];
  return Array.isArray(arr) ? arr : [];
}


export default function makeGenerateRoutes(db) {
  return [
    {
      method: 'post',
      path: '/generate',
      handler: async (req, res) => {
        try {
          // NEW: knobs from the request body
          const { pdf_id, count, items_per_chunk, max_chunks } = req.body || {};
          if (!pdf_id) return res.status(400).json({ error: 'pdf_id required' });

          const TARGET = Math.max(0, Number(count) || 0);                 // 0 = no target, generate as many as prompt allows
          const ITEMS_PER_CHUNK_REQ = Math.max(1, Number(items_per_chunk) || 2);
          const MAX_CHUNKS_EFF = Math.max(1, Number(max_chunks) || MAX_CHUNKS);

          // Look up the file path from DB
          const [[row]] = await db.query(`SELECT path, filename FROM pdfs WHERE id=?`, [pdf_id]);
          if (!row) return res.status(404).json({ error: 'PDF not found' });
          if (!row.path) return res.status(400).json({ error: 'PDF path missing in DB for this id' });
          if (!fs.existsSync(row.path)) {
            return res.status(404).json({ error: `File not found on disk: ${row.path}` });
          }

          // Parse PDF
          const buffer = fs.readFileSync(row.path);
          const parsed = await pdfParse(buffer);
          const allChunks = chunkText(parsed.text);
          let chunks = allChunks.slice(0, MAX_CHUNKS_EFF);

          // Simple heuristics to try to hit the target count
          let inserted = 0;
          const seen = new Set();
          const norm = (s) => (s || '').toLowerCase().replace(/\s+/g, ' ').trim();

          for (let i = 0; i < chunks.length; i++) {
            // If caller provided a target, compute remaining-per-chunk
            const remainingChunks = Math.max(1, chunks.length - i);
            let perChunk = ITEMS_PER_CHUNK_REQ;
            if (TARGET) {
              const remainingNeeded = Math.max(0, TARGET - inserted);
              perChunk = Math.min(
                12, // safety cap per generation to avoid mega JSON
                Math.max(ITEMS_PER_CHUNK_REQ, Math.ceil(remainingNeeded / remainingChunks))
              );
            }

                       const items = await llamaGenerate(chunks[i], { itemsPerChunk: perChunk });

            for (const raw of items) {
              const stem = (raw?.stem || '').trim();
              if (!stem) continue; // must have a stem

              const key = norm(stem);
              if (!key || seen.has(key)) continue;
              seen.add(key);

              const type = String(raw?.type || '').toLowerCase().trim();

              // ---------- MCQ VALIDATION -----------------------------------
              if (type === 'mcq') {
                const choices = Array.isArray(raw?.choices) ? raw.choices.map(c => String(c ?? '').trim()) : [];
                const filtered = choices.filter(c => c.length > 0);

                // Require EXACTLY 4 non-empty choices
                if (filtered.length !== 4) continue;

                const ans = (raw?.answer ?? '').toString().trim();
                if (!ans) continue;

                // answer must match one of the 4 choices exactly
                if (!filtered.includes(ans)) continue;

                await db.query(
                  `INSERT INTO question_drafts (pdf_id, type, stem, choice_a, choice_b, choice_c, choice_d, answer, status)
                   VALUES (?,?,?,?,?,?,?,?, 'draft')`,
                  [
                    pdf_id,
                    'mcq',
                    stem,
                    filtered[0],
                    filtered[1],
                    filtered[2],
                    filtered[3],
                    ans
                  ]
                );
                inserted++;
              }

              // ---------- TRUE/FALSE VALIDATION ----------------------------
              else if (type === 'tf') {
                let ans = (raw?.answer ?? '').toString().trim();
                if (!ans) continue;

                // Normalise variants like "True", "true", "T", "False", etc.
                const first = ans[0]?.toLowerCase();
                if (first === 't') ans = 'T';
                else if (first === 'f') ans = 'F';
                else continue; // invalid → skip

                await db.query(
                  `INSERT INTO question_drafts (pdf_id, type, stem, answer, status)
                   VALUES (?,?,?,?, 'draft')`,
                  [pdf_id, 'tf', stem, ans]
                );
                inserted++;
              }

              // ignore any other types

              if (TARGET && inserted >= TARGET) break;
            }

            if (TARGET && inserted >= TARGET) break;
          }

          res.json({
            ok: true,
            pdf_id,
            chunks: chunks.length,
            inserted,
            target: TARGET || undefined,
            max_chunks_used: MAX_CHUNKS_EFF,
            items_per_chunk_requested: ITEMS_PER_CHUNK_REQ
          });
        } catch (err) {
          console.error('Error in /generate:', err);
          res.status(500).json({ error: String(err?.message || err) });
        }
      }
    }
  ];
}
