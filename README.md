# AI-Powered Classroom Management System

An advanced, production-ready classroom management platform inspired by Google Classroom, featuring a cutting-edge automated face-recognition attendance system. 

Designed for educational institutions to streamline class administration, communication, and attendance tracking using state-of-the-art AI.

---

## 🌟 Key Features

- **Multi-Role Access Control**: Secure, role-based dashboards for Admins and Teachers.
- **Classroom Workspaces**: Create classes, manage students, and broadcast announcements via interactive class streams.
- **AI Face-Recognition Attendance**:
  - Securely register student face embeddings.
  - Automatically detect and mark attendance with confidence scoring.
  - Idempotent attendance tracking to prevent duplicate records.
- **Real-Time Analytics**: Comprehensive statistics for admins and teachers (attendance rates, session counts, etc.).
- **Robust API & Validation**: End-to-end type safety and runtime validation using Zod schemas.

---

## 🛠 Technology Stack

This project is built as a highly modular monorepo using `pnpm` workspaces.

- **Frontend**: React v18, Vite, Tailwind CSS, Radix UI, Framer Motion, Zustand (State Management), React Query, React Router v6.
- **Backend**: Node.js v20 LTS, Express.js v4, MongoDB (Mongoose v8), Zod (Validation), Pino (Logging).
- **AI Service**: Python 3.11, FastAPI, DeepFace / face_recognition library (Planned Architecture).
- **Shared Libraries**: Auto-generated API clients (`@workspace/api-client-react`) and Zod schemas (`@workspace/api-zod`).

---

## 📂 Project Structure

```text
Attachment-Manager/
├── backend/                    # Express.js API server (Node.js)
├── frontend/                   # React + Vite web application
├── ai-service/                 # FastAPI microservice for face recognition
├── lib/                        # Shared workspace libraries
│   ├── api-client-react/       # Auto-generated TanStack Query hooks
│   ├── api-zod/                # Auto-generated Zod request/response schemas
│   └── db/                     # Database schemas and Drizzle migrations
├── scripts/                    # Workspace-level automation scripts
├── .env                        # Environment configurations
├── pnpm-workspace.yaml         # Monorepo configuration
└── package.json                # Root dependencies and workspace definitions
```

## Run the Application

The app requires both the API backend and frontend. Start each in a separate terminal from the repository root:

```bash
# Terminal 1: API backend (loads configuration from the root .env file)
pnpm --filter @workspace/backend dev

# Terminal 2: frontend
npm run dev
```

The frontend is served at `http://localhost:21986` (or the next available port) and proxies `/api` requests to the backend at `http://localhost:8080`. Make sure MongoDB is running and `MONGODB_URL` in the root `.env` points to it.

## 🔒 Authentication & Default Credentials

The system uses JWT-based authentication (HttpOnly cookies). If the database has been seeded, you can use the default demo credentials provided by the system, or register new ones through the administrative routes.
