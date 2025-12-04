// backend/routes.pdfs.js
export default function makePdfRoutes(db, upload) {
  return [
    // GET /pdfs -> list PDFs with counts
    {
      method: 'get',
      path: '/pdfs',
      handler: async (_req, res) => {
        const [rows] = await db.query(`
          SELECT
            p.id,
            p.filename,
            p.path,
            p.uploaded_at,
            (SELECT COUNT(*) FROM question_drafts d WHERE d.pdf_id=p.id AND d.status='draft')  AS draft_count,
            (SELECT COUNT(*) FROM questions q       WHERE q.pdf_id=p.id)                       AS question_count
          FROM pdfs p
          ORDER BY p.id DESC
        `);
        res.json(rows);
      }
    },

    // POST /pdfs/upload (multipart form, field name: "file")
    {
      method: 'post',
      path: '/pdfs/upload',
      middleware: [upload.single('file')],
      handler: async (req, res) => {
        if (!req.file) return res.status(400).json({ error: 'file required' });

        // Persist originalname + on-disk path (multer gives us req.file.path)
        const originalname = req.file.originalname;
        const storedPath   = req.file.path; // e.g. "uploads/xyz123.pdf"

        // Ensure your table has columns: filename VARCHAR, path VARCHAR, uploaded_at DATETIME DEFAULT NOW()
        const [r] = await db.query(
          'INSERT INTO pdfs (filename, path, uploaded_at) VALUES (?, ?, NOW())',
          [originalname, storedPath]
        );

        res.json({
          ok: true,
          id: r.insertId,          // <— use "id" (short and consistent)
          filename: originalname,
          path: storedPath
        });
      }
    },

    // (Optional) POST /pdfs/:id/generate — now just convenience proxy to /generate { pdf_id }
    {
      method: 'post',
      path: '/pdfs/:id/generate',
      handler: async (req, res) => {
        const pdf_id = Number(req.params.id);
        if (!pdf_id) return res.status(400).json({ error: 'valid :id required' });
        // Clients can call /generate directly; keeping this for convenience.
        res.json({ ok: true, next: 'POST /generate with { pdf_id }' });
      }
    },

    // GET /drafts?pdf_id=.. -> list drafts for that PDF
    {
      method: 'get',
      path: '/drafts',
      handler: async (req, res) => {
        const pdf_id = Number(req.query.pdf_id);
        if (!pdf_id) return res.status(400).json({ error: 'pdf_id required' });
        const [rows] = await db.query(
          `SELECT * FROM question_drafts WHERE pdf_id=? AND status='draft' ORDER BY id ASC`,
          [pdf_id]
        );
        res.json(rows);
      }
    },

    // POST /drafts/:id/approve
    {
      method: 'post',
      path: '/drafts/:id/approve',
      handler: async (req, res) => {
        const id = Number(req.params.id);
        const [[d]] = await db.query(`SELECT * FROM question_drafts WHERE id=?`, [id]);
        if (!d) return res.status(404).json({ error: 'draft not found' });

        await db.query(
          `INSERT INTO questions (pdf_id, type, stem, choice_a, choice_b, choice_c, choice_d, answer, status)
           VALUES (?,?,?,?,?,?,?,?, 'approved')`,
          [d.pdf_id, d.type, d.stem, d.choice_a, d.choice_b, d.choice_c, d.choice_d, d.answer]
        );
        await db.query(`UPDATE question_drafts SET status='approved' WHERE id=?`, [id]);
        res.json({ ok: true });
      }
    },

    // POST /drafts/:id/reject
   // POST /drafts/:id/reject  -> permanently delete a single draft
{
  method: 'post',
  path: '/drafts/:id/reject',
  handler: async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      return res.status(400).json({ error: 'invalid draft id' });
    }

    const [info] = await db.query(
      `DELETE FROM question_drafts WHERE id=?`,
      [id]
    );

    if (info.affectedRows === 0) {
      return res.status(404).json({ error: 'draft not found' });
    }

    res.json({ ok: true, deleted: info.affectedRows });
  }
},


    // POST /drafts/approveAll?pdf_id=...
    {
      method: 'post',
      path: '/drafts/approveAll',
      handler: async (req, res) => {
        const pdf_id = Number(req.query.pdf_id);
        if (!pdf_id) return res.status(400).json({ error: 'pdf_id required' });
        const [rows] = await db.query(
          `SELECT * FROM question_drafts WHERE pdf_id=? AND status='draft'`,
          [pdf_id]
        );
        for (const d of rows) {
          await db.query(
            `INSERT INTO questions (pdf_id, type, stem, choice_a, choice_b, choice_c, choice_d, answer, status)
             VALUES (?,?,?,?,?,?,?,?, 'approved')`,
            [d.pdf_id, d.type, d.stem, d.choice_a, d.choice_b, d.choice_c, d.choice_d, d.answer]
          );
        }
        await db.query(
          `UPDATE question_drafts SET status='approved' WHERE pdf_id=? AND status='draft'`,
          [pdf_id]
        );
        res.json({ ok: true, count: rows.length });
      }
    },

    // POST /drafts/discardAll?pdf_id=...
  // POST /drafts/discardAll?pdf_id=...  -> permanently delete all drafts for this PDF
{
  method: 'post',
  path: '/drafts/discardAll',
  handler: async (req, res) => {
    const pdf_id = Number(req.query.pdf_id);
    if (!pdf_id) {
      return res.status(400).json({ error: 'pdf_id required' });
    }

    const [info] = await db.query(
      `DELETE FROM question_drafts WHERE pdf_id=? AND status='draft'`,
      [pdf_id]
    );

    res.json({ ok: true, deleted: info.affectedRows });
  }
},

  ];
}
