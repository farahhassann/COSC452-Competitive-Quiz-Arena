# Quiz Tournament App

A full-stack web application for conducting competitive quiz tournaments with real-time multiplayer gameplay, AI-powered question generation, and Swiss-system tournament bracket management.

## 🎯 Features

- **Real-time Multiplayer Gaming**: WebSocket-based live quiz matches with instant feedback
- **AI-Powered Question Generation**: Upload PDFs and automatically generate quiz questions using Ollama
- **Swiss-System Tournament**: Intelligent pairing algorithm for fair competition across multiple rounds
- **Teacher Dashboard**: Manage sessions, monitor live games, review AI-generated questions
- **Student Interface**: Join sessions, answer questions in competitive 1v1 matchups, track scores
- **Leaderboard System**: Track player rankings, wins, draws, losses, and tiebreak scores
- **Session Management**: Create quiz sessions with custom join codes, control game flow

---

## 📋 Prerequisites

Before running the application, ensure you have the following installed:

### Required Software
- **Node.js** (v14 or higher) - [Download](https://nodejs.org/)
- **npm** (comes with Node.js)
- **MySQL Server** (v5.7 or higher) - [Download](https://dev.mysql.com/downloads/mysql/)
- **Ollama** (for AI question generation) - [Download](https://ollama.ai/)

### Verify Installations
```bash
node --version
npm --version
mysql --version
```

---

## 🔧 Environment Setup

### 1. **MySQL Database Setup**

**Start MySQL Server:**
- **Windows**: Open Services app → find MySQL → right-click → Start
- **Mac**: `brew services start mysql`
- **Linux**: `sudo systemctl start mysql`

**Verify Connection:**
```bash
mysql -u root -p
# Enter your MySQL root password
# If connected, you should see: mysql>
# Type: exit
```

**Change MySQL Root Password (if not already 'root'):**
```bash
mysql -u root -p
# Enter current password when prompted
ALTER USER 'root'@'localhost' IDENTIFIED BY 'root';
FLUSH PRIVILEGES;
exit
```

**Create Database and Schema:**
See the **Database Schema** section below for complete SQL setup instructions.

### 2. **Ollama Setup**

**Install and Run Ollama:**
1. Download from [ollama.ai](https://ollama.ai/)
2. Install and start the application
3. Pull the required model:
   ```bash
   ollama pull mistral
   ```
4. Verify Ollama is running: http://localhost:11434

---

## 🚀 Installation & Setup

### Step 1: Clone or Extract the Repository
```bash
cd quiz-tournament
```

### Step 2: Backend Setup

**Navigate to backend:**
```bash
cd backend
```

**Install dependencies:**
```bash
npm install
```

**Configure environment variables:**
Create a `.env` file in the `backend` directory (see `.env.example` for reference):
```
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=root
DB_NAME=quiz_app
DB_PORT=3306
OLLAMA_BASE_URL=http://localhost:11434
NODE_ENV=development
PORT=5000
```

**Start backend server:**
```bash
npm run dev
```
Expected output: `Server listening on http://localhost:5000`

### Step 3: Frontend Setup

**In a new terminal, navigate to frontend:**
```bash
cd frontend
```

**Install dependencies:**
```bash
npm install
```

**Configure environment variables:**
Create a `.env.local` file in the `frontend` directory:
```
VITE_API_URL=http://localhost:5000
```

**Start frontend dev server:**
```bash
npm run dev
```
Expected output: `Local: http://localhost:5173/`

### Step 4: Database Setup

**Open MySQL in a terminal:**
```bash
mysql -u root -p
# Enter password: root
```

**Copy and paste the complete SQL schema** (see **Database Schema** section below):
```sql
CREATE DATABASE IF NOT EXISTS quiz_app CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE quiz_app;
-- [Paste all the SQL commands from the schema below]
```

---

## 📊 Database Schema

Run the following SQL commands to set up your database:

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

---

## 🏃 Running the Application

### Full Setup (First Time)
1. **Terminal 1 - Backend:**
   ```bash
   cd backend
   npm install
   npm run dev
   ```

2. **Terminal 2 - Frontend:**
   ```bash
   cd frontend
   npm install
   npm run dev
   ```

3. **Access the app:**
   - Open browser: http://localhost:5173/
   - Create or join a quiz session

### Subsequent Runs
If dependencies are already installed:
```bash
# Terminal 1
cd backend && npm run dev

# Terminal 2
cd frontend && npm run dev
```

---

## 🔑 Key Configuration Files

### Backend
- **`.env`** - Database credentials, Ollama URL, server port
- **`server.js`** - Express server setup with WebSocket
- **`routes/`** - API endpoints (sessions, questions, PDFs, etc.)

### Frontend
- **`.env.local`** - API URL configuration
- **`src/main.jsx`** - App routing and global help modal
- **`src/pages/`** - Route pages (Landing, Play, TeacherDashboard, etc.)
- **`src/index.css`** - Global styles and animations

---

## 🧪 Testing the Application

### As a Teacher
1. Navigate to http://localhost:5173/
2. Click "Teacher Mode"
3. Upload a PDF → AI generates question drafts
4. Review/approve questions
5. Create a new session and select approved questions
6. Share join code with students

### As a Student
1. Navigate to http://localhost:5173/
2. Click "Join Session"
3. Enter join code provided by teacher
4. Enter your name and wait for matches
5. Answer questions competitively
6. View real-time leaderboard

---

## 📁 Project Structure

```
quiz-tournament/
├── backend/
│   ├── server.js                 # Express server & WebSocket setup
│   ├── routes.sessions.js        # Session management endpoints
│   ├── routes.questions.js       # Question endpoints
│   ├── routes.pdfs.js            # PDF upload & processing
│   ├── routes.generate.js        # AI question generation
│   ├── routes.drafts.js          # Draft question review
│   ├── package.json
│   ├── .env                      # Database & service credentials
│   └── uploads/                  # PDF storage
├── frontend/
│   ├── src/
│   │   ├── main.jsx              # Router & global components
│   │   ├── App.jsx               # App wrapper
│   │   ├── index.css             # Global styles
│   │   ├── pages/
│   │   │   ├── Landing.jsx       # Home page
│   │   │   ├── TeacherAuth.jsx   # Teacher login
│   │   │   ├── TeacherDashboard.jsx
│   │   │   ├── TeacherLibrary.jsx
│   │   │   ├── StudentJoin.jsx   # Join session
│   │   │   ├── Play.jsx          # Quiz gameplay
│   │   │   └── ReviewDrafts.jsx  # Manage PDFs & drafts
│   │   └── socket.js             # WebSocket client
│   ├── package.json
│   ├── .env.local                # Frontend config
│   └── vite.config.js
├── quiz_app.sql                  # Database schema backup
└── README.md                      # This file
```

---

## 🔗 API Endpoints Summary

### Sessions
- `GET /sessions/:id` - Get session details
- `POST /sessions` - Create new session
- `GET /sessions/:id/leaderboard` - Get leaderboard
- `POST /sessions/:id/start` - Start session
- `POST /sessions/:id/end` - End session

### Questions
- `GET /questions` - Get approved questions
- `POST /questions` - Create question
- `GET /questions/:id` - Get question details

### PDFs
- `POST /pdfs/upload` - Upload PDF
- `GET /pdfs` - List PDFs
- `DELETE /pdfs/:id` - Delete PDF

### Drafts
- `GET /drafts` - Get question drafts
- `PATCH /drafts/:id/approve` - Approve draft
- `DELETE /drafts/:id` - Reject draft

---

## 🎨 Technology Stack

### Backend
- **Framework**: Express.js (Node.js)
- **Database**: MySQL
- **Real-time**: Socket.io (WebSocket)
- **AI**: Ollama (Local LLM)
- **File Handling**: Multer for PDF uploads
- **API**: RESTful architecture

### Frontend
- **Framework**: React (Vite)
- **Routing**: React Router
- **Icons**: Lucide React
- **Styling**: Custom CSS with Tailwind-like utilities
- **WebSocket**: Socket.io-client

---

## 🐛 Troubleshooting

### "Cannot connect to database"
- Verify MySQL is running: `mysql -u root -p`
- Check `.env` credentials match your MySQL setup
- Ensure database `quiz_app` exists

### "Ollama connection failed"
- Ensure Ollama is running: http://localhost:11434
- Verify the `mistral` model is pulled: `ollama list`
- Check `OLLAMA_BASE_URL` in `.env`

### "Port already in use"
- Backend (5000): `netstat -ano | findstr :5000` (Windows)
- Frontend (5173): Change in `vite.config.js`

### "Cannot upload PDF"
- Ensure `backend/uploads/` directory exists
- Check file size (usually limited to 10MB)

---

## 📝 License

This project is provided as-is for educational purposes.

---

## 👥 Contributors

Quiz Tournament App - Full-stack multiplayer quiz platform

For issues or feature requests, please open an issue on GitHub.

---

## 🚀 Quick Start Checklist

- [ ] Install Node.js, MySQL, Ollama
- [ ] Clone/extract repository
- [ ] Create `.env` in backend with DB credentials
- [ ] Create `.env.local` in frontend
- [ ] Run database schema SQL script
- [ ] `npm install` in both backend and frontend
- [ ] Start backend: `npm run dev`
- [ ] Start frontend: `npm run dev`
- [ ] Open http://localhost:5173/
- [ ] Create a session as teacher or join as student
