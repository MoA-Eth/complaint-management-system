# QA staging copy

A second copy of the system on the production server, for testers. It runs the same images as
production, with its own database, uploaded files and containers, at
`https://complaints-staging.moa.gov.et:8443` (the `*.moa.gov.et` certificate covers that name).

- It never connects to the SMS centre or sends email: its `.env` has no SMS or mail settings.
- Jenkins updates it after each production deploy (stage "Update Staging"). A problem there never
  fails the production deploy.
- Test data stays in staging. Production is not touched.

## Setting it up (once)

On the server, as the deploy user:

```bash
mkdir -p ~/cms-staging && cd ~/cms-staging
cp ~/cms/docker-compose.yml .            # Jenkins keeps both files up to date after this
# copy docker-compose.staging.yml from the repository
ln -s ~/cms/ssl ssl                      # the same certificate as production
```

Create `~/cms-staging/.env` with its own secrets (never the production ones):

```
POSTGRES_PASSWORD=<new random value>
JWT_SECRET=<new random value, at least 32 characters>
APP_URL=https://complaints-staging.moa.gov.et:8443
```

Start it and add the test accounts (one per role):

```bash
docker compose -f docker-compose.yml -f docker-compose.staging.yml up -d --no-build
docker compose -f docker-compose.yml -f docker-compose.staging.yml exec -T \
  -e APP_ENV=dev -e DEMO_STAFF_PASSWORD='<test password>' backend node dist/cli/seed-demo-staff.js
```

The virus scanner downloads its signatures on first start, which takes a few minutes.

## Removing it

```bash
cd ~/cms-staging && docker compose -f docker-compose.yml -f docker-compose.staging.yml down -v
```

`-v` deletes the staging database and files. Production is in another folder and is not affected.
