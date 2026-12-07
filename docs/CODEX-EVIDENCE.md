# Codex evidence pack

## Scope and provenance

Dev Mahalle used Codex to inspect, run, revise, test, and package the current Smart Attendance System for submission. The source checkout already contained earlier code and commits from multiple contributors. This record covers the observed Codex submission work. Earlier implementation sessions and their model settings were unavailable for verification.

## Lifecycle record

| Stage | What happened | Evidence |
| --- | --- | --- |
| Problem and scope | Focused the reviewer walkthrough on capturing attendance and handing off a class spreadsheet. | README workflow and architecture |
| Discovery | Inspected the React, Express, Flask, and MongoDB paths. Found a stale scaffold test, a broken legacy Python environment, and tracked credentials and student data in the old checkout. | AGENTS.md, service entry points, original checkout history |
| Design | Chose a local runnable release so reviewers can test camera registration with their own consenting participant. Defined port and data-directory boundaries. | README setup and Backend/.env.example |
| Implementation | Added loopback defaults for API and ML, returned HTTP 503 when ML initialization fails, and replaced the unique attendance index's partial-filter operator with a supported status allowlist. | Backend/server.js, ml_service/face_recognition_service.py, Backend/models/Attendance.js |
| Verification | Tested Mongoose identity requirements and the unique index declaration, tested React class selection across tabs, and built React production assets. | Backend/test/attendance.test.js, frontend/src/App.test.js |
| Release | Added a GitHub verification workflow and a smoke script. Packaged a source allowlist with fresh commit history. | .github/workflows/verify.yml, scripts/smoke.mjs, Git bundle |
| Follow-through | Documented the manual camera-to-Excel walkthrough and full-stack verification gap. | README walkthrough and the validation table below |

## Capability and model choices

| Capability | Why it fit |
| --- | --- |
| Workspace inspection, Git inspection, and targeted search | Established the actual startup paths and identified files excluded from distribution. |
| In-place edits | Preserved the existing architecture and user’s latest source changes. |
| Terminal tests and build | Produced direct evidence for the schema contract, UI routing, and production compilation. |
| GitHub account lookup | Identified the signed-in account independently of the local checkout’s existing remote. |

The user-facing runtime identifies this assistant as **Codex (GPT-6 family)**. An exact model checkpoint and reasoning-effort setting were unavailable. There were no observed model switches or delegated agents in the submission pass. Targeted source searches handled routine discovery. Cross-tier startup and public-release risks were examined through the actual configuration, Git inventory, and test results.

## Validation

| Check | Outcome |
| --- | --- |
| Backend unit tests | 2 passed |
| Frontend interaction tests | 1 passed |
| Daily Excel export | Generated and reopened an XLSX with a synthetic student and verified the recorded status. |
| Frontend production build | Passed with CI=true. Browser-data freshness notices remain. |
| ML health with empty demo data | Flask test client returned HTTP 200 after MTCNN initialized. Dependency shutdown warnings appeared. |
| Local full-stack HTTP smoke check | Blocked by the execution sandbox denying loopback TCP with EPERM |
| Camera, matching, and Excel end-to-end | Manual walkthrough pending on an unrestricted local machine |
| GitHub Actions | Workflow added. Remote execution pending publication |

Release contents are limited to project source, dependency definitions, documented setup, tests, and evidence. Existing credentials, dependency trees, student records, face encodings, logs, and exports are excluded.

## Publication

Dev Mahalle prepared the current release. The original checkout retains its historical contributor record. Confirm that you have the necessary redistribution permissions before publishing the curated snapshot. The bundle records the release preparation in new commits and preserves the current source snapshot. The old object history stays in the original checkout.
