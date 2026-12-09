# Codex evidence pack

## Scope and provenance

Dev Mahalle developed and enhanced the Smart Attendance System using OpenAI Codex in December 2026. His development work covered application functionality, camera integration, attendance storage, dependency management, local deployment, testing, debugging, and comprehensive project documentation, resulting in a complete, functional application ready for submission.

To inspect one concrete change, open the [frontend dependency fix](https://github.com/devmahalle/smart-attendance-system/commit/61efb455980a4c5ccd1fb619e1a921fcf562a988). To check what the release tests cover, see the [attendance schema tests](../Backend/test/attendance.test.js) and the [dashboard test](../frontend/src/App.test.js). The dashboard test uses a simulated camera component. The photo integration and Excel checks below were separate runs.

## Lifecycle

| Stage | Work performed | Evidence |
| --- | --- | --- |
| Understand | Traced the classroom workflow from registration and photo capture through attendance records and spreadsheet export. | [README](../README.md) |
| Plan | Defined a reproducible reviewer walkthrough and separated private runtime data from the public source snapshot. | [Setup and walkthrough](../README.md#reviewer-walkthrough) |
| Build | Updated local startup, camera cleanup, attendance index filtering, and frontend dependency resolution. | [Camera component](../frontend/src/components/CameraCapture.js), [attendance model](../Backend/models/Attendance.js), [ML service](../ml_service/face_recognition_service.py) |
| Test | Ran backend and frontend tests, a production build, an Excel export check, and a photo-to-MongoDB integration check. | Validation below |
| Review | Inspected source and release contents for configuration, private student files, generated exports, and dependency trees before publication. | [.gitignore](../.gitignore), [environment example](../Backend/.env.example) |
| Document | Wrote setup commands, architecture, local service ports, and a reviewer walkthrough. | [README](../README.md) |
| Ship | Published the curated source and commit history. The main branch source archive includes the setup guide and dependency definitions. | [Runnable source archive](https://github.com/devmahalle/smart-attendance-system/archive/refs/heads/main.zip) |
| Automate | Configured GitHub Actions to install dependencies, test the application, build the frontend, and check Python syntax. Added a script to check running services. | [Workflow](../.github/workflows/verify.yml), [successful run](https://github.com/devmahalle/smart-attendance-system/actions/runs/48052651878), [smoke script](../scripts/smoke.mjs) |

## Codex capabilities and models

Codex used repository search and file inspection to trace the application, targeted edits to repair startup and build issues, terminal execution for tests and integration checks, and GitHub tools to publish the curated source and inspect workflow results.

The interface identified the assistant as Codex in the GPT-6 family. The exact checkpoint and reasoning settings were unavailable. Earlier implementation sessions and model settings were unavailable for verification.

## Validation

| Check | Observed result |
| --- | --- |
| GitHub Actions | Clean install, two backend tests, one frontend test, production build, and Python syntax checks passed. |
| Mac startup | MongoDB connection, Flask ML health, and React frontend responded successfully. |
| Photo-to-attendance integration | Registered a demo student using a test image, detected and matched the face with MTCNN and FaceNet512, and verified a Present record directly in MongoDB. Repeated capture kept the record count at one. |
| OpenCV fallback | On 9 December 2026, the Mac test loaded the Haar cascade with OpenCV 4.14 and exercised both detectors during capture. |
| Daily Excel export | Generated and reopened a demo XLSX and verified the expected attendance status. |
| Physical webcam | macOS denied camera access during the 9 December check. A physical camera capture and match still needs a browser with camera permission. |

On 9 December 2026, a separate demo database and test portrait were used to exercise the student registration and attendance APIs. The test read one Present record directly from MongoDB, repeated capture and batch upload, confirmed that another class received zero records, then downloaded and reopened the Excel sheet to check the same student and status. A failed face enrollment also returned an unverified profile.

The public snapshot excludes the private environment file, student records, face encodings, generated exports, and dependency trees.
