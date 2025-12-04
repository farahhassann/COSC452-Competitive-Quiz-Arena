# Architecture & API Documentation

Comprehensive technical documentation for the Quiz Tournament App architecture and API endpoints.

---

## 🏗️ System Architecture

### High-Level Overview

```
┌─────────────────────────────────────────────────────────────┐
│                    Browser Clients                          │
│         (Teachers Dashboard & Student Interfaces)           │
└────────────────────────┬────────────────────────────────────┘
                         │
                    HTTP/WebSocket
                         │
┌─────────────────────────▼────────────────────────────────────┐
│                   Frontend (React + Vite)                    │
│          - Pages: Landing, Play, TeacherDashboard           │
│          - WebSocket Client (Socket.io)                     │
│          - State Management & Routing                       │
└────────────────────────┬────────────────────────────────────┘
                         │
                REST API + WebSocket
                         │
┌─────────────────────────▼────────────────────────────────────┐
│              Backend (Node.js + Express)                     │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  Routes                                              │   │
│  │  - sessions.js    (Session management)              │   │
│  │  - questions.js   (Q&A endpoints)                   │   │
│  │  - pdfs.js        (PDF uploads)                     │   │
│  │  - generate.js    (AI generation)                   │   │
│  │  - drafts.js      (Review questions)                │   │
│  └──────────────────────────────────────────────────────┘   │
│  ┌──────────────────────────────────────────────────────┐   │
│  │  WebSocket Server (Socket.io)                       │   │
│  │  - Real-time game events                            │   │
│  │  - Pairing updates                                  │   │
│  │  - Leaderboard updates                              │   │
│  └──────────────────────────────────────────────────────┘   │
└────────────────────────┬────────────────────────────────────┘
                         │
              ┌──────────┼──────────┐
              │          │          │
         MySQL DB   Ollama API   File System
       (Game Data)  (AI Models)   (PDFs)
```

---

## 🗄️ Database Schema

### Core Tables & Relationships

```sql
PDFs
├── question_drafts (AI-generated, pending review)
├── questions (Approved questions used in sessions)
└── sessions
    ├── players
    ├── session_questions (questions per round)
    ├── pairings (player matchups)
    ├── submissions (player answers)
    └── leaderboard (running scores)
```

### Table Details

| Table | Purpose | Key Fields |
|-------|---------|-----------|
| **pdfs** | Uploaded documents | id, filename, path, uploaded_at |
| **question_drafts** | AI-generated Q drafts | id, pdf_id, type, stem, choices, answer, status |
| **questions** | Approved questions | id, pdf_id, type, stem, choices, answer, status |
| **sessions** | Quiz tournaments | id, title, join_code, status, round_num, pdf_id |
| **players** | Session participants | id, session_id, display_name |
| **session_questions** | Questions per round | session_id, round_num, question_id |
| **pairings** | Player matchups | session_id, round_num, playerA_id, playerB_id |
| **submissions** | Player answers | id, session_id, round_num, player_id, question_id, answer, correct |
| **leaderboard** | Rankings/scores | session_id, player_id, points, wins, draws, losses |

---

## 🔌 API Endpoints

### Sessions

#### Create Session
```
POST /sessions
Content-Type: application/json

{
  "title": "Biology 101 Quiz",
  "pdf_id": 1
}

Response: 201 Created
{
  "id": 1,
  "title": "Biology 101 Quiz",
  "join_code": "ABC123DEF",
  "status": "lobby",
  "round_num": 0
}
```

#### Get Session Details
```
GET /sessions/:id

Response: 200 OK
{
  "id": 1,
  "title": "Biology 101 Quiz",
  "join_code": "ABC123DEF",
  "status": "live",
  "round_num": 2,
  "pdf_id": 1,
  "created_at": "2025-01-15T10:30:00Z",
  "players_count": 4
}
```

#### Start Session
```
POST /sessions/:id/start

Response: 200 OK
{
  "status": "live",
  "round_num": 1,
  "question_id": 15
}
```

#### End Session
```
POST /sessions/:id/end

Response: 200 OK
{
  "status": "ended",
  "ended_at": "2025-01-15T11:30:00Z"
}
```

#### Get Leaderboard
```
GET /sessions/:id/leaderboard

Response: 200 OK
{
  "leaderboard": [
    {
      "player_id": 1,
      "display_name": "Alice",
      "points": 15,
      "wins": 3,
      "draws": 0,
      "losses": 0,
      "tiebreak": 2.5
    },
    {
      "player_id": 2,
      "display_name": "Bob",
      "points": 12,
      "wins": 2,
      "draws": 1,
      "losses": 0,
      "tiebreak": 2.0
    }
  ]
}
```

---

### Players

#### Join Session
```
POST /sessions/:id/players
Content-Type: application/json

{
  "display_name": "Alice"
}

Response: 201 Created
{
  "id": 1,
  "session_id": 1,
  "display_name": "Alice",
  "created_at": "2025-01-15T10:30:00Z"
}
```

#### Get Players in Session
```
GET /sessions/:id/players

Response: 200 OK
{
  "players": [
    {
      "id": 1,
      "display_name": "Alice",
      "created_at": "2025-01-15T10:30:00Z"
    },
    {
      "id": 2,
      "display_name": "Bob",
      "created_at": "2025-01-15T10:32:00Z"
    }
  ]
}
```

---

### Questions

#### Get Question
```
GET /questions/:id

Response: 200 OK
{
  "id": 15,
  "type": "mcq",
  "stem": "What is the powerhouse of the cell?",
  "choice_a": "Nucleus",
  "choice_b": "Mitochondria",
  "choice_c": "Ribosome",
  "choice_d": "Chloroplast",
  "answer": "b"
}
```

#### Create Question
```
POST /questions
Content-Type: application/json

{
  "pdf_id": 1,
  "type": "mcq",
  "stem": "What is photosynthesis?",
  "choice_a": "Option A",
  "choice_b": "Option B",
  "choice_c": "Option C",
  "choice_d": "Option D",
  "answer": "a"
}

Response: 201 Created
{
  "id": 16,
  "status": "approved"
}
```

#### Get Session Questions
```
GET /sessions/:id/questions/round/:round_num

Response: 200 OK
{
  "question": {
    "id": 15,
    "type": "mcq",
    "stem": "What is the powerhouse of the cell?",
    "choice_a": "Nucleus",
    "choice_b": "Mitochondria",
    "choice_c": "Ribosome",
    "choice_d": "Chloroplast"
  }
}
```

---

### Submissions

#### Submit Answer
```
POST /submissions
Content-Type: application/json

{
  "session_id": 1,
  "round_num": 1,
  "player_id": 1,
  "question_id": 15,
  "answer": "b",
  "time_ms": 5000
}

Response: 201 Created
{
  "id": 1,
  "correct": true,
  "points": 1
}
```

#### Get Submission
```
GET /submissions/:id

Response: 200 OK
{
  "id": 1,
  "session_id": 1,
  "round_num": 1,
  "player_id": 1,
  "question_id": 15,
  "answer": "b",
  "correct": true,
  "time_ms": 5000
}
```

---

### PDFs

#### Upload PDF
```
POST /pdfs/upload
Content-Type: multipart/form-data

[Form Data]
file: <file.pdf>

Response: 201 Created
{
  "id": 1,
  "filename": "biology101.pdf",
  "path": "uploads/abc123xyz",
  "uploaded_at": "2025-01-15T10:30:00Z"
}
```

#### List PDFs
```
GET /pdfs

Response: 200 OK
{
  "pdfs": [
    {
      "id": 1,
      "filename": "biology101.pdf",
      "uploaded_at": "2025-01-15T10:30:00Z"
    }
  ]
}
```

#### Delete PDF
```
DELETE /pdfs/:id

Response: 204 No Content
```

---

### Question Drafts

#### Get Question Drafts
```
GET /drafts?pdf_id=1

Response: 200 OK
{
  "drafts": [
    {
      "id": 1,
      "pdf_id": 1,
      "type": "mcq",
      "stem": "What is the powerhouse of the cell?",
      "choice_a": "Nucleus",
      "choice_b": "Mitochondria",
      "choice_c": "Ribosome",
      "choice_d": "Chloroplast",
      "answer": "b",
      "status": "draft",
      "created_at": "2025-01-15T10:30:00Z"
    }
  ]
}
```

#### Approve Draft
```
PATCH /drafts/:id/approve

Response: 200 OK
{
  "id": 1,
  "status": "approved",
  "question_id": 15
}
```

#### Reject Draft
```
DELETE /drafts/:id

Response: 204 No Content
```

---

### AI Generation

#### Generate Questions from PDF
```
POST /generate
Content-Type: application/json

{
  "pdf_id": 1,
  "num_questions": 5,
  "difficulty": "medium"
}

Response: 202 Accepted
{
  "job_id": "job_123",
  "status": "processing",
  "estimated_time": "30s"
}
```

#### Get Generation Status
```
GET /generate/:job_id

Response: 200 OK
{
  "job_id": "job_123",
  "status": "completed",
  "drafts_count": 5
}
```

---

## 🔌 WebSocket Events

### Client to Server (Emit)

```javascript
// Player submits answer
socket.emit('player:submit', {
  session_id: 1,
  round_num: 1,
  player_id: 1,
  question_id: 15,
  answer: 'b',
  time_ms: 5000
});

// Player joins session
socket.emit('player:join', {
  session_id: 1,
  player_id: 1,
  display_name: 'Alice'
});

// Teacher starts round
socket.emit('round:start', {
  session_id: 1,
  round_num: 2
});
```

### Server to Client (Listen)

```javascript
// When pairings are ready
socket.on('pair:result', {
  session_id: 1,
  round_num: 1,
  opponent_id: 2,
  opponent_name: 'Bob',
  question: { /* question details */ }
});

// When opponent submits
socket.on('pair:submitted', {
  session_id: 1,
  round_num: 1,
  player_id: 2,
  answer: 'a',
  time_ms: 3000
});

// When round results posted
socket.on('round:results', {
  session_id: 1,
  round_num: 1,
  your_result: 'win',
  points_gained: 1,
  leaderboard: [ /* updated standings */ ]
});

// When leaderboard updates
socket.on('leaderboard:update', {
  session_id: 1,
  leaderboard: [ /* all players */ ]
});

// When session starts
socket.on('session:started', {
  session_id: 1,
  status: 'live'
});

// When session ends
socket.on('session:ended', {
  session_id: 1,
  status: 'ended',
  final_leaderboard: [ /* final standings */ ]
});
```

---

## 🎮 Game Flow Sequence Diagram

```
Teacher                     Backend                    Students
  │                           │                          │
  ├─ Create Session ────────> │                          │
  │                           │                          │
  ├─ Upload PDF ────────────> │                          │
  │                           │                          │
  ├─ Generate Questions ────> │ (Ollama AI)             │
  │                           │                          │
  ├─ Approve Drafts ────────> │                          │
  │                           │                          │
  ├─ Share Join Code ─────────────────────────────────> │
  │                           │                          │
  │                           │ <──── Join Session ──── ┤
  │                           │                          │
  ├─ Start Session ──────────> │                          │
  │                           ├─ Pairing Algorithm      │
  │                           │                          │
  │                           │ <──── Paired Notify ──── ┤
  │                           │                          │
  │                           │ ─────> Question ────────> │
  │                           │                          │
  │                           │ <──── Answer/Time ─────── ┤
  │                           │ <──── Answer/Time ─────── ┤
  │                           │                          │
  │                           ├─ Calculate Results       │
  │                           │                          │
  │                           │ ─────> Results ────────> │
  │                           │ ─────> Results ────────> │
  │                           │                          │
  │                           ├─ Update Leaderboard     │
  │                           │ ─────> Leaderboard ───> │
  │                           │                          │
  ├─ View Live Leaderboard <─ │                          │
  │                           │ [Repeat for next round]  │
  │                           │                          │
  ├─ End Session ────────────> │                          │
  │                           │ ─────> Session Ended ──> │
  │                           │                          │
```

---

## 🔒 Error Responses

### 400 Bad Request
```json
{
  "error": "Invalid request",
  "message": "Missing required fields: display_name"
}
```

### 401 Unauthorized
```json
{
  "error": "Unauthorized",
  "message": "Invalid session token"
}
```

### 404 Not Found
```json
{
  "error": "Not found",
  "message": "Session with id 999 not found"
}
```

### 409 Conflict
```json
{
  "error": "Conflict",
  "message": "Player already joined this session"
}
```

### 500 Internal Server Error
```json
{
  "error": "Internal server error",
  "message": "Database connection failed"
}
```

---

## 🧮 Scoring System

### Points Calculation

- **Correct answer**: 1 point (Swiss-system)
- **First to answer**: 0.5 bonus points (if enabled)
- **Speed bonus**: 0.25 points for answering < 3 seconds

### Tiebreaker (Sonneborn-Berger)

Used when players have same points:
```
Tiebreak = Sum of opponents' final scores
```

### Win/Draw/Loss Tracking

Per round comparison:
- **Win**: Player correct, opponent incorrect
- **Draw**: Both correct or both incorrect
- **Loss**: Player incorrect, opponent correct

---

## 🚀 Performance Considerations

### Scalability Features

- **Database Indexing**: Indexed on frequently queried fields
- **Connection Pooling**: MySQL connection pool to prevent exhaustion
- **WebSocket Namespaces**: Isolated communication per session
- **Lazy Loading**: Questions loaded per round (not all at once)

### Bottlenecks & Optimization

| Bottleneck | Solution |
|-----------|----------|
| Many concurrent players | WebSocket namespacing, horizontal scaling |
| Large PDF processing | Async job queue, queue management |
| AI generation time | Queue with priority, model caching |
| Leaderboard queries | Indexed queries, cached results |

---

## 📊 Logging & Monitoring

### Events Logged

- Session creation/deletion
- Player joins/leaves
- Question generation status
- Submission accuracy
- WebSocket connection events
- Database query errors

### Monitoring Points

- Active WebSocket connections
- Queue length for AI generation
- Database query latency
- Server memory usage
- Error rate by endpoint

---

## 🔐 Security Measures

### Implemented

- Input validation on all endpoints
- SQL injection prevention (parameterized queries)
- CORS configuration for frontend origin
- Rate limiting (optional)

### Recommendations

- Add JWT authentication for teachers
- Hash sensitive data in logs
- Use HTTPS in production
- Implement request rate limiting
- Add API key authentication for AI service

---

For implementation details, see the route files in `backend/routes/`.
