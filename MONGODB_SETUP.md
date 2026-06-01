# Application Setup Guide - MongoDB Migration Complete

## ✅ Completed

1. **Database Migration**: PostgreSQL (Drizzle ORM) → MongoDB (Mongoose)
   - Updated all database schemas in `lib/db/src/schema/`
   - Updated all backend routes to use Mongoose models
   - Added `connectDB()` function to `lib/db/src/index.ts`
   - Updated authentication layer in `backend/src/lib/auth.ts`

2. **Configuration Files Updated**:
   - `backend/package.json` - removed drizzle-orm, added mongoose
   - `.env` - changed from `DATABASE_URL` to `MONGODB_URL`
   - `.env.example` - updated with MongoDB connection string
   - `pnpm-workspace.yaml` - created proper workspace configuration

3. **Route Updates** (MongoDB ready):
   - `routes/auth.ts` - Mongoose queries
   - `routes/students.ts` - Mongoose queries
   - `routes/classes.ts` - Mongoose queries  
   - `routes/teachers.ts` - Mongoose queries
   - `routes/posts.ts` - Mongoose queries
   - `routes/attendance.ts` - Mongoose queries
   - `routes/stats.ts` - Mongoose queries

## ⚠️ Current Issues

The application is ready but needs external services to run:

1. **npm Registry Connectivity**: pnpm is unable to fetch packages from npm registry
2. **Build Requires**: esbuild needs proper module resolution

## 🚀 To Get Running

### Option 1: Use Docker for Complete Stack

```bash
# Start MongoDB
docker run -d -p 27017:27017 --name mongodb mongo:7

# Install dependencies
pnpm install

# Build backend
cd backend && pnpm run build

# Start backend
cd backend && pnpm run start
# Set env vars first:
$env:MONGODB_URL = "mongodb://localhost:27017/classroom"
$env:NODE_ENV = "development"

# Start frontend (in another terminal)
cd frontend && pnpm run dev
```

### Option 2: Local MongoDB Setup

**Prerequisites**:
- MongoDB installed locally or MongoDB Atlas connection
- Node.js 22.x with pnpm

**Steps**:

1. **Start MongoDB** (local):
   ```bash
   mongod --dbpath ./data
   ```
   Or use MongoDB Atlas and update `MONGODB_URL` in `.env`

2. **Install all packages**:
   ```bash
   pnpm install
   ```

3. **Build Backend**:
   ```bash
   cd backend
   pnpm run build
   ```

4. **Start Backend**:
   ```bash
   cd backend
   $env:MONGODB_URL = "mongodb://localhost:27017/classroom"
   $env:NODE_ENV = "development"
   pnpm run start
   # Backend will be at http://localhost:8080
   ```

5. **Start Frontend** (new terminal):
   ```bash
   cd frontend
   pnpm run dev
   # Frontend will be at http://localhost:5173
   ```

## 📝 Environment Variables

Create `.env` in project root:

```env
NODE_ENV=development
PORT=8080
MONGODB_URL=mongodb://localhost:27017/classroom
LOG_LEVEL=info
AI_ATTENDANCE_ENABLED=true
CONFIDENCE_THRESHOLD=0.6
FRAME_INTERVAL_MS=400
BASE_PATH=/
```

## 🔧 Troubleshooting

### "Cannot find module 'mongoose'"
- Run `pnpm install` in the workspace root
- Ensure `pnpm-workspace.yaml` exists

### "Cannot connect to MongoDB"
- Verify MongoDB is running: `mongosh`
- Check `MONGODB_URL` env var is set correctly
- Default: `mongodb://localhost:27017/classroom`

### Build fails with "esbuild not found"
- Ensure full `pnpm install` completed
- Try: `pnpm run build` from backend directory

## 📊 Architecture

**Backend** (Express + Mongoose):
- API Server: `:8080`
- Database: MongoDB on `:27017`
- Routes in `backend/src/routes/`

**Frontend** (React + Vite):
- Dev Server: `:5173`
- Build: `pnpm run build`

**Database Layer** (`lib/db/`):
- Mongoose schemas in `src/schema/`
- Connection management in `src/index.ts`

## 🗂️ Project Structure

```
├── backend/               # Express API server
│   ├── src/
│   │   ├── routes/       # API endpoints (updated for Mongoose)
│   │   ├── lib/          # Utilities (auth.ts updated)
│   │   └── index.ts      # Entry point (calls connectDB)
│   └── package.json      # Backend deps (mongoose added)
│
├── frontend/             # React + Vite UI
│   ├── src/
│   │   ├── pages/
│   │   ├── components/
│   │   └── main.tsx
│   └── package.json
│
├── lib/
│   ├── db/               # Mongoose models
│   │   ├── src/schema/   # All schemas (Mongoose)
│   │   └── index.ts      # DB connection (MongoDB)
│   ├── api-zod/          # API types
│   └── api-client-react/ # Frontend API client
│
├── .env                  # Runtime config (MONGODB_URL)
├── .env.example          # Template
└── pnpm-workspace.yaml   # Workspace config
```

## ✨ What Changed

- **Database**: PostgreSQL → MongoDB
- **ORM**: Drizzle ORM → Mongoose
- **Migrations**: Not needed (MongoDB is schemaless, use Mongoose schemas)
- **API Contracts**: Unchanged (backend API same format)
- **Frontend**: No changes needed (uses same API)

## 🎯 Next Steps

1. Set up MongoDB (local or Atlas)
2. Install dependencies: `pnpm install`
3. Build backend: `cd backend && pnpm run build`
4. Start backend with `MONGODB_URL` env var
5. Start frontend: `cd frontend && pnpm run dev`
6. Access UI at `http://localhost:5173`
