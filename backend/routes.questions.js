export default function makeQuestionRoutes(db) {
  return [
    { method: 'get', path: '/drafts', handler: async (req, res) => {
        const [rows] = await db.query('SELECT * FROM question_drafts WHERE status="draft"');
        res.json(rows);
    }},
    { method: 'patch', path: '/drafts/:id', handler: async (req, res) => {
        const { status, edits } = req.body;
        const id = req.params.id;
        if (edits) {
          // naive edit example
          await db.query('UPDATE question_drafts SET stem=? WHERE id=?', [edits.stem, id]);
        }
        if (status === 'approved') {
          const [[d]] = await db.query('SELECT * FROM question_drafts WHERE id=?', [id]);
          await db.query(
            `INSERT INTO questions (pdf_id,type,stem,choice_a,choice_b,choice_c,choice_d,answer)
             VALUES (?,?,?,?,?,?,?,?)`,
            [d.pdf_id, d.type, d.stem, d.choice_a, d.choice_b, d.choice_c, d.choice_d, d.answer]
          );
          await db.query('UPDATE question_drafts SET status="approved" WHERE id=?', [id]);
        }
        res.json({ ok: true });
    }},
  ];
}
