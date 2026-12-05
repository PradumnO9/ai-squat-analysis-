# AI Squat Analyzer

Starter project for the AI squat analysis assignment.

## Stack
- Frontend: React + Vite + TypeScript
- Backend: Node.js + Express
- Upload handling: Multer
- Video processing (next stage): FFmpeg
- Pose estimation (next stage): TensorFlow.js / MoveNet

## Requirements
- Node.js 20+
- npm

## Run locally

### 1. Backend
```bash
cd backend
cp .env.example .env
npm install
npm run dev
```
Backend runs at http://localhost:5000.

### 2. Frontend
In a second terminal:
```bash
cd frontend
npm install
npm run dev
```
Frontend runs at the URL printed by Vite (normally http://localhost:5173).

## Current functionality
- Health-check endpoint: `GET /api/health`
- Video upload endpoint: `POST /api/videos`
- Upload validation for MP4, MOV and WebM
- Maximum upload size: 250 MB
- Uploaded videos are stored in `backend/uploads/`

## Not implemented yet
Frame extraction, pose estimation, repetition detection, barbell tracking,
document-grounded assessment, annotated video export and persistent history.

Do not treat the current upload response as an analysis result.
