# Complaint Management System

Collects complaints from the **web portal** and **SMS**, turns each into one case with a reference
number, routes it to the responsible unit, tracks it against service levels (SLAs), and keeps a full
audit trail until it is resolved and closed.

Requirements: [docs/requirements/BRD-Complaint-SMS-Web-v1.0.docx](docs/requirements/BRD-Complaint-SMS-Web-v1.0.docx).

> Status: project skeleton. No features yet.

## Tech stack

| Part | Technology |
|---|---|
| Backend API | NestJS 12 (ESM), TypeScript 6, Node.js 24 |
| Database | PostgreSQL 16 with Prisma 7 (`@prisma/adapter-pg`) |
| Frontend | React 19, Vite 8, React Router 8, TanStack Query 5, Tailwind CSS 4 |
| UI components | `@moa-eth/moa-design-library` (to be added; see below) |
| Tests | Vitest (backend and frontend), Testing Library |
| API docs | Swagger at `/api/docs` |
| Runtime | Docker Compose: `db`, `backend`, `nginx` (serves the app, proxies `/api`, HTTPS) |
| CI | GitHub Actions: typecheck, test and build both apps, build Docker images |

## Layout

```text
backend/    NestJS API (src/), Prisma schema (prisma/)
frontend/   React app: public portal at /, staff workspace at /app
nginx/      Nginx image and configs (production HTTPS, local HTTP)
docs/       Requirements and project documents
ssl/        Certificates on the server (never committed)
```

## Run locally

Requires Node.js 24 and Docker.

**Everything in Docker:**

```bash
cp .env.example .env          # set POSTGRES_PASSWORD and JWT_SECRET
npm run docker:local          # http://localhost:3010, API docs at /api/docs
```

**Apps on your machine, database in Docker:**

```bash
cp .env.example .env
docker compose -f docker-compose.yml -f docker-compose.local.yml up -d db   # PostgreSQL on port 5440

cd backend
cp .env.example .env          # use the same database password as the root .env
npm install
npm run start:dev             # http://localhost:5010/api/health

cd ../frontend
npm install
npm run dev                   # http://localhost:3010 (proxies /api to the backend)
```

## Common commands

| Where | Command | Does |
|---|---|---|
| backend | `npm test` | Unit tests |
| backend | `npm run typecheck` | Type check |
| backend | `npm run prisma:migrate` | Create and apply a migration in development |
| frontend | `npm test` | Component tests |
| frontend | `npm run build` | Production build |
| root | `npm run docker:local` | Build and run all containers locally |

## Adding the MoA design library

The library is published to GitHub Packages, which needs a token with `read:packages` even to install.

1. Create a GitHub personal access token with `read:packages` and set it as `NODE_AUTH_TOKEN`.
2. Add `frontend/.npmrc`:

   ```ini
   @moa-eth:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
   ```

3. `npm install @moa-eth/moa-design-library` in `frontend/`, then import
   `@moa-eth/moa-design-library/styles.css` in `src/main.tsx`.
4. In CI, pass `NODE_AUTH_TOKEN: ${{ secrets.GITHUB_TOKEN }}` (or a package-read token) to `npm ci`,
   and give the build a token for the Docker image.

## Known dependency advisories

`npm audit` in `backend/` reports two advisories in build tools, not in code that serves requests:
`effect` (used by the Prisma CLI to read its config) and `minimatch` (used by the Nest CLI). The only
fixes offered are downgrades to older major versions, so they are accepted until upstream releases a fix.
