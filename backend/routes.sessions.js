export default function makeSessionRoutes(db, io) {
  // ---- helpers ------------------------------------------------------------
  async function upsertLeaderboard(session_id) {
    // recompute points from submissions (1 point per correct)
    const [agg] = await db.query(
      `SELECT s.player_id, SUM(s.correct) AS pts
         FROM submissions s
        WHERE s.session_id=?
        GROUP BY s.player_id`,
      [session_id]
    );

    // upsert into leaderboard
    for (const row of agg) {
      await db.query(
        `INSERT INTO leaderboard (session_id, player_id, points)
         VALUES (?,?,?)
         ON DUPLICATE KEY UPDATE points=VALUES(points), updated_at=CURRENT_TIMESTAMP`,
        [session_id, row.player_id, row.pts ?? 0]
      );
    }

    // return current top 10 for broadcast
    const [leaders] = await db.query(
      `SELECT p.id AS player_id, p.display_name AS player, l.points
         FROM leaderboard l
         JOIN players p ON p.id = l.player_id
        WHERE l.session_id=?
        ORDER BY l.points DESC, l.tiebreak DESC, l.updated_at ASC
        LIMIT 10`,
      [session_id]
    );
    return leaders;
  }

  async function ensureRoundQuestion(session_id, round_num) {
    // Try to read an existing question for this round
    const [[existing]] = await db.query(
      `SELECT question_id FROM session_questions WHERE session_id=? AND round_num=?`,
      [session_id, round_num]
    );
    if (existing) return existing.question_id;

    // Pick a random *approved* question
    const [[q]] = await db.query(
      `SELECT id FROM questions WHERE status='approved' ORDER BY RAND() LIMIT 1`
    );
    if (!q) throw new Error('No approved questions available');

    // Save it so all players get the same one
    await db.query(
      `INSERT INTO session_questions (session_id, round_num, question_id)
       VALUES (?,?,?)`,
      [session_id, round_num, q.id]
    );
    return q.id;
  }

  // --- join code helpers ---
  function randomCode(len = 6) {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/1/0
    let s = '';
    for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  }

  async function uniqueJoinCode(db) {
    for (let i = 0; i < 10; i++) {
      const code = randomCode();
      const [[row]] = await db.query('SELECT id FROM sessions WHERE join_code=?', [code]);
      if (!row) return code;
    }
    throw new Error('Could not generate unique join code');
  }

  async function fetchStandings(db, session_id) {
    const [rows] = await db.query(
      `SELECT p.id AS player_id, p.display_name,
              COALESCE(l.points,0) AS points, COALESCE(l.tiebreak,0) AS tiebreak,
              l.wins, l.draws, l.losses
         FROM players p
    LEFT JOIN leaderboard l ON l.session_id=? AND l.player_id=p.id
        WHERE p.session_id=?
     ORDER BY points DESC, tiebreak DESC, p.id ASC`,
      [session_id, session_id]
    );
    return rows;
  }

  async function fetchPreviousOpponents(db, session_id) {
    const [rows] = await db.query(
      `SELECT playerA_id, playerB_id FROM pairings WHERE session_id=?`,
      [session_id]
    );
    const seen = new Map(); // player_id -> Set(opponents)
    for (const { playerA_id, playerB_id } of rows) {
      if (!playerB_id) continue;
      if (!seen.has(playerA_id)) seen.set(playerA_id, new Set());
      if (!seen.has(playerB_id)) seen.set(playerB_id, new Set());
      seen.get(playerA_id).add(playerB_id);
      seen.get(playerB_id).add(playerA_id);
    }
    return seen;
  }

  function swissPair(standings, prevOpp) {
    const pairs = [];
    const used = new Set();
    for (let i = 0; i < standings.length; i++) {
      const A = standings[i];
      if (used.has(A.player_id)) continue;
      let paired = false;
      for (let j = i + 1; j < standings.length; j++) {
        const B = standings[j];
        if (used.has(B.player_id)) continue;
        const faced = prevOpp.get(A.player_id)?.has(B.player_id);
        if (!faced) {
          pairs.push([A, B]);
          used.add(A.player_id);
          used.add(B.player_id);
          paired = true;
          break;
        }
      }
      if (!paired) {
        for (let j = i + 1; j < standings.length; j++) {
          const B = standings[j];
          if (used.has(B.player_id)) continue;
          pairs.push([A, B]);
          used.add(A.player_id);
          used.add(B.player_id);
          paired = true;
          break;
        }
        if (!paired) {
          // odd player → bye
          pairs.push([A, null]);
          used.add(A.player_id);
        }
      }
    }
    return pairs;
  }

  async function updateBuchholz(db, session_id) {
    await db.query(
      `UPDATE leaderboard l
         JOIN (
           SELECT me.player_id,
                  COALESCE(SUM(opp.points),0) AS tb
             FROM leaderboard me
             LEFT JOIN pairings pa ON pa.session_id=? AND (pa.playerA_id=me.player_id OR pa.playerB_id=me.player_id)
             LEFT JOIN leaderboard opp ON opp.session_id=me.session_id AND (
                (pa.playerA_id=me.player_id AND opp.player_id=pa.playerB_id) OR
                (pa.playerB_id=me.player_id AND opp.player_id=pa.playerA_id)
             )
            WHERE me.session_id=?
         GROUP BY me.player_id
         ) x ON x.player_id=l.player_id AND l.session_id=?
       SET l.tiebreak = x.tb`,
      [session_id, session_id, session_id]
    );
  }

  // ---- in-memory round timers (per session)
  const roundTimers = new Map(); // session_id -> { interval, deadline, round }

  function secondsLeft(deadline) {
    return Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
  }

  async function startQuestionTimer(db, io, session_id, round_num, seconds = 120) {
    const old = roundTimers.get(session_id);
    if (old?.interval) clearInterval(old.interval);

    const deadline = Date.now() + seconds * 1000;
    const interval = setInterval(async () => {
      const left = secondsLeft(deadline);
      io.to(`session:${session_id}`).emit('timer:tick', { timeLeft: left });
      if (left <= 0) {
        clearInterval(interval);
        roundTimers.delete(session_id);
        await autoSubmitTimeouts(db, io, session_id, round_num);
      }
    }, 1000);

    roundTimers.set(session_id, { interval, deadline, round: round_num });
  }

  // ---- AUTO-END WHEN OUT OF QUESTIONS ------------------------------------
  async function endIfOutOfQuestions(db, io, sessionId) {
    // Read current round and total rounds in this session
    const [[st]] = await db.query(
      `SELECT round_num, status FROM sessions WHERE id=?`,
      [sessionId]
    );
    if (!st) return false;

    const [[cnt]] = await db.query(
      `SELECT COUNT(*) AS total FROM session_questions WHERE session_id=?`,
      [sessionId]
    );
    const totalRounds = Number(cnt?.total ?? 0);
    const curr = Number(st.round_num ?? 0);

    // If current round is the last (0-indexed) and we've just scored/finished it → END.
    // We call this helper immediately after scoring a round, and before advancing.
    if (totalRounds === 0 || curr >= totalRounds - 1) {
      await db.query(
        `UPDATE sessions SET status='ended', ended_at=NOW() WHERE id=? AND status <> 'ended'`,
        [sessionId]
      );
      const leaders = await upsertLeaderboard(sessionId);
      io.to(`session:${sessionId}`).emit('session:status', { status: 'ended' });
      io.to(`session:${sessionId}`).emit('leaderboard:final', leaders);
      return true;
    }
    return false;
  }

  // ---- round flow helpers -------------------------------------------------
  async function autoSubmitTimeouts(db, io, session_id, round_num) {
    const [ps] = await db.query('SELECT id FROM players WHERE session_id=?', [session_id]);
    const pids = ps.map(p => p.id);
    if (pids.length === 0) return;

    const [subs] = await db.query(
      'SELECT DISTINCT player_id FROM submissions WHERE session_id=? AND round_num=?',
      [session_id, round_num]
    );
    const submitted = new Set(subs.map(s => s.player_id));

    const [[qidRow]] = await db.query(
      'SELECT question_id FROM session_questions WHERE session_id=? AND round_num=? LIMIT 1',
      [session_id, round_num]
    );
    const qid = qidRow?.question_id ?? null;

    for (const pid of pids) {
      if (!submitted.has(pid)) {
        await db.query(
          `INSERT INTO submissions (session_id, round_num, player_id, question_id, answer, correct, time_ms)
           VALUES (?,?,?,?,?,?,?)`,
          [session_id, round_num, pid, qid, 'TO', 0, 120000]
        );
      }
    }

    // try to reveal all pair results
    const [pairs] = await db.query(
      'SELECT playerA_id, playerB_id FROM pairings WHERE session_id=? AND round_num=?',
      [session_id, round_num]
    );
    for (const row of pairs) {
      if (!row.playerB_id) continue;
      await maybeRevealPairResult(db, io, session_id, round_num, row.playerA_id, row.playerB_id);
    }

    // score, then check end, else advance
    await scoreCurrentRound(db, io, session_id, round_num);
    const ended = await endIfOutOfQuestions(db, io, session_id);
    if (!ended) {
      await advanceToNextRound(db, io, session_id);
    }
  }

  async function maybeRevealPairResult(db, io, session_id, round_num, A, B) {
    const [stats] = await db.query(
      `SELECT player_id, SUM(correct) AS corr, COALESCE(SUM(time_ms),0) AS time
         FROM submissions
        WHERE session_id=? AND round_num=? AND player_id IN (?,?)
     GROUP BY player_id`,
      [session_id, round_num, A, B]
    );
    if (stats.length < 2) return;

    const by = new Map(stats.map(r => [r.player_id, r]));
    const sa = by.get(A) || { corr: 0, time: 0 };
    const sb = by.get(B) || { corr: 0, time: 0 };

    io.to(`session:${session_id}`).emit('pair:result', {
      round: round_num,
      A: { id: A, corr: Number(sa.corr||0), time: Number(sa.time||0) },
      B: { id: B, corr: Number(sb.corr||0), time: Number(sb.time||0) }
    });
  }

  async function scoreCurrentRound(db, io, session_id, round) {
    const [stats] = await db.query(
      `SELECT player_id, SUM(correct) AS corr, COALESCE(SUM(time_ms),0) AS time
         FROM submissions
        WHERE session_id=? AND round_num=?
     GROUP BY player_id`,
      [session_id, round]
    );
    const byPlayer = new Map(stats.map(r => [r.player_id, r]));

    const [pairs] = await db.query(
      'SELECT playerA_id, playerB_id FROM pairings WHERE session_id=? AND round_num=?',
      [session_id, round]
    );

    for (const row of pairs) {
      const A = row.playerA_id, B = row.playerB_id;
      if (!B) continue;
      const sa = byPlayer.get(A) || { corr: 0, time: 0 };
      const sb = byPlayer.get(B) || { corr: 0, time: 0 };

      let aPts = 0, bPts = 0, aW=0, aD=0, aL=0, bW=0, bD=0, bL=0;
      if (sa.corr > sb.corr) { aPts=1; aW=1; bL=1; }
      else if (sa.corr < sb.corr) { bPts=1; bW=1; aL=1; }
      else if (sa.time < sb.time) { aPts=1; aW=1; bL=1; }
      else if (sa.time > sb.time) { bPts=1; bW=1; aL=1; }
      else { aPts=0.5; bPts=0.5; aD=1; bD=1; }

      await db.query(
        `INSERT INTO leaderboard (session_id, player_id, points, wins, draws, losses)
         VALUES (?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           points=points+VALUES(points),
           wins=wins+VALUES(wins),
           draws=draws+VALUES(draws),
           losses=losses+VALUES(losses),
           updated_at=CURRENT_TIMESTAMP`,
        [session_id, A, aPts, aW, aD, aL]
      );
      await db.query(
        `INSERT INTO leaderboard (session_id, player_id, points, wins, draws, losses)
         VALUES (?,?,?,?,?,?)
         ON DUPLICATE KEY UPDATE
           points=points+VALUES(points),
           wins=wins+VALUES(wins),
           draws=draws+VALUES(draws),
           losses=losses+VALUES(losses),
           updated_at=CURRENT_TIMESTAMP`,
        [session_id, B, bPts, bW, bD, bL]
      );
    }

    await updateBuchholz(db, session_id);

    const [leaders] = await db.query(
      `SELECT p.id AS player_id, p.display_name AS player, l.points, l.wins, l.draws, l.losses, l.tiebreak
         FROM leaderboard l
         JOIN players p ON p.id=l.player_id
        WHERE l.session_id=?
     ORDER BY l.points DESC, l.tiebreak DESC, p.id ASC`,
      [session_id]
    );
    io.to(`session:${session_id}`).emit('leaderboard:update', leaders);
  }

  async function advanceToNextRound(db, io, session_id) {
    const [[srow]] = await db.query('SELECT status, round_num FROM sessions WHERE id=?', [session_id]);
    if (!srow || srow.status !== 'live') return;

    // total rounds pre-seeded
    const [[cntRow]] = await db.query(
      'SELECT COUNT(*) AS cnt FROM session_questions WHERE session_id=?',
      [session_id]
    );
    const totalRounds = Number(cntRow?.cnt ?? 0);
    const nextRound = (srow.round_num ?? 0) + 1;

    // End if we've just finished the last available round
    if (nextRound >= totalRounds) {
      await db.query('UPDATE sessions SET status="ended", ended_at=NOW() WHERE id=?', [session_id]);
      const leaders = await upsertLeaderboard(session_id);
      io.to(`session:${session_id}`).emit('session:status', { status: 'ended' });
      io.to(`session:${session_id}`).emit('leaderboard:final', leaders);
      return;
    }

    await db.query('UPDATE sessions SET round_num=? WHERE id=?', [nextRound, session_id]);

    // ensure a question exists for the new round
    await ensureRoundQuestion(session_id, nextRound);

    // generate pairings
    const standings = await fetchStandings(db, session_id);
    const prevOpp = await fetchPreviousOpponents(db, session_id);
    const pairs = swissPair(standings, prevOpp);

    await db.query('DELETE FROM pairings WHERE session_id=? AND round_num=?', [session_id, nextRound]);
    for (const [A, B] of pairs) {
      await db.query(
        'INSERT INTO pairings (session_id, round_num, playerA_id, playerB_id) VALUES (?,?,?,?)',
        [session_id, nextRound, A?.player_id ?? null, B?.player_id ?? null]
      );
      if (!B) {
        await db.query(
          `INSERT INTO leaderboard (session_id, player_id, points, wins)
           VALUES (?,?,1,1)
           ON DUPLICATE KEY UPDATE points=points+1, wins=wins+1, updated_at=CURRENT_TIMESTAMP`,
          [session_id, A.player_id]
        );
      }
    }
    await updateBuchholz(db, session_id);

    // notify & start timer
    io.to(`session:${session_id}`).emit('pairings:update', { round: nextRound });
    io.to(`session:${session_id}`).emit('round:start', { index: nextRound });
    await startQuestionTimer(db, io, session_id, nextRound, 120);
  }

  // ---- routes -------------------------------------------------------------
  return [
    // Create a new quiz session
    {
      method: 'post',
      path: '/sessions',
      handler: async (req, res) => {
        const { title, pdf_id, limit } = req.body || {};
        const code = await uniqueJoinCode(db);
        const [result] = await db.query(
          'INSERT INTO sessions (title, join_code, status, round_num, pdf_id) VALUES (?,?, "lobby", 0, ?)',
          [title || 'Quiz Session', code, pdf_id ?? null]
        );
        res.json({ ok: true, session_id: result.insertId, join_code: code });
      }
    },

    // Player joins
    {
      method: 'post',
      path: '/joinByCode',
      handler: async (req, res) => {
        let { code, player_name } = req.body || {};
        if (!code || !player_name) {
          return res.status(400).json({ error: 'code and player_name required' });
        }
        code = String(code).toUpperCase().trim();

        const [[sess]] = await db.query(
          'SELECT id, status, join_code FROM sessions WHERE join_code=?',
          [code]
        );
        if (!sess) return res.status(404).json({ error: 'invalid code' });
        if (sess.status !== 'lobby') {
          return res.status(400).json({ error: 'session already started' });
        }

        const [r] = await db.query(
          'INSERT INTO players (session_id, display_name) VALUES (?,?)',
          [sess.id, player_name]
        );
        const player_id = r.insertId;

        io.to(`session:${sess.id}`).emit('player:join', { player_id, player_name });
        res.json({ ok: true, session_id: sess.id, player_id, join_code: sess.join_code });
      }
    },

    // GET /sessions/:id/status -> { join_code, status, round }
    {
      method: 'get',
      path: '/sessions/:id/status',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[row]] = await db.query(
          'SELECT join_code, status, round_num AS round FROM sessions WHERE id=?',
          [session_id]
        );
        if (!row) return res.status(404).json({ error: 'session not found' });
        res.json(row);
      }
    },

    // GET pairings for current (or specified) round
    {
      method: 'get',
      path: '/sessions/:id/pairings',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const round = req.query.round !== undefined
          ? Number(req.query.round)
          : (await db.query('SELECT round_num FROM sessions WHERE id=?', [session_id]))[0][0]?.round_num ?? 0;

        const [rows] = await db.query(
          `SELECT pa.playerA_id AS A_id, pa.playerB_id AS B_id,
                  a.display_name AS A_name, b.display_name AS B_name
             FROM pairings pa
        LEFT JOIN players a ON a.id = pa.playerA_id
        LEFT JOIN players b ON b.id = pa.playerB_id
            WHERE pa.session_id=? AND pa.round_num=?`,
          [session_id, round]
        );
        res.json({ round, pairs: rows });
      }
    },

    // GET opponent
    {
      method: 'get',
      path: '/sessions/:id/opponent',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const player_id = Number(req.query.player_id);
        const round = req.query.round !== undefined
          ? Number(req.query.round)
          : (await db.query('SELECT round_num FROM sessions WHERE id=?', [session_id]))[0][0]?.round_num ?? 0;

        const [[row]] = await db.query(
          `SELECT
              CASE
                WHEN pa.playerA_id=? THEN pa.playerB_id
                WHEN pa.playerB_id=? THEN pa.playerA_id
                ELSE NULL
              END AS opp_id
             FROM pairings pa
            WHERE pa.session_id=? AND pa.round_num=? AND (pa.playerA_id=? OR pa.playerB_id=?)`,
          [player_id, player_id, session_id, round, player_id, player_id]
        );

        if (!row || !row.opp_id) return res.json({ round, opponent: null });

        const [[opp]] = await db.query('SELECT id, display_name FROM players WHERE id=?', [row.opp_id]);
        res.json({ round, opponent: { id: opp.id, name: opp.display_name } });
      }
    },

    // GET status by join code
    {
      method: 'get',
      path: '/sessions/code/:code/status',
      handler: async (req, res) => {
        const code = req.params.code;
        const [[row]] = await db.query('SELECT id AS session_id, status, round_num AS round, join_code FROM sessions WHERE join_code=?', [code]);
        if (!row) return res.status(404).json({ error: 'not found' });
        res.json(row);
      }
    },

    // Generate pairings for current round
    {
      method: 'post',
      path: '/sessions/:id/pairings/generate',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[srow]] = await db.query('SELECT status, round_num FROM sessions WHERE id=?', [session_id]);
        if (!srow) return res.status(404).json({ error: 'session not found' });
        if (srow.status !== 'live') return res.status(400).json({ error: 'session not live' });
        const round = srow.round_num;

        const standings = await fetchStandings(db, session_id);
        if (standings.length < 1) return res.status(400).json({ error: 'no players' });
        const prevOpp = await fetchPreviousOpponents(db, session_id);
        const pairs = swissPair(standings, prevOpp);

        await db.query('DELETE FROM pairings WHERE session_id=? AND round_num=?', [session_id, round]);
        for (const [A, B] of pairs) {
          await db.query(
            'INSERT INTO pairings (session_id, round_num, playerA_id, playerB_id) VALUES (?,?,?,?)',
            [session_id, round, A?.player_id ?? null, B?.player_id ?? null]
          );
          if (!B) {
            await db.query(
              `INSERT INTO leaderboard (session_id, player_id, points, wins)
               VALUES (?,?,1,1)
               ON DUPLICATE KEY UPDATE points=points+1, wins=wins+1, updated_at=CURRENT_TIMESTAMP`,
              [session_id, A.player_id]
            );
          }
        }

        await updateBuchholz(db, session_id);

        io.to(`session:${session_id}`).emit('pairings:update', { round });
        res.json({ ok: true, round, pairs: pairs.map(([A,B]) => ({ A: A?.player_id, B: B?.player_id || null })) });
      }
    },

    // Start session: seed session_questions for all rounds, create round 0 pairings, start timer
    {
      method: 'post',
      path: '/sessions/:id/start',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[sess]] = await db.query('SELECT pdf_id FROM sessions WHERE id=?', [session_id]);

        await db.query('UPDATE sessions SET status="live", round_num=0 WHERE id=?', [session_id]);

        const limit = Number(req.body?.limit ?? 10);
        const [qs] = await db.query(
          sess?.pdf_id
            ? `SELECT id FROM questions WHERE pdf_id=? AND status='approved' ORDER BY RAND() LIMIT ?`
            : `SELECT id FROM questions WHERE status='approved' ORDER BY RAND() LIMIT ?`,
          sess?.pdf_id ? [sess.pdf_id, limit] : [limit]
        );
        if (!qs.length) return res.status(400).json({ error: 'No approved questions for this PDF' });

        await db.query('DELETE FROM session_questions WHERE session_id=?', [session_id]);
        for (let i = 0; i < qs.length; i++) {
          await db.query(
            'INSERT INTO session_questions (session_id, round_num, question_id) VALUES (?,?,?)',
            [session_id, i, qs[i].id]
          );
        }

        const standings = await fetchStandings(db, session_id);
        const prevOpp = await fetchPreviousOpponents(db, session_id);
        const pairs = swissPair(standings, prevOpp);
        await db.query('DELETE FROM pairings WHERE session_id=? AND round_num=0', [session_id]);
        for (const [A, B] of pairs) {
          await db.query(
            'INSERT INTO pairings (session_id, round_num, playerA_id, playerB_id) VALUES (?,?,?,?)',
            [session_id, 0, A?.player_id ?? null, B?.player_id ?? null]
          );
          if (!B) {
            await db.query(
              `INSERT INTO leaderboard (session_id, player_id, points, wins)
               VALUES (?,?,1,1)
               ON DUPLICATE KEY UPDATE points=points+1, wins=wins+1, updated_at=CURRENT_TIMESTAMP`,
              [session_id, A.player_id]
            );
          }
        }
        await updateBuchholz(db, session_id);

        await startQuestionTimer(db, io, session_id, 0, 120);
        io.to(`session:${session_id}`).emit('pairings:update', { round: 0 });
        io.to(`session:${session_id}`).emit('session:status', { status: 'live', round: 0 });
        io.to(`session:${session_id}`).emit('leaderboard:update', []);

        res.json({ ok: true, rounds: qs.length });
      }
    },

    // Get current round question
    {
      method: 'get',
      path: '/sessions/:id/question',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const qIndex = req.query.index;
        let round;

        if (qIndex !== undefined) round = Number(qIndex);
        else {
          const [[srow]] = await db.query('SELECT round_num FROM sessions WHERE id=?', [session_id]);
          if (!srow) return res.status(404).json({ error: 'session not found' });
          round = srow.round_num ?? 0;
        }

        const [[sq]] = await db.query(
          'SELECT question_id FROM session_questions WHERE session_id=? AND round_num=?',
          [session_id, round]
        );
        if (!sq) return res.status(404).json({ error: 'no question for this round' });

        const [[q]] = await db.query(
          `SELECT id, type, stem, choice_a, choice_b, choice_c, choice_d
           FROM questions WHERE id=?`,
          [sq.question_id]
        );
        if (!q) return res.status(404).json({ error: 'no question' });
        res.json({ index: round, question: q });
      }
    },

    // Submit an answer
    {
      method: 'post',
      path: '/sessions/:id/submit',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const { player_id, question_id, answer, index, time_ms } = req.body || {};
        if (!player_id || !question_id || index === undefined || answer === undefined) {
          return res.status(400).json({ error: 'player_id, question_id, answer, index required' });
        }

        const [[q]] = await db.query('SELECT answer FROM questions WHERE id=?', [question_id]);
        if (!q) return res.status(404).json({ error: 'question not found' });

        const round = Number(index);

        const [[already]] = await db.query(
          `SELECT id FROM submissions WHERE session_id=? AND round_num=? AND player_id=? LIMIT 1`,
          [session_id, round, player_id]
        );
        if (already) {
          return res.status(400).json({ error: 'already submitted' });
        }

        const [[pair]] = await db.query(
          `SELECT playerA_id, playerB_id
             FROM pairings
            WHERE session_id=? AND round_num=? AND (playerA_id=? OR playerB_id=?) LIMIT 1`,
          [session_id, round, player_id, player_id]
        );
        const oppId = pair ? (pair.playerA_id === player_id ? pair.playerB_id : pair.playerA_id) : null;

        let opponentSubmitted = false;
        if (oppId) {
          const [[oppSub]] = await db.query(
            `SELECT id FROM submissions WHERE session_id=? AND round_num=? AND player_id=? LIMIT 1`,
            [session_id, round, oppId]
          );
          opponentSubmitted = !!oppSub;
        }

        const correct = String(answer).trim().toUpperCase() === String(q.answer).trim().toUpperCase() ? 1 : 0;

        await db.query(
          `INSERT INTO submissions (session_id, round_num, player_id, question_id, answer, correct, time_ms)
           VALUES (?,?,?,?,?,?,?)`,
          [session_id, round, player_id, question_id, String(answer), correct, time_ms ?? null]
        );

        const leaders = await upsertLeaderboard(session_id);
        io.to(`session:${session_id}`).emit('leaderboard:update', leaders);

        if (oppId) {
          await maybeRevealPairResult(db, io, session_id, round, player_id, oppId);
        }

        res.json({ ok: true, correct, bothSubmitted: opponentSubmitted });
      }
    },

    // Tally this round → auto-end if last; else continue
    {
      method: 'post',
      path: '/sessions/:id/round/score',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[srow]] = await db.query('SELECT round_num FROM sessions WHERE id=?', [session_id]);
        if (!srow) return res.status(404).json({ error: 'session not found' });
        const round = srow.round_num;

        await scoreCurrentRound(db, io, session_id, round);

        // Try to end; if not ended, we just acknowledge scoring
        const ended = await endIfOutOfQuestions(db, io, session_id);
        if (ended) return res.json({ ok: true, status: 'ended' });

        res.json({ ok: true, status: 'scored' });
      }
    },

    // Advance to next round (manual helper)
    {
      method: 'post',
      path: '/sessions/:id/next',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[srow]] = await db.query('SELECT round_num, status FROM sessions WHERE id=?', [session_id]);
        if (!srow) return res.status(404).json({ error: 'session not found' });
        if (srow.status !== 'live') return res.status(400).json({ error: 'session not live' });

        // If out of questions, end immediately
        const ended = await endIfOutOfQuestions(db, io, session_id);
        if (ended) return res.json({ ok: true, status: 'ended' });

        // Else advance
        await advanceToNextRound(db, io, session_id);

        const [[curr]] = await db.query('SELECT round_num FROM sessions WHERE id=?', [session_id]);
        res.json({ ok: true, round: curr?.round_num ?? srow.round_num + 1 });
      }
    },

    // GET status (short)
    {
      method: 'get',
      path: '/sessions/:id/status',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [[row]] = await db.query(
          'SELECT join_code, status, round_num FROM sessions WHERE id=?',
          [session_id]
        );
        if (!row) return res.status(404).json({ error: 'session not found' });

        const [[cnt]] = await db.query(
          'SELECT COUNT(*) AS total_rounds FROM session_questions WHERE session_id=?',
          [session_id]
        );

        res.json({
          join_code: row.join_code,
          status: row.status,
          round: row.round_num ?? 0,
          total_rounds: Number(cnt?.total_rounds ?? 0)
        });
      }
    },

    // Players list
    {
      method: 'get',
      path: '/sessions/:id/players',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [rows] = await db.query(
          'SELECT id, display_name FROM players WHERE session_id=? ORDER BY id ASC',
          [session_id]
        );
        res.json(rows);
      }
    },

    // Leaderboard top 10 (includes all players even with 0 points)
    {
      method: 'get',
      path: '/sessions/:id/leaderboard',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [rows] = await db.query(
          `SELECT p.id AS player_id, p.display_name AS player, COALESCE(l.points, 0) AS points
             FROM players p
             LEFT JOIN leaderboard l ON l.session_id=? AND l.player_id=p.id
            WHERE p.session_id=?
            ORDER BY COALESCE(l.points, 0) DESC, p.id ASC
            LIMIT 10`,
          [session_id, session_id]
        );
        res.json(rows);
      }
    },

    // End session (manual)
    {
      method: 'post',
      path: '/sessions/:id/end',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        await db.query('UPDATE sessions SET status="ended", ended_at=NOW() WHERE id=?', [session_id]);
        const leaders = await upsertLeaderboard(session_id);
        io.to(`session:${session_id}`).emit('session:status', { status: 'ended' });
        io.to(`session:${session_id}`).emit('leaderboard:final', leaders);
        res.json({ ok: true });
      }
    },

    // Top 3 convenience
    {
      method: 'get',
      path: '/sessions/:id/top3',
      handler: async (req, res) => {
        const session_id = Number(req.params.id);
        const [rows] = await db.query(
          `SELECT p.id, p.display_name, l.points
             FROM leaderboard l
             JOIN players p ON p.id=l.player_id
            WHERE l.session_id=?
            ORDER BY l.points DESC, l.tiebreak DESC, p.id ASC
            LIMIT 3`,
          [session_id]
        );
        res.json(rows);
      }
    }
  ];
}
