# Folder Structure

After restructuring (2026-05-01), the project follows this layout:

```
Attachment-Manager/
├── backend/                    # Express.js API server (port 8080)
│   ├── src/
│   │   ├── app.ts
│   │   ├── index.ts           # Entry point
│   │   ├── lib/               # Backend utilities (auth, logger)
│   │   ├── routes/            # API endpoints
│   │   ├── scripts/           # Database seeding
│   │   └── types/             # TypeScript definitions
│   ├── dist/                  # Compiled output
│   ├── build.mjs              # esbuild config
│   ├── package.json           # @workspace/backend
│   └── tsconfig.json
│
├── frontend/                   # React + Vite app (port 21986)
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── components/        # UI components
│   │   ├── pages/             # Page components
│   │   ├── hooks/             # Custom hooks
│   │   ├── lib/               # Frontend utils
│   │   └── index.css
│   ├── dist/                  # Build output
│   ├── public/                # Static assets
│   ├── package.json           # @workspace/frontend
│   ├── vite.config.ts
│   └── tsconfig.json
│
├── ai-service/                # FastAPI microservice (port 8001, placeholder)
│   ├── app/
│   │   └── main.py            # [Not yet implemented]
│   ├── requirements.txt        # [Not yet implemented]
│   ├── package.json           # @workspace/ai-service (Node wrapper)
│   └── README.md              # API documentation
│
├── lib/                       # Shared libraries (workspace packages)
│   ├── api-client-react/      # TanStack Query hooks (auto-generated)
│   ├── api-spec/              # OpenAPI spec + orval config
│   ├── api-zod/               # Zod schemas (auto-generated)
│   └── db/                    # Drizzle ORM schema + migrations
│
├── artifacts/                 # Legacy: only mockup-sandbox remains
│   └── mockup-sandbox/        # Component preview tool (design-time only)
│
├── scripts/                   # Workspace-level scripts
│   └── src/
│       └── hello.ts
│
├── .env.example               # Runtime configuration template
├── pnpm-workspace.yaml        # Monorepo configuration
├── tsconfig.base.json         # Base TypeScript config
└── README.md                  # Project documentation

```

## Package Naming Convention

All workspace packages use the `@workspace/` prefix:

- `@workspace/backend` — API server (was @workspace/api-server)
- `@workspace/frontend` — Web UI (was @workspace/classroom)
- `@workspace/ai-service` — Face recognition service (new)
- `@workspace/db` — Drizzle ORM schema
- `@workspace/api-zod` — Zod request/response schemas
- `@workspace/api-client-react` — Generated React Query hooks
- `@workspace/api-spec` — OpenAPI specification

## Running the Application

### Backend

```bash
cd backend
pnpm install
pnpm dev           # Requires DATABASE_URL env var
```

Runs on `http://localhost:8080` (or configured PORT).

### Frontend

```bash
cd frontend
pnpm install
pnpm dev           # Optional: PORT and BASE_PATH env vars
```

Runs on `http://localhost:21986` (or next available port).

### AI Service (Not Yet Implemented)

```bash
cd ai-service
pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```

Runs on `http://localhost:8001`.

## Cross-Workspace Commands

From the monorepo root:

```bash
# Install all dependencies
pnpm install

# Type check all packages
pnpm run typecheck

# Run backend only
pnpm --filter @workspace/backend dev

# Run frontend only
pnpm --filter @workspace/frontend dev

# Build all
pnpm run build
```
