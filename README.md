# Smart Attendance System

[![Verify](https://github.com/devmahalle/smart-attendance-system/actions/workflows/verify.yml/badge.svg)](https://github.com/devmahalle/smart-attendance-system/actions/workflows/verify.yml)

A teacher can register a participant, take a class photo, and export the day's attendance to Excel. The dashboard keeps the selected class across capture, upload, and export.

## December 2026 workshop submission

Dev Mahalle used OpenAI Codex to improve and test an attendance application. The work included releasing the webcam when the camera component closes, correcting the MongoDB attendance index, and fixing frontend dependency installation. The photo-upload walkthrough produced one Present record even after a second capture. A physical webcam walkthrough is pending.

[Codex evidence pack](docs/CODEX-EVIDENCE.md) · [Download the source with setup instructions](https://github.com/devmahalle/smart-attendance-system/archive/refs/heads/main.zip) · [Verification runs](https://github.com/devmahalle/smart-attendance-system/actions/workflows/verify.yml)

## Architecture

| Component | Local address | Responsibility |
| --- | --- | --- |
| React dashboard | http://localhost:3000 | Registration, camera, photo upload, and Excel views |
| Express API | http://localhost:5002 | Class and attendance data, Socket.IO updates, and Excel generation |
| Flask ML service | http://localhost:5001 | MTCNN face detection and DeepFace Facenet512 matching |
| MongoDB | 127.0.0.1:27017 | Student and attendance records |

## Run the source release

Install Node.js 22 with npm, MongoDB Community 8, and uv with Python 3.13 support. On macOS, add `$HOME/.local/bin` to your PATH if that is where the tools are installed. Run these commands from the project root in a fresh checkout.

```sh
npm --prefix Backend ci
npm --prefix frontend ci
cp Backend/.env.example Backend/.env
(cd ml_service && uv venv .venv --python 3.13)
(cd ml_service && uv pip install --python .venv/bin/python -r requirements.txt tf-keras)
```

Start each command in a separate terminal from the project root. Let MongoDB and the ML service start before opening the frontend.

| Order | Service | Command |
| --- | --- | --- |
| 1 | MongoDB | `mkdir -p .local-mongo && mongod --dbpath .local-mongo --bind_ip 127.0.0.1 --port 27017` |
| 2 | ML | `cd ml_service && .venv/bin/python face_recognition_service.py` |
| 3 | API | `npm --prefix Backend start` |
| 4 | Frontend | `HOST=127.0.0.1 npm --prefix frontend start` |

If the frontend stops with `EMFILE: too many open files, watch` on macOS, restart the frontend with polling enabled:

```sh
CHOKIDAR_USEPOLLING=true WATCHPACK_POLLING=true HOST=127.0.0.1 npm --prefix frontend start
```

Open [the dashboard](http://localhost:3000). The first recognition or registration may download FaceNet weights, so keep internet access available for that run. If the default model cache is read-only, start the ML service from the project root with `cd ml_service && DEEPFACE_HOME="$PWD/data" .venv/bin/python face_recognition_service.py`. The downloaded weights can be reused on later starts with the same setting. Use a fresh demo database and a consenting test participant. Keep this review instance on the local machine. Student photos and face encodings are sensitive records and are excluded from the release.

## Reviewer walkthrough

1. Open **Register Student** and add a consenting test participant with a synthetic ID, such as `DEMO001`, and a synthetic email.
2. Select the same class in the dashboard and use **Camera Capture** or **Photo Upload**.
3. Check the recognition result against the participant you registered.
4. Open **Excel Sheets** and review or export the day’s attendance.
5. Repeat capture for the same day and verify that the first attendance record remains intact.

Recognition confidence depends on image conditions and registration quality. The reviewer walkthrough is a manual acceptance check.

## Verify

```sh
npm --prefix Backend test
CI=true npm --prefix frontend test -- --watchAll=false --runInBand
npm --prefix frontend run build
node scripts/smoke.mjs
```

Run the smoke check with all four services running. It checks the ML processor, API and MongoDB readiness, API docs, and the React entry page.

Read the [Codex evidence pack](docs/CODEX-EVIDENCE.md) for the lifecycle record, capability choices, and validation status.
