# GitHub Repository Setup Guide

This guide explains how to set up your Quiz Tournament App as a GitHub repository.

---

## 🚀 Initial GitHub Setup

### Option 1: Create New Repository on GitHub (Recommended)

**Step 1: Create repository on GitHub.com**
1. Go to https://github.com/new
2. Fill in repository details:
   - **Repository name:** `quiz-tournament` (or your preferred name)
   - **Description:** "Full-stack multiplayer quiz tournament platform with AI question generation"
   - **Visibility:** Public (or Private if you prefer)
   - **Initialize:** Leave unchecked (we'll push existing code)
3. Click **"Create repository"**

**Step 2: Connect local repository to GitHub**

In your project root directory, run:

```bash
# Initialize git if not already done
git init

# Add all files
git add .

# Create initial commit
git commit -m "Initial commit: Quiz Tournament App with full-stack setup"

# Add GitHub remote
git remote add origin https://github.com/YOUR_USERNAME/quiz-tournament.git

# Rename branch to main (if needed)
git branch -M main

# Push to GitHub
git push -u origin main
```

---

### Option 2: Mirror Existing Repository

If you already have a git repository locally:

```bash
# Add GitHub as remote
git remote add github https://github.com/YOUR_USERNAME/quiz-tournament.git

# Push to GitHub
git push -u github main
```

---

## 📁 Repository Structure

Your GitHub repository should have this structure:

```
quiz-tournament/
├── README.md                  # Main documentation (visible on GitHub home)
├── INSTALLATION.md            # Step-by-step setup guide
├── DATABASE_SETUP.md          # Database schema and setup
├── .gitignore                 # Git ignore rules
├── .github/
│   └── workflows/             # Optional: CI/CD workflows
│       └── ci.yml             # Optional: GitHub Actions
├── backend/
│   ├── server.js
│   ├── package.json
│   ├── .env.example           # Example env file
│   ├── routes.*.js
│   ├── uploads/
│   └── .gitignore             # Ignore node_modules, uploads, .env
├── frontend/
│   ├── src/
│   ├── package.json
│   ├── .env.example           # Example env file
│   ├── vite.config.js
│   └── .gitignore             # Ignore node_modules, dist, .env
└── quiz_app.sql               # Optional: database backup
```

---

## 📝 Important Files for GitHub

### 1. .gitignore (Already Created)

Ensures sensitive files aren't pushed:
- `node_modules/` directories
- `.env` files (only `.env.example` should be committed)
- Build artifacts (`dist/`, `build/`)
- IDE settings
- OS files

### 2. .env.example Files

Show users what environment variables are needed:

**backend/.env.example:**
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
```

**frontend/.env.example:**
```
VITE_API_URL=http://localhost:5000
```

### 3. README.md

The main landing page for your repository. Should include:
- Project description ✅
- Features ✅
- Prerequisites ✅
- Installation steps ✅
- Usage instructions ✅
- Troubleshooting ✅
- Technology stack ✅
- License ✅

### 4. Documentation Files

- `INSTALLATION.md` - Step-by-step setup guide ✅
- `DATABASE_SETUP.md` - Database schema and instructions ✅

---

## 🔐 GitHub Best Practices

### Commit Messages Format

Write clear, descriptive commit messages:

```bash
# Good commit messages
git commit -m "Add user authentication for teacher mode"
git commit -m "Fix leaderboard query with LEFT JOIN"
git commit -m "Implement waiting-for-opponent screen"

# Avoid vague messages
git commit -m "Fixed stuff"
git commit -m "Updates"
```

### Branching Strategy

For larger changes, use branches:

```bash
# Create feature branch
git checkout -b feature/session-settings

# Make changes and commit
git add .
git commit -m "Add session timeout settings"

# Push to GitHub
git push origin feature/session-settings

# On GitHub: Create Pull Request and merge to main
```

### Tags for Releases

Mark stable versions:

```bash
# Create a tag
git tag -a v1.0.0 -m "Release version 1.0.0"

# Push tags to GitHub
git push origin v1.0.0
```

---

## 🔧 GitHub Configuration

### 1. Add Topics (Tags)

On GitHub repository page:
- Click **About** (gear icon on right)
- Add topics: `quiz`, `tournament`, `react`, `nodejs`, `mysql`, `educational`
- Save

### 2. Enable Issues and Discussions

- Settings → Features → Issues (enable)
- Settings → Features → Discussions (enable for community feedback)

### 3. Add Collaborators

If working with others:
- Settings → Collaborators → Add people
- Set permissions (Read, Triage, Write, Admin)

### 4. Add Repository Description

- Click **About** → Edit
- Add description: "Full-stack multiplayer quiz tournament with AI question generation"
- Add website/homepage URL (if hosting)

---

## 📚 README Structure (Checklist)

Your README.md should include:

- ✅ Project title and description
- ✅ Features list
- ✅ Prerequisites and dependencies
- ✅ Installation and setup instructions
- ✅ Database setup guide
- ✅ Configuration (environment variables)
- ✅ Running the application
- ✅ Project structure overview
- ✅ API endpoints summary
- ✅ Technology stack
- ✅ Troubleshooting guide
- ✅ License information
- ✅ Contributing guidelines (optional)
- ✅ Quick start checklist

---

## 🚀 Publishing to GitHub

### Final Push Checklist

- [ ] `.env` files not in repo (only `.env.example`)
- [ ] `node_modules/` not in repo
- [ ] `.gitignore` is comprehensive
- [ ] README.md is complete and clear
- [ ] All documentation files present
- [ ] Database schema documented
- [ ] No API keys or secrets in code
- [ ] All features documented

### Push to GitHub

```bash
# Make sure all changes are committed
git status
# Should show: "On branch main, nothing to commit"

# Push to GitHub
git push origin main

# Verify on GitHub.com
```

---

## 🌐 Optional: GitHub Pages (for Documentation)

If you want a dedicated documentation site:

1. Enable GitHub Pages in Settings → Pages
2. Select branch: `main`
3. Select folder: `/docs`
4. Your docs will be available at: `https://YOUR_USERNAME.github.io/quiz-tournament/`

---

## 📋 Contributing Guidelines (Optional)

Create a `CONTRIBUTING.md` file for external contributors:

```markdown
# Contributing to Quiz Tournament App

## How to Contribute

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/YourFeature`
3. Commit changes: `git commit -m "Add YourFeature"`
4. Push to branch: `git push origin feature/YourFeature`
5. Open a Pull Request

## Code Style

- Follow existing code patterns
- Write descriptive commit messages
- Test before submitting PR

## Reporting Issues

Use GitHub Issues to report bugs or suggest features.
```

---

## 🔄 CI/CD with GitHub Actions (Advanced)

Optional: Add automated testing and deployment.

Create `.github/workflows/ci.yml`:

```yaml
name: CI

on: [push, pull_request]

jobs:
  build:
    runs-on: ubuntu-latest
    
    steps:
      - uses: actions/checkout@v2
      
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      
      - name: Install backend dependencies
        run: cd backend && npm install
      
      - name: Install frontend dependencies
        run: cd frontend && npm install
      
      - name: Build frontend
        run: cd frontend && npm run build
```

---

## ✅ Final Verification

After pushing to GitHub:

1. Visit your repository: `https://github.com/YOUR_USERNAME/quiz-tournament`
2. Verify all files are present
3. Check README renders correctly
4. Click on files to ensure code is visible
5. Test that `.env` files are NOT present

---

## 📱 Sharing Your Repository

Once on GitHub, you can share:

- **Repository URL:** `https://github.com/YOUR_USERNAME/quiz-tournament`
- **Clone command:** `git clone https://github.com/YOUR_USERNAME/quiz-tournament.git`
- **Direct link to files:** Click on any file in the repo

---

## 🎯 Next Steps

1. Push repository to GitHub
2. Add badges to README (build status, license, etc.)
3. Set up GitHub Actions for CI/CD (optional)
4. Create GitHub Releases for versions
5. Promote on social media / dev communities
6. Gather community feedback

For more info: https://docs.github.com/
