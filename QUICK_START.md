# Quick Start Scripts

Scripts to quickly set up and run the application. Choose the one for your operating system.

---

## 🪟 Windows (PowerShell)

### 1. First-Time Setup Script

Create a file named `setup.ps1` in the project root:

```powershell
# Quiz Tournament App - First Time Setup (Windows)

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Quiz Tournament App - Setup Script" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# Check Node.js
Write-Host "`n[1/5] Checking Node.js..." -ForegroundColor Yellow
node --version
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Node.js not found. Download from https://nodejs.org/" -ForegroundColor Red
    exit 1
}

# Check npm
Write-Host "`n[2/5] Checking npm..." -ForegroundColor Yellow
npm --version
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: npm not found." -ForegroundColor Red
    exit 1
}

# Backend setup
Write-Host "`n[3/5] Setting up backend..." -ForegroundColor Yellow
Push-Location backend
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Backend npm install failed" -ForegroundColor Red
    exit 1
}

# Check if .env exists
if (-not (Test-Path ".env")) {
    Write-Host "Creating .env from .env.example..." -ForegroundColor Cyan
    Copy-Item ".env.example" ".env"
    Write-Host "IMPORTANT: Update .env with your MySQL password!" -ForegroundColor Red
}
Pop-Location

# Frontend setup
Write-Host "`n[4/5] Setting up frontend..." -ForegroundColor Yellow
Push-Location frontend
npm install
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Frontend npm install failed" -ForegroundColor Red
    exit 1
}

# Check if .env.local exists
if (-not (Test-Path ".env.local")) {
    Write-Host "Creating .env.local from .env.example..." -ForegroundColor Cyan
    Copy-Item ".env.example" ".env.local"
}
Pop-Location

Write-Host "`n[5/5] Setup Complete!" -ForegroundColor Green
Write-Host "`nNext steps:" -ForegroundColor Cyan
Write-Host "1. Update backend/.env with your MySQL credentials"
Write-Host "2. Run database schema (see DATABASE_SETUP.md)"
Write-Host "3. Start Ollama (if using AI features)"
Write-Host "4. Run start-dev.ps1 to start both servers"
```

### 2. Development Start Script

Create a file named `start-dev.ps1`:

```powershell
# Quiz Tournament App - Start Development Servers (Windows)

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Starting Quiz Tournament App" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan

# Check if running as admin (optional, for better process management)
$admin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] 'Administrator')

# Start backend
Write-Host "`n[1/2] Starting backend server..." -ForegroundColor Yellow
Push-Location backend
Start-Process pwsh -ArgumentList "-NoExit", "-Command", "npm run dev" -WindowStyle Normal
Pop-Location

# Wait a moment for backend to start
Start-Sleep -Seconds 3

# Start frontend
Write-Host "`n[2/2] Starting frontend server..." -ForegroundColor Yellow
Push-Location frontend
Start-Process pwsh -ArgumentList "-NoExit", "-Command", "npm run dev" -WindowStyle Normal
Pop-Location

Write-Host "`n=====================================" -ForegroundColor Green
Write-Host "Both servers are starting!" -ForegroundColor Green
Write-Host "=====================================" -ForegroundColor Green
Write-Host "`nBackend: http://localhost:5000" -ForegroundColor Cyan
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Cyan
Write-Host "`nPress CTRL+C in each window to stop servers" -ForegroundColor Yellow
```

**Run scripts:**
```powershell
# First time only
.\setup.ps1

# Every time you want to start development
.\start-dev.ps1
```

---

## 🍎 macOS / Linux (Bash)

### 1. First-Time Setup Script

Create a file named `setup.sh` in the project root:

```bash
#!/bin/bash

# Quiz Tournament App - First Time Setup (macOS/Linux)

echo "====================================="
echo "Quiz Tournament App - Setup Script"
echo "====================================="

# Check Node.js
echo -e "\n[1/5] Checking Node.js..."
node --version || { echo "ERROR: Node.js not found. Download from https://nodejs.org/"; exit 1; }

# Check npm
echo -e "\n[2/5] Checking npm..."
npm --version || { echo "ERROR: npm not found."; exit 1; }

# Backend setup
echo -e "\n[3/5] Setting up backend..."
cd backend
npm install || { echo "ERROR: Backend npm install failed"; exit 1; }

# Check if .env exists
if [ ! -f ".env" ]; then
    echo "Creating .env from .env.example..."
    cp .env.example .env
    echo -e "\033[0;31mIMPORTANT: Update .env with your MySQL password!\033[0m"
fi
cd ..

# Frontend setup
echo -e "\n[4/5] Setting up frontend..."
cd frontend
npm install || { echo "ERROR: Frontend npm install failed"; exit 1; }

# Check if .env.local exists
if [ ! -f ".env.local" ]; then
    echo "Creating .env.local from .env.example..."
    cp .env.example .env.local
fi
cd ..

echo -e "\n[5/5] Setup Complete!"
echo -e "\033[0;32mNext steps:\033[0m"
echo "1. Update backend/.env with your MySQL credentials"
echo "2. Run database schema (see DATABASE_SETUP.md)"
echo "3. Start Ollama (if using AI features)"
echo "4. Run ./start-dev.sh to start both servers"
```

### 2. Development Start Script

Create a file named `start-dev.sh`:

```bash
#!/bin/bash

# Quiz Tournament App - Start Development Servers (macOS/Linux)

echo "====================================="
echo "Starting Quiz Tournament App"
echo "====================================="

# Start backend
echo -e "\n[1/2] Starting backend server..."
cd backend
npm run dev &
BACKEND_PID=$!
cd ..

# Wait for backend to start
sleep 3

# Start frontend
echo -e "\n[2/2] Starting frontend server..."
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo -e "\n====================================="
echo -e "\033[0;32mBoth servers are starting!\033[0m"
echo "====================================="
echo -e "Backend: http://localhost:5000"
echo -e "Frontend: http://localhost:5173"
echo -e "\n\033[0;33mPress CTRL+C to stop all servers\033[0m"

# Wait for user interrupt
trap "kill $BACKEND_PID $FRONTEND_PID" SIGINT
wait
```

**Make scripts executable and run:**
```bash
# Make executable
chmod +x setup.sh start-dev.sh

# First time only
./setup.sh

# Every time you want to start development
./start-dev.sh
```

---

## 🐧 Linux (Systemd - Optional Advanced Setup)

Create systemd service files for persistent running.

**File: `/etc/systemd/system/quiz-app-backend.service`**
```ini
[Unit]
Description=Quiz Tournament App Backend
After=mysql.service

[Service]
Type=simple
User=your-user
WorkingDirectory=/path/to/quiz-tournament/backend
ExecStart=/usr/bin/npm run dev
Restart=always

[Install]
WantedBy=multi-user.target
```

**Manage services:**
```bash
# Start
sudo systemctl start quiz-app-backend

# Stop
sudo systemctl stop quiz-app-backend

# Restart
sudo systemctl restart quiz-app-backend

# View logs
sudo journalctl -u quiz-app-backend -f
```

---

## 📋 Manual Alternative (No Scripts)

If scripts don't work, run commands manually:

### First Time Setup
```bash
cd backend
npm install
# Copy .env.example to .env and update
cd ../frontend
npm install
# Copy .env.example to .env.local
```

### Start Development
**Terminal 1 (Backend):**
```bash
cd backend
npm run dev
```

**Terminal 2 (Frontend):**
```bash
cd frontend
npm run dev
```

---

## 🔍 Troubleshooting Scripts

### Script won't run (Windows)
```powershell
# Set execution policy
Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
```

### Script won't run (macOS/Linux)
```bash
# Make executable
chmod +x setup.sh start-dev.sh

# Run with bash explicitly
bash setup.sh
bash start-dev.sh
```

### Check if ports are in use
```bash
# Windows
netstat -ano | findstr :5000
netstat -ano | findstr :5173

# macOS/Linux
lsof -i :5000
lsof -i :5173
```

---

## ✅ Verification After Running Scripts

- [ ] Backend running on http://localhost:5000
- [ ] Frontend running on http://localhost:5173
- [ ] Both npm install completed without errors
- [ ] `.env` and `.env.local` files created
- [ ] No dependency warnings

All good? Open http://localhost:5173/ in your browser!
