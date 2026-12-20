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

**Optional, demo only:** `docs/deployment/deploy-vm.sh data user@server` replaces everything on the server with this machine's data: complaints, users, history and files. It asks you to type the server's address first. Afterwards staff sign in with this machine's passwords until you run `demo` again.
