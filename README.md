# Complaint Management System

Collects complaints from the **web portal** and **SMS**, turns each into one case with a reference
number, routes it to the responsible unit, tracks it against service levels (SLAs), and keeps a full
audit trail until it is resolved and closed.

Requirements: [docs/requirements/BRD-Complaint-SMS-Web-v1.0.docx](docs/requirements/BRD-Complaint-SMS-Web-v1.0.docx).

> Status:
>
> - Public web portal: one start page to submit a complaint or track it, with a "Staff sign-in"
>   link for Ministry staff. Complaints get a reference number and tracking code
>   (FR-001, FR-003, FR-004, BR-07, BR-09).
> - Staff workspace (`/dashboard`, `/complaints`, ...): sign-in at `/login` with local accounts, a side menu, dashboard, complaints
>   inbox and case page, audit log, and Settings (users and roles, complaint categories)
>   (FR-017, FR-019 basic search, FR-020, FR-021 roles).

## Tech stack

| Part         | Technology                                                                                 |
| ------------ | ------------------------------------------------------------------------------------------ |
| Backend API  | NestJS 12 (ESM), TypeScript 6, Node.js 26 LTS                                              |
| Database     | PostgreSQL 18 with Prisma 7 (`@prisma/adapter-pg`), versioned migrations                   |
| Frontend     | React 19, Vite 8, React Router 8, TanStack Query 5, Tailwind CSS 4                         |
| Tests        | Vitest (backend unit + e2e with Supertest; frontend with Testing Library)                  |
| Code quality | oxlint (type-aware), Prettier, TypeScript strict mode                                      |
| Logging      | Structured JSON logs (pino) with a request id on every request                             |
| API docs     | Swagger at `/api/docs` (off in production)                                                 |
| Runtime      | Docker Compose: `db`, `backend`, `nginx` (serves the app, proxies `/api`, HTTPS)           |
| CI           | GitHub Actions: migrations, build, audit, full Docker stack smoke test                     |
| Dependencies | Dependabot: weekly grouped updates for npm, Docker images and Actions                      |

## Layout

```text
backend/    NestJS API (src/), Prisma schema (prisma/)
frontend/   React app: public portal at /, staff workspace at /dashboard and beside it
nginx/      Nginx image and configs (production HTTPS, local HTTP)
docs/       Requirements, project documents and the deployment guide
ssl/        Certificates on the server (never committed)
```

## Run locally

Requires Node.js 26 (LTS, see `.nvmrc`) and Docker.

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

## Staff accounts

Members of the public need no account: they submit complaints and tip-offs and track them with
their tracking code. Staff accounts have one of these roles:

| Role           | Code             | Can                                                                    |
| -------------- | ---------------- | ---------------------------------------------------------------------- |
| Team lead      | `TEAM_LEAD`      | Registers, rejects, assigns, closes and reopens every case             |
| Officer        | `CASE_OFFICER`   | Handles the cases assigned to them and proposes a resolution           |
| Senior manager | `SENIOR_MANAGER` | Makes the final decision on each case; dashboard and reports           |
| Legal officer  | `LAWYER`         | Sits on case committees and gives a legal opinion                      |
| Auditor        | `AUDITOR`        | Reads cases (without the reporter) and the audit log; changes nothing  |
| Administrator  | `ADMIN`          | Everything a team lead can, plus Settings (users, roles) and audit log |

For local demos, `node dist/cli/seed-demo-staff.js` (APP_ENV=dev only) creates one account per role:
admin@, teamlead@, caseofficer@, seniormanager@, lawyer@ and auditor@demo.local.

Create the first administrator once per installation. The command prints a temporary password,
which must be changed at first sign-in:

```bash
docker exec -it cms-backend node dist/cli/create-admin.js --email admin@example.gov.et --name "Full Name"
# outside Docker: cd backend && npm run build && npm run user:create-admin -- --email ... --name "..."
```

Staff sign in from the "Staff sign-in" link on the start page (or open `/login` directly). After
that, administrators add and manage everyone else in **Settings > Users and roles**.

Security in short:

- Passwords: argon2id, at least 12 characters, no character-class rules.
- Five wrong passwords lock the account for 15 minutes; an administrator's reset unlocks it
  (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCK_MINUTES`). Passwords need at least 12 characters
  (`PASSWORD_MIN_LENGTH`, never lower).
- Sessions are server-side: an httpOnly, SameSite=Strict cookie that holds a random token, and
  only its hash is stored.
- Sessions end after 30 minutes without activity or 12 hours in total (`SESSION_IDLE_MINUTES`,
  `SESSION_MAX_HOURS`).
- Uploaded files: up to 5 per upload, 10 MB each, PDF, JPG, PNG or Word (`UPLOAD_MAX_FILES`,
  `UPLOAD_MAX_FILE_MB`, `UPLOAD_FILE_TYPES`). Each file is judged by its content, then scanned
  by the ClamAV container before it is stored; if the scanner is down, uploads are refused until
  it is back. Set `CLAMAV_HOST` empty to turn scanning off (development only).
- Every API route needs a signed-in user unless it is marked public. Requests that change data
  must carry the app's `X-CMS-CSRF` header.
- Sign-ins, password changes, user and category changes, and every opened case are written to
  the audit log.

## Common commands

Run in `backend/` or `frontend/`:

| Command                                   | Does                                                                                                      |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `npm run lint` / `npm run lint:fix`       | Lint (fails on any warning) / fix what can be fixed                                                       |
| `npm run format` / `npm run format:check` | Format with Prettier / check formatting                                                                   |
| `npm run typecheck`                       | Type check                                                                                                |
| `npm test`                                | Unit and component tests                                                                                  |
| `npm run test:e2e`                        | Backend only: API tests through the full Nest app (database mocked)                                       |
| `npm run test:int`                        | Backend only: API tests against a real PostgreSQL; needs `TEST_DATABASE_URL` (see `backend/.env.example`) |
| `npm run build`                           | Production build                                                                                          |
| `npm run prisma:migrate`                  | Backend only: create and apply a migration in development                                                 |

From the root: `npm run docker:local` builds and runs all containers.

CI runs the migration check, build, audit and Docker smoke test on every push and pull request; lint, typecheck, formatting and tests are run by hand when needed.

## Deploy to a server

See [docs/deployment/README.md](docs/deployment/README.md): one script that checks a Linux server, deploys the
committed code to it over SSH and creates the demo accounts.

## Engineering standards

- **Configuration** is validated at startup ([backend/src/config/env.ts](backend/src/config/env.ts)).
  The API refuses to start and lists every missing or invalid variable.
- **Security:** helmet headers, rate limiting (100 requests/minute per IP by default), request
  validation that rejects unknown fields, 1 MB JSON body limit, Nginx with HTTPS, HSTS, a Content
  Security Policy for the web app and no version disclosure, containers with `no-new-privileges`,
  and the API running as a non-root user.
- **Tracing:** every response carries `X-Request-Id`; the same id is in the API's log line, so a
  user's error report can be matched to the logs.
- **Database changes** are Prisma migrations, committed with the code and applied automatically when
  the API container starts (`prisma migrate deploy`). Never edit the database by hand.
- **Secrets** live only in `.env` files on machines and servers, never in Git.

## Known dependency advisories

`npm audit` in `backend/` reports two advisories in build tools, not in code that serves requests:
`effect` (used by the Prisma CLI to read its config) and `minimatch` (used by the Nest CLI). The only
fixes offered are downgrades to older major versions, so they are accepted until upstream releases a fix.
