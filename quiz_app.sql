CREATE DATABASE IF NOT EXISTS quiz_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE quiz_app;

-- PDFs uploaded
CREATE TABLE IF NOT EXISTS pdfs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  filename VARCHAR(255) NOT NULL,
  path VARCHAR(500) NOT NULL,
  uploaded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- AI-generated drafts (pending review)
CREATE TABLE IF NOT EXISTS question_drafts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pdf_id INT NOT NULL,
  type ENUM('mcq','tf') NOT NULL,
  stem TEXT NOT NULL,
  choice_a VARCHAR(500),
  choice_b VARCHAR(500),
  choice_c VARCHAR(500),
  choice_d VARCHAR(500),
  answer VARCHAR(10) NOT NULL,
  status ENUM('draft','approved') NOT NULL DEFAULT 'draft',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_qd_pdf (pdf_id),
  CONSTRAINT fk_qd_pdf FOREIGN KEY (pdf_id) REFERENCES pdfs(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Approved questions used in sessions
CREATE TABLE IF NOT EXISTS questions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  pdf_id INT,
  type ENUM('mcq','tf') NOT NULL,
  stem TEXT NOT NULL,
  choice_a VARCHAR(500),
  choice_b VARCHAR(500),
  choice_c VARCHAR(500),
  choice_d VARCHAR(500),
  answer VARCHAR(10) NOT NULL,
  status ENUM('approved','retired') NOT NULL DEFAULT 'approved',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_q_pdf (pdf_id),
  INDEX idx_q_status (status),
  CONSTRAINT fk_q_pdf FOREIGN KEY (pdf_id) REFERENCES pdfs(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Quiz sessions
CREATE TABLE IF NOT EXISTS sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  join_code VARCHAR(12) NOT NULL,
  status ENUM('lobby','live','ended') NOT NULL DEFAULT 'lobby',
  round_num INT NOT NULL DEFAULT 0,
  pdf_id INT,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ended_at DATETIME NULL,
  UNIQUE KEY uniq_join_code (join_code),
  INDEX idx_s_pdf (pdf_id),
  CONSTRAINT fk_s_pdf FOREIGN KEY (pdf_id) REFERENCES pdfs(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Players in a session
CREATE TABLE IF NOT EXISTS players (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  display_name VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_p_session (session_id),
  CONSTRAINT fk_p_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Pre-seeded questions per round for a session
CREATE TABLE IF NOT EXISTS session_questions (
  session_id INT NOT NULL,
  round_num INT NOT NULL,
  question_id INT NOT NULL,
  PRIMARY KEY (session_id, round_num),
  INDEX idx_sq_question (question_id),
  CONSTRAINT fk_sq_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sq_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Pairings per round (Swiss-style)
CREATE TABLE IF NOT EXISTS pairings (
  session_id INT NOT NULL,
  round_num INT NOT NULL,
  playerA_id INT,
  playerB_id INT,
  PRIMARY KEY (session_id, round_num, playerA_id),
  INDEX idx_pair_session_round (session_id, round_num),
  CONSTRAINT fk_pair_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_pair_a FOREIGN KEY (playerA_id) REFERENCES players(id) ON DELETE SET NULL,
  CONSTRAINT fk_pair_b FOREIGN KEY (playerB_id) REFERENCES players(id) ON DELETE SET NULL
) ENGINE=InnoDB;

-- Player submissions
CREATE TABLE IF NOT EXISTS submissions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  round_num INT NOT NULL,
  player_id INT NOT NULL,
  question_id INT NOT NULL,
  answer VARCHAR(20) NOT NULL,
  correct TINYINT(1) NOT NULL DEFAULT 0,
  time_ms INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uniq_submission (session_id, round_num, player_id),
  INDEX idx_sub_question (question_id),
  CONSTRAINT fk_sub_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_question FOREIGN KEY (question_id) REFERENCES questions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Leaderboard snapshots (upserted)
CREATE TABLE IF NOT EXISTS leaderboard (
  session_id INT NOT NULL,
  player_id INT NOT NULL,
  points DECIMAL(6,2) NOT NULL DEFAULT 0,
  wins INT NOT NULL DEFAULT 0,
  draws INT NOT NULL DEFAULT 0,
  losses INT NOT NULL DEFAULT 0,
  tiebreak DECIMAL(6,2) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (session_id, player_id),
  CONSTRAINT fk_lb_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_lb_player FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
) ENGINE=InnoDB;
DROP TABLE IF EXISTS pairings;

CREATE TABLE IF NOT EXISTS pairings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  round_num INT NOT NULL,
  playerA_id INT,
  playerB_id INT,
  UNIQUE KEY uniq_pair (session_id, round_num, playerA_id),
  INDEX idx_pair_session_round (session_id, round_num),
  CONSTRAINT fk_pair_session FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
  CONSTRAINT fk_pair_a FOREIGN KEY (playerA_id) REFERENCES players(id) ON DELETE SET NULL,
  CONSTRAINT fk_pair_b FOREIGN KEY (playerB_id) REFERENCES players(id) ON DELETE SET NULL
) ENGINE=InnoDB;

