# AI-Powered Classroom Management System

A full-stack classroom and attendance application for administrators and teachers. The project combines class rosters, class announcements, attendance sessions, role-based dashboards, and browser-based face recognition.

Face registration and detection use `face-api.js` directly in the React frontend. Models are downloaded by the browser, face embeddings are stored in MongoDB, and the Express API records and de-duplicates attendance entries.

## Table of Contents

- [Project Status](#project-status)
- [Implemented Features](#implemented-features)
- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [User Workflows](#user-workflows)
- [API Overview](#api-overview)
- [Data Model](#data-model)
- [Getting Started](#getting-started)
- [Configuration](#configuration)
- [Development Commands](#development-commands)
- [Testing and Validation](#testing-and-validation)
- [Known Limitations](#known-limitations)
- [Project Structure](#project-structure)
- [License](#license)

## Project Status

This is a working full-stack application prototype that supports local development and demonstration.

- **Application type:** Full-stack classroom management application
- **Primary users:** Administrators and teachers
- **Backend:** Implemented with Express and MongoDB
- **Frontend:** Implemented with React and Vite
- **Face recognition:** Implemented in the browser with `face-api.js`
- **Separate AI microservice:** Not present in the repository
- **Deployment configuration:** No Docker or CI/CD configuration is included
- **Automated test suite:** No formal test suite or CI workflow is present

## Implemented Features

### Role-based access

- Cookie-backed login and logout
- Admin and teacher roles
- Seven-day server-side session records
- Route and API authorization by role
- Teacher restrictions for assigned classes

### Administration

- Create, list, and delete teachers
- Create and delete classes
- Assign and unassign teachers to or from classes
- View aggregate teacher, class, and student statistics
- View today's attendance session and marked-record totals

### Classroom management

- Teacher-specific class views
- Class student rosters
- Student creation and deletion
- Per-class roll-number uniqueness
- Class announcements and stream posts
- Attendance totals per student and lecture

### Attendance

- Start one active attendance session per class per day
- Close active sessions
- View active-session records and session history
- Mark a student manually
- Mark detected students automatically
- Prevent duplicate attendance records with a MongoDB unique index
- Ignore duplicate marks returned by the idempotent API
- Capture an on-screen snapshot for the active attendance session

### Face recognition

- Download Tiny Face Detector, 68-point landmark, and face-recognition models at runtime
- Capture a student's face and store its descriptor
- Register or replace a student's face embedding
- Detect multiple faces from live camera frames
- Match descriptors with cosine similarity
- Apply a configurable confidence threshold
- Disable automatic attendance with `AI_ATTENDANCE_ENABLED`

## Architecture

```mermaid
flowchart LR
    Browser["React/Vite frontend"]
    API["Express API"]
    Mongo["MongoDB"]
    CDN["face-api.js model host"]

    Browser <-->|"/api over HTTP"| API
    API <-->|"Mongoose"| Mongo
    Browser <-->|"Download ML models"| CDN
    Browser -->|"Camera frames"| Browser
    Browser -->|"Embeddings and match results"| API
```

The browser owns face model loading and inference. It requests face descriptors for student registration and live frames during attendance. The Express API validates requests, applies authentication and authorization, and persists embeddings and attendance records in MongoDB.

```mermaid
sequenceDiagram
    actor Teacher
    participant UI as React frontend
    participant API as Express API
    participant DB as MongoDB
    participant Models as face-api.js models

    Teacher->>UI: Open student registration
    UI->>Models: Load face models
    Teacher->>UI: Capture face
    UI->>UI: Generate 128-value descriptor
    UI->>API: PUT /api/students/:id/embedding
    API->>DB: Store embedding

    Teacher->>UI: Start attendance
    UI->>API: POST /api/classes/:id/sessions
    API->>DB: Create active session
    UI->>API: GET class embeddings
    loop At configured frame interval
        UI->>UI: Detect and match faces
        UI->>API: POST /api/sessions/:id/mark
        API->>DB: Insert unique attendance record
    end
    Teacher->>UI: Close session
    UI->>API: PATCH /api/sessions/:id/close
    API->>DB: Mark session closed
```

## Technology Stack

| Area | Technology |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 4 |
| UI | Radix UI, Lucide icons, Framer Motion, Sonner |
| Frontend state | TanStack React Query, React state, React Hook Form |
| Routing | Wouter |
| Validation | Zod |
| API client | Generated React Query hooks and generated Zod schemas |
| Backend | Node.js, Express 5 |
| Database | MongoDB with Mongoose 8 |
| Authentication | bcrypt password hashes and HttpOnly session cookies |
| Face recognition | `face-api.js` 0.22.2 |
| Logging | Pino |
| Build tooling | esbuild, TypeScript, pnpm workspaces |

## User Workflows

### Administrator

1. Sign in with an admin account.
2. View system totals and today's session statistics.
3. Create or delete teacher accounts.
4. Create classes and assign teachers.
5. Open a class to manage its roster and face registration.

### Teacher

1. Sign in with a teacher account.
2. Open one of the assigned classes.
3. Post announcements in the class stream.
4. Review the student roster and face-registration status.
5. Start a daily attendance session.
6. Register student faces or use automatic camera detection.
7. Optionally mark a student manually.
8. Close the session and review the session summary.

## API Overview

The API is mounted under `/api`. The OpenAPI description is maintained in [`lib/api-spec/openapi.yaml`](lib/api-spec/openapi.yaml), and generated Zod and React Query clients are stored under [`lib/api-zod`](lib/api-zod) and [`lib/api-client-react`](lib/api-client-react).

Primary route groups include:

| Group | Examples |
|---|---|
| Health | `GET /api/healthz` |
| Authentication | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Teachers | `GET /api/teachers`, `POST /api/teachers`, `DELETE /api/teachers/:id` |
| Classes | `GET /api/classes`, `POST /api/classes`, `GET /api/classes/:id`, `DELETE /api/classes/:id` |
| Roster | `GET /api/classes/:id/students`, `POST /api/classes/:id/students`, `DELETE /api/students/:id` |
| Embeddings | `PUT /api/students/:id/embedding`, `GET /api/classes/:id/embeddings` |
| Posts | `GET /api/classes/:id/posts`, `POST /api/classes/:id/posts` |
| Attendance | `POST /api/classes/:id/sessions`, `GET /api/classes/:id/sessions`, `GET /api/sessions/:id`, `PATCH /api/sessions/:id/close`, `POST /api/sessions/:id/mark` |
| Statistics | `GET /api/admin/stats`, `GET /api/teacher/stats`, `GET /api/config` |

Mutating routes require the appropriate role unless a route is public, such as health or configuration. The frontend sends credentials with generated API requests and the backend stores session authentication in an HttpOnly cookie.

## Data Model

The repository uses MongoDB collections rather than SQL migrations.

| Collection | Purpose |
|---|---|
| `users` | Admin and teacher accounts, including bcrypt password hashes |
| `auth_sessions` | Cookie tokens and seven-day expiration timestamps |
| `classes` | Class names, subjects, and assigned teacher IDs |
| `students` | Student names, roll numbers, class assignments, and face embeddings |
| `posts` | Class stream announcements |
| `attendance_sessions` | Daily class attendance sessions and active/closed status |
| `attendance_records` | One marked student record per session |

MongoDB indexes include:

- Unique email addresses for users
- Unique session tokens
- Unique class and roll-number pairs for students
- Unique session and student pairs for attendance records
- TTL cleanup for expired authentication sessions

## Getting Started

### Prerequisites

- Node.js 20 or newer
- pnpm 10
- MongoDB running locally or a reachable MongoDB connection
- A browser with camera access
- Internet access for the first `face-api.js` model download

The frontend camera access is most reliable on localhost or HTTPS.

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure the environment

Create or update the root `.env` file. A safe template is provided in [`.env.example`](.env.example).

```bash
cp .env.example .env
```

Set `MONGODB_URL` to a valid MongoDB connection. For a local database:

```dotenv
MONGODB_URL=mongodb://localhost:27017/classroom
PORT=8080
NODE_ENV=development
```

### 3. Seed demonstration data

```bash
pnpm --filter @workspace/backend seed
```

The seed command creates demo admin and teacher accounts, classes, students, and class posts.

### 4. Start the API

```bash
pnpm --filter @workspace/backend dev
```

The API runs at `http://localhost:8080` by default.

### 5. Start the frontend

In a second terminal:

```bash
npm run dev
```

The frontend uses `http://localhost:21986` by default and proxies `/api` to `http://localhost:8080`.

### Demo credentials

These credentials are created by the repository's seed script:

| Role | Email | Password |
|---|---|---|
| Admin | `admin@demo.com` | `demo1234` |
| Teacher | `teacher@demo.com` | `demo1234` |

Additional demo teachers are also created; the seed script logs their email addresses and passwords during execution.

## Configuration

| Variable | Default | Purpose |
|---|---:|---|
| `PORT` | `8080` | Backend listen port |
| `MONGODB_URL` | None | MongoDB connection string |
| `NODE_ENV` | `development` | Controls secure-cookie behavior and development plugins |
| `LOG_LEVEL` | `info` | Pino log level |
| `AI_ATTENDANCE_ENABLED` | `true` | Advertises whether the UI should enable AI attendance |
| `CONFIDENCE_THRESHOLD` | `0.6` | Minimum cosine-similarity match score |
| `FRAME_INTERVAL_MS` | `400` | Delay between live detection frames |
| `BASE_PATH` | `/` | Frontend deployment base path |

The frontend reads `PORT` and `BASE_PATH` through Vite. The backend reads `PORT`, `MONGODB_URL`, logging settings, and attendance settings from the root `.env` file.

## Development Commands

```bash
# Backend build
pnpm --filter @workspace/backend build

# Backend development server
pnpm --filter @workspace/backend dev

# Seed MongoDB
pnpm --filter @workspace/backend seed

# Frontend development server
npm run dev

# Frontend production build
pnpm --filter @workspace/frontend build

# Frontend type check
pnpm --filter @workspace/frontend typecheck
```

## Testing and Validation

There is currently no configured unit, integration, end-to-end, or CI test suite.

Validation performed for this README audit:

- The backend production build completed successfully.
- The frontend production build completed successfully.
- The frontend build produced a bundle-size warning for the generated JavaScript chunk.
- Backend type checking reported TypeScript project-reference errors and route typing errors in the current repository state.
- The frontend typecheck command could not run because `tsc` was not available through the current workspace executable path.
- `backend/test.mjs` is a one-off MongoDB aggregation script, not an automated test suite.

No benchmark data, model accuracy data, or real-world face-recognition performance measurements are recorded in the repository.

## Known Limitations

- Face models are downloaded from an external GitHub Pages URL at runtime.
- Automatic recognition depends on camera quality, lighting, pose, and network/model availability.
- The repository does not include model training, model evaluation, datasets, or benchmark results.
- Face embeddings are stored as numeric arrays in MongoDB; no dedicated enrollment proof or liveness verification is implemented.
- The system does not include file uploads or external LMS integrations.
- The API has permissive CORS configuration in source and should be restricted before public deployment.
- No Docker Compose setup, database migrations, deployment manifest, or CI workflow is included.
- No formal automated test suite is configured.
- The teacher deletion route should be checked for assigned-class cleanup; the current route examines a singular `teacherId` field while the class schema stores `teacherIds`.
- The admin dashboard's overall student denominator can overcount students for the current attendance-rate calculation because it uses all students rather than per-session class rosters.
- The README does not claim production certification or production-grade biometric security.

## Project Structure

```text
Attachment-Manager/
├── backend/                    Express API and seed script
├── frontend/                   React and Vite application
├── lib/
│   ├── api-client-react/       Generated TanStack Query hooks
│   ├── api-spec/               OpenAPI specification
│   ├── api-zod/                Generated Zod schemas
│   └── db/                     Mongoose models and database connection
├── scripts/                    Workspace utility package
├── .env.example                Environment variable template
├── pnpm-workspace.yaml         pnpm workspace and catalog configuration
└── package.json                Root development scripts
```

## License

This project is licensed under the [MIT License](LICENSE).
