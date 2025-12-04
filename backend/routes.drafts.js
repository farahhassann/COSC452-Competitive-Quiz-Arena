// backend/routes.drafts.js
export default function makeDraftRoutes(db) {
  return [
    // List drafts for review
    {
      method: 'get',
      path: '/drafts',
      handler: async (_req, res) => {
        const [rows] = await db.query(
          `SELECT id, pdf_id, type, stem, choice_a, choice_b, choice_c, choice_d, answer
             FROM question_drafts
             ORDER BY id DESC
             LIMIT 200`
        );
        res.json(rows);
      }
    },

    // Approve a single draft -> insert into questions, then remove the draft
    {
      method: 'post',
      path: '/drafts/:id/approve',
      handler: async (req, res) => {
        const id = Number(req.params.id);
        if (!Number.isFinite(id)) return res.status(400).json({ error: 'invalid draft id' });

        const [[draft]] = await db.query(`SELECT * FROM question_drafts WHERE id=?`, [id]);
        if (!draft) return res.status(404).json({ error: 'draft not found' });

        if (draft.type === 'mcq') {
          await db.query(
            `INSERT INTO questions (pdf_id, type, stem, choice_a, choice_b, choice_c, choice_d, answer,status)
             VALUES (?,?,?,?,?,?,?,?,'approved')`,
            [
              draft.pdf_id, 'mcq',
              draft.stem ?? '',
              draft.choice_a ?? null,
              draft.choice_b ?? null,
              draft.choice_c ?? null,
              draft.choice_d ?? null,
              draft.answer ?? null
            ]
          );
        } else {
          // 'tf' (true/false)
          await db.query(
            `INSERT INTO questions (pdf_id, type, stem, answer,status)
             VALUES (?,?,?,?,'approved')`,
            [draft.pdf_id, 'tf', draft.stem ?? '', draft.answer ?? null]
          );
        }

        // remove the draft (or you can mark it approved if you prefer)
        await db.query(`DELETE FROM question_drafts WHERE id=?`, [id]);
        res.json({ ok: true, approved_id: id });
      }
    }
  ];
}
