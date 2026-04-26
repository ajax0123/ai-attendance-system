# AI-Powered Classroom Management System

A Google Classroom–inspired web app for schools and training centers, with face-recognition attendance running entirely in the browser.

## Demo accounts

- Admin: `admin@demo.com` / `demo1234`
- Teacher: `teacher@demo.com` / `demo1234`
- Teacher: `rahul@demo.com` / `demo1234`

## Architecture

A pnpm monorepo with two artifacts and shared libs.

```
artifacts/
  classroom/         React + Vite frontend (port 21986, preview /)
  api-server/        Express 5 + TypeScript backend (port 8080)
  mockup-sandbox/    Component preview sandbox (used during design)
lib/
  api-spec/          OpenAPI spec at openapi.yaml — source of truth
  api-zod/           Orval-generated Zod schemas (request/response validation)
  api-client-react/  Orval-generated TanStack Query hooks
  db/                Drizzle ORM schema and Postgres pool
```

API contract is defined in `lib/api-spec/openapi.yaml`. Codegen produces Zod schemas
and React Query hooks. Run `pnpm --filter @workspace/api-spec run codegen` after
changing the spec.

## Stack

- Frontend: React 18, Vite 7, Wouter, TanStack Query, shadcn/ui, Tailwind v4,
  framer-motion, react-hook-form, face-api.js (browser-side face recognition).
- Backend: Express 5 + TypeScript, Drizzle ORM, Pino, bcryptjs for passwords.
- Database: PostgreSQL (`DATABASE_URL`).
- Auth: cookie-based session (`classroom_session` httpOnly cookie). No JWT.

## Key flows

- Admin manages teachers, classes, and (optionally) students.
- Teacher dashboard lists their classes with stats from `/api/teacher/stats`.
- Inside a class, three tabs:
  - **Stream** — class posts (announcements).
  - **People** — student roster + per-student "Register face" modal that opens
    the webcam, computes a 128-d descriptor with face-api.js, and stores it.
  - **Attendance** — live webcam panel. On Start Session, embeddings for the
    class are loaded, and a 400ms detection loop matches faces against them
    using cosine similarity. Matches above the threshold (default 0.6,
    served by `/api/config`) are auto-marked. Manual fallback is available.

## Backend routes (mounted under `/api`)

- `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`
- `GET/POST /teachers`, `DELETE /teachers/:id`            (admin)
- `GET/POST /classes`, `GET/DELETE /classes/:id`           (admin/teacher)
- `GET/POST /classes/:id/students`, `DELETE /students/:id` (admin/teacher)
- `PUT /students/:id/embedding`                            (admin/teacher)
- `GET /classes/:id/embeddings`                            (admin/teacher)
- `GET/POST /classes/:id/posts`                            (admin/teacher)
- `GET/POST /classes/:id/sessions`                         (admin/teacher)
- `GET /sessions/:id`, `PATCH /sessions/:id/close`         (admin/teacher)
- `POST /sessions/:id/mark`                                (admin/teacher)
- `GET /admin/stats`, `GET /teacher/stats`, `GET /config`
- `GET /healthz`

`GET /sessions/:id` is polled every 1.5s by the live attendance UI to keep the
roster of marked students fresh without WebSockets.

## Database schema

`users`, `auth_sessions`, `classes`, `students` (with `face_embedding real[]` and
unique `(class_id, roll_number)`), `posts`, `attendance_sessions`,
`attendance_records` (unique `(session_id, student_id)`).

## Scripts

- `pnpm --filter @workspace/db run push` — apply Drizzle schema.
- `pnpm --filter @workspace/api-server exec tsx src/scripts/seed.ts` — seed demo data.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client/zod.

## Notes

- Face-api.js model files are loaded from
  `https://justadudewhohacks.github.io/face-api.js/models` on first use.
- HTTPS or localhost is required for `getUserMedia` to work — the published URL
  is HTTPS, so no special handling is needed in production.
- Session cookie is `secure: true` in production and `secure: false` in dev,
  with `sameSite: "lax"` and a 7-day TTL.
