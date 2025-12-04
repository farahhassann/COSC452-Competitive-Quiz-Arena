# Installation & Setup Guide

Complete step-by-step guide to get the Quiz Tournament App running on your machine.

## 📋 Prerequisites Check

Before starting, verify you have all required software:

```bash
# Check Node.js
node --version
# Expected: v14 or higher (e.g., v18.17.0)

# Check npm
npm --version
# Expected: v6 or higher

# Check MySQL
mysql --version
# Expected: Ver 5.7+ (e.g., Ver 8.0.33)
```

If any are missing, follow the installation steps below.

---

## 🔧 Install Required Software

### 1. Node.js & npm

**Windows:**
1. Download from https://nodejs.org/ (LTS version recommended)
2. Run installer, follow prompts
3. Restart your terminal/computer
4. Verify: `node --version && npm --version`

**macOS:**
```bash
# Using Homebrew
brew install node
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install nodejs npm
```

---

### 2. MySQL Server

**Windows:**
1. Download MySQL Installer: https://dev.mysql.com/downloads/installer/
2. Run installer
3. Choose "MySQL Server" and "MySQL Workbench" (optional)
4. Follow setup wizard
5. During setup, remember your root password (or set it to `root`)
6. Complete installation

**macOS:**
```bash
# Using Homebrew
brew install mysql
brew services start mysql
```

**Linux (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install mysql-server
sudo systemctl start mysql
```

**Verify MySQL is running:**
```bash
mysql -u root -p
# Enter password (or press Enter if no password set)
# Type: exit
```

---

### 3. Ollama (AI Model)

1. Download from https://ollama.ai/
2. Install and run the application
3. Pull the required model:
   ```bash
   ollama pull mistral
   ```
4. Verify Ollama is running at http://localhost:11434

---

## 🗄️ Database Setup

### Step 1: Connect to MySQL

```bash
mysql -u root -p
# Enter password: root (or your chosen password)
```

### Step 2: Run Database Schema

Copy the entire SQL schema below and paste into your MySQL prompt:

```sql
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
```

### Step 3: Verify Database Creation

```sql
USE quiz_app;
SHOW TABLES;
# Should show 9 tables: leaderboard, pairings, pdfs, players, question_drafts, questions, session_questions, sessions, submissions
```

Type `exit` to quit MySQL.

---

## 🚀 Backend Setup

### Step 1: Navigate to Backend Directory

```bash
cd backend
```

### Step 2: Install Dependencies

```bash
npm install
```

This installs all required packages from `package.json`.

### Step 3: Create Environment File

Create a file named `.env` in the `backend` directory:

```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=root
DB_NAME=quiz_app
DB_PORT=3306
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=mistral
PORT=5000
NODE_ENV=development
API_URL=http://localhost:5000
FRONTEND_URL=http://localhost:5173
```

**Important:** Update `DB_PASSWORD` if your MySQL root password is different from `root`.

### Step 4: Start Backend Server

```bash
npm run dev
```

Expected output:
```
Server listening on http://localhost:5000
```

**Keep this terminal open.** The backend must be running for the frontend to communicate.

---

## 🎨 Frontend Setup

### Step 1: Open New Terminal

Open a **new terminal window** and navigate to the project directory.

### Step 2: Navigate to Frontend Directory

```bash
cd frontend
```

### Step 3: Install Dependencies

```bash
npm install
```

### Step 4: Create Environment File

Create a file named `.env.local` in the `frontend` directory:

```
VITE_API_URL=http://localhost:5000
```

### Step 5: Start Frontend Dev Server

```bash
npm run dev
```

Expected output:
```
Local:   http://localhost:5173/
```

---

## 🎯 Accessing the Application

Open your browser and navigate to:
```
http://localhost:5173/
```

You should see the Quiz Tournament App home page.

---

## ✅ Verification Checklist

- [ ] Node.js and npm installed
- [ ] MySQL running and accessible
- [ ] Ollama running with `mistral` model
- [ ] Database `quiz_app` created with all 9 tables
- [ ] Backend `.env` file configured with correct credentials
- [ ] Frontend `.env.local` file configured
- [ ] Backend server running on port 5000
- [ ] Frontend dev server running on port 5173
- [ ] Application accessible at http://localhost:5173/

---

## 🧪 First Test Run

### As a Teacher

1. Navigate to http://localhost:5173/
2. Click **"Teacher Mode"** or **"Create Session"**
3. Upload a sample PDF with questions
4. Wait for AI to generate question drafts
5. Review and approve questions
6. Create a new quiz session
7. Share the join code

### As a Student

1. In a new incognito/private browser window, open http://localhost:5173/
2. Click **"Join Session"**
3. Enter the join code from the teacher
4. Enter your name
5. Wait for matches and answer questions
6. View real-time leaderboard

---

## 🔧 Troubleshooting

### Issue: "Cannot connect to database"
**Solution:**
```bash
# Verify MySQL is running
mysql -u root -p
# If connection fails, start MySQL:
# Windows: Open Services → MySQL80 → Start
# Mac: brew services start mysql
# Linux: sudo systemctl start mysql
```

### Issue: "Port 5000 already in use"
**Solution:**
```bash
# Kill process on port 5000
# Windows: netstat -ano | findstr :5000
# Get PID and: taskkill /PID <PID> /F

# Or change port in backend/server.js
```

### Issue: "Ollama connection failed"
**Solution:**
- Ensure Ollama app is running
- Verify model: `ollama list`
- Pull model: `ollama pull mistral`

### Issue: "Cannot upload PDF"
**Solution:**
```bash
# Create uploads directory
# Windows: mkdir backend\uploads
# Mac/Linux: mkdir -p backend/uploads
```

### Issue: npm install fails
**Solution:**
```bash
# Clear npm cache
npm cache clean --force

# Delete node_modules and package-lock.json
rm -rf node_modules package-lock.json

# Reinstall
npm install
```

---

## 📝 Next Steps

After successful setup:
1. Create sample quizzes
2. Test the multiplayer functionality
3. Explore the leaderboard system
4. Try uploading different PDF formats
5. Review AI-generated questions

For more information, see the main README.md file.
