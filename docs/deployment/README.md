# Deploying to a server

`docs/deployment/deploy-vm.sh` deploys the committed code to a Linux server with Docker, over SSH. Run it
from the root of the repository on your own machine (Git Bash works on Windows).

**Before the first deploy:**

- **Network:** be on the network where the server is (office or VPN).
- **SSH key:** set up key sign-in once. It asks for the server password this one time:

  ```sh
  ssh-copy-id -i ~/.ssh/id_ed25519.pub user@server
  ```

- **Server:** about 4 GB of memory and 10 GB free disk. It also needs Docker with the compose plugin, and internet access to Docker Hub, npm and ClamAV.

**Steps:**

```sh
docs/deployment/deploy-vm.sh check  user@server   # looks only: memory, Docker, what runs on ports 80/443
docs/deployment/deploy-vm.sh deploy user@server   # copies the code to ~/cms, builds and starts it
docs/deployment/deploy-vm.sh demo   user@server   # creates or resets the demo staff accounts
```

What each command does:

- **`check`** changes nothing. If another app holds port 80 or 443, stop it before deploying.
- **`deploy`** does the following:
  - It creates `~/cms/.env` on the server with new random secrets. The values are not shown, and later deploys keep the file.
  - It sets `APP_ENV=qa`, so API docs stay on and the sign-in cookie is HTTPS-only.
  - It makes a self-signed certificate for the server's address. Browsers warn once.
  - To use a real certificate, put it in `~/cms/ssl/` as `fullchain.pem` and `privkey.pem` and redeploy.
- **`deploy` again** after new commits updates the app. Data, files and settings stay.
- **`demo`:** the demo staff password is `DEMO_STAFF_PASSWORD` in `~/cms/.env` on the server.

## SMS intake

To turn on reports and status checks by SMS through the operator's short code, see
[sms.md](sms.md).

## Email notifications

To email staff a copy of their in-app notifications, see [email.md](email.md).

## Jenkins (automatic deploys)

After the first deploy with the script above, Jenkins keeps the server up to date. It uses the
[`Jenkinsfile`](../../Jenkinsfile) in this repository.

| Item | Value |
|---|---|
| Jenkins | https://jenkins.moa.gov.et |
| Server | `10.10.20.152`, account `moagym`, app folder `~/cms` |
| SSH credential | `moa-ams-deploy-ssh` (the shared MoA deploy key; its public half, `jenkins@moa`, is already in the server's `~/.ssh/authorized_keys`) |
| Trigger | Jenkins checks GitHub every 5 minutes; a new commit on `main` deploys by itself |

Each deploy builds the images on Jenkins, backs up the database to `~/cms/backups`, sends the images
over SSH, restarts the app, and checks `/api/health`. The server's `.env`, certificate, data and files stay.

**Set up the job once** (Jenkins → **New Item** → `complaint-management-system-deploy` → **Pipeline**):

| Field | Value |
|---|---|
| Definition | Pipeline script from SCM |
| SCM | Git, `https://github.com/MoA-Eth/complaint-management-system.git` |
| Credentials | A GitHub credential that can read this private repository |
| Branch Specifier | `*/main` |
| Script Path | `Jenkinsfile` |

Save, then **Build Now** once: this first run deploys and turns on the 5-minute check. Afterwards
**Build with Parameters** can deploy a release tag (e.g. `v1.0.0`) to go back to an earlier version.

**Roll back quickly:** on the server, `cd ~/cms`, tag the `:previous` images as `:latest`
(`docker tag cms-backend:previous cms-backend:latest`, the same for `cms-nginx`), then
`docker compose up -d --no-build`. If the database changed, restore the dump from `~/cms/backups`.

**Optional, demo only:** `docs/deployment/deploy-vm.sh data user@server` replaces everything on the server with this machine's data: complaints, users, history and files. It asks you to type the server's address first. Afterwards staff sign in with this machine's passwords until you run `demo` again.
