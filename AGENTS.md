# AGENTS.md

Instructions for AI coding agents (ChatGPT Codex and compatible agents) working in this repository.

## Project Architecture

Smart Attendance System is a 3-tier face-recognition attendance application:

- **`frontend/`**: React 19 UI (`react-scripts 5.0.1`), runs on port `3000`.
  - Communicates with the Backend REST & Socket.IO API at `http://localhost:5002/api` (`REACT_APP_API_URL` override supported).
  - Checks ML service health directly at `http://localhost:5001/health` in `LiveFeed.js`.
- **`Backend/`**: Node.js (Express 5 + Mongoose 8 + Socket.IO 4) server (`server.js`), runs on port `5002` (configured in `Backend/.env`).
  - Requires a running MongoDB instance at `MONGO_URI` (`mongodb://localhost:27017/smart_attendance_system` by default). `Backend/config/database.js` retries 5 times and exits with code `1` if MongoDB is unreachable.
  - Calls the ML service via `ML_SERVICE_URL` (`http://localhost:5001`).
  - Generates daily and monthly Excel attendance sheets via `Backend/services/excelService.js`.
- **`ml_service/`**: Python Flask + Flask-SocketIO service (`face_recognition_service.py`), runs on port `5001`.
  - Uses `FaceProcessor` (`ml_service/face_processor.py`) with `MTCNN` and `DeepFace` (`Facenet512`).
  - Persists face embeddings and metadata in `ml_service/data/face_encodings.pkl` and `ml_service/data/student_metadata.json`.

## Runtime & Toolchain Prerequisites

- **Node.js**: `v22.x` LTS (or `v20.x`) and `npm`
- **Python**: `3.13` (recommended with `uv`)
- **Database**: MongoDB Community Server `8.x` (`mongod`) listening on `127.0.0.1:27017`

> On this macOS setup, `node`, `npm`, `npx`, `uv`, and `mongod` are installed in `~/.local/bin` (with data in `~/.local/var/mongodb` and logs in `~/.local/var/log/mongodb/mongod.log`). Ensure `PATH="$HOME/.local/bin:$PATH"` is active.

## Environment Setup

### 1. Backend
```bash
cd Backend
npm install
```

### 2. Frontend
```bash
cd frontend
npm install
```

### 3. ML Service
Ignore the legacy Windows virtualenvs (`ml_service/venv`, `ml_service/venv312`) and old Homebrew symlink venv (`ml_service/venv_mac`). Use `ml_service/.venv`:

```bash
cd ml_service
uv venv .venv --python 3.13
uv pip install --python .venv/bin/python -r requirements.txt tf-keras
```
(`tf-keras` is required alongside `tensorflow>=2.20` for `deepface` / Keras 3 compatibility.)

## Running the Full Stack

Start services in the following order:

1. **MongoDB** (`27017`):
   ```bash
   mkdir -p ~/.local/var/mongodb ~/.local/var/log/mongodb
   mongod --dbpath ~/.local/var/mongodb --logpath ~/.local/var/log/mongodb/mongod.log --bind_ip 127.0.0.1 --port 27017
   ```
2. **ML Service** (`5001`):
   ```bash
   cd ml_service && ./.venv/bin/python face_recognition_service.py
   ```
3. **Backend API** (`5002`):
   ```bash
   cd Backend && node server.js
   ```
4. **Frontend App** (`3000`):
   ```bash
   cd frontend && npm start
   ```

## Build & Verification

- **Frontend production build**:
  ```bash
  cd frontend && npm run build
  ```
- **Frontend tests**:
  ```bash
  cd frontend && CI=true npm test
  ```
- **Service health checks**:
  ```bash
  curl -s http://localhost:5001/health
  curl -s http://localhost:5002/api/health
  curl -s http://localhost:5002/api/docs
  curl -I http://localhost:3000
  ```

## Repo Conventions & Guardrails

- **ML data consistency**: `ml_service/data/face_encodings.pkl` and `ml_service/data/student_metadata.json` are paired. Do not modify student IDs or entries in one without updating the other via the registration/processor pipeline.
- **Branding**: Keep all UI, API docs, and Excel export titles under generic `Smart Attendance System` branding.
- **Backend configuration**: Check `Backend/.env` before changing ports (`PORT=5002`, `ML_SERVICE_URL=http://localhost:5001`, `MONGO_URI=mongodb://localhost:27017/smart_attendance_system`).
- **Generated files**: Avoid committing `.venv/`, `logs/`, `frontend/build/`, or generated spreadsheets in `Backend/exports/`.
