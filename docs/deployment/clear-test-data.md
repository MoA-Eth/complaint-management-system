# Clearing test data before real use

Run this once on the server, before real tips come in. It takes about five minutes, and the
public site and staff workspace are down for that time.

## What it does

**Deleted**

- Every report and case, with its evidence records, notes, replies, feedback, committee members,
  decision responses and notifications.
- The evidence files themselves (step 5).
- The SMS message log, so the SMS card's counts start again from zero.
- The case number counter, so the next case is `CMP-<year>-00000001`.
- The demo and test staff accounts: every email ending in `@demo.local` and every email starting
  with `e2e-`.

**Kept**

- All other staff accounts, with their passwords.
- Categories, work units, holidays, SLA targets and role permissions.
- The audit log. It is append-only by design (a database trigger refuses deletes), so its
  entries about test cases stay as history.

The SQL runs in one transaction. If anything fails, nothing changes.

## Steps

Run these from the project folder on the server, the folder with `docker-compose.yml`.

1. **Stop the backend**, so no new tip arrives halfway through:

   ```sh
   docker compose stop backend
   ```

2. **Back up the database and the evidence files:**

   ```sh
   docker compose exec -T db sh -c 'pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB"' > backup-before-clear.dump
   docker cp cms-backend:/app/uploads ./uploads-before-clear
   ls -lh backup-before-clear.dump
   ```

   Do not go on unless the dump file is larger than a few kilobytes.

3. **Clear the data:**

   ```sh
   docker compose exec -T db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < docs/deployment/scripts/clear-test-data.sql
   ```

   The output shows the counts before and after, then the staff accounts that were removed and
   the ones that were kept.

4. **Check the accounts that were kept.** Every one should belong to a real person. Disable any
   other test account in **Settings → Users and roles**.

5. **Start the backend and remove the evidence files:**

   ```sh
   docker compose start backend
   docker compose exec -u root backend sh -c 'find /app/uploads -mindepth 1 -delete'
   ```

6. **Check the result.** Sign in and confirm that the case queue and the dashboard are empty. If
   SMS is connected, send one tip and confirm it gets `CMP-<year>-00000001`.

When everything looks right, move `backup-before-clear.dump` and `uploads-before-clear` off the
server, or delete them. They hold the test reports.

## Undoing it

To put everything back as it was before step 3:

```sh
docker compose stop backend
docker compose exec -T db sh -c 'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' < backup-before-clear.dump
docker cp ./uploads-before-clear/. cms-backend:/app/uploads/
docker compose start backend
```
