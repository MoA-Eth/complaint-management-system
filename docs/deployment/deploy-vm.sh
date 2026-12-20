#!/usr/bin/env bash
# Deploys the Complaint Management System to a Linux VM with Docker, over SSH.
# Run it from the repository on your own machine (Git Bash on Windows works).
#
#   docs/deployment/deploy-vm.sh check  user@host   # look at the VM only; changes nothing
#   docs/deployment/deploy-vm.sh deploy user@host   # copy the committed code, build and start
#   docs/deployment/deploy-vm.sh demo   user@host   # create or reset the demo staff accounts
#   docs/deployment/deploy-vm.sh data   user@host   # replace the VM's data with this machine's (demo only)
#
# Signs in with your SSH key (set it up once with ssh-copy-id). The app lives in ~/cms on the VM.
# Secrets are made on the VM, in ~/cms/.env, and are never printed or copied back.
set -euo pipefail

ACTION=${1:-}
TARGET=${2:-}
APP_DIR=cms
LOCAL_DB=cms-db
if [[ -z "$ACTION" || -z "$TARGET" ]]; then
  sed -n '2,11p' "$0" | sed 's/^# \{0,1\}//'
  exit 2
fi

cd "$(dirname "$0")/../.."
SSH=(ssh -o BatchMode=yes -o ConnectTimeout=10 "$TARGET")
HOST=${TARGET#*@}
remote() { "${SSH[@]}" "$@"; }
say() { printf '\n== %s\n' "$*"; }

check() {
  say "Connecting to $TARGET"
  remote 'echo "Signed in as $(whoami) on $(hostname)"; . /etc/os-release 2>/dev/null && echo "System: $PRETTY_NAME"'

  say "Memory and disk (needs about 4 GB of memory and 10 GB free)"
  remote 'free -h | sed -n "1,2p"; df -h ~ | tail -1'

  say "Docker"
  if remote 'command -v docker >/dev/null && docker compose version >/dev/null 2>&1'; then
    remote 'docker --version; docker compose version'
    remote 'docker ps >/dev/null 2>&1 && echo "This account can run Docker." ||
      echo "This account cannot run Docker yet: add it to the docker group (sudo usermod -aG docker $USER), then sign in again."'
  else
    echo "Docker with the compose plugin is not installed."
    echo "Install it with the official steps: https://docs.docker.com/engine/install/"
  fi

  say "What is running now (the old app, if any)"
  remote 'docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}" 2>/dev/null || true'
  remote 'systemctl list-units --type=service --state=running --no-pager --plain 2>/dev/null |
    grep -Ei "nginx|apache|httpd|node|pm2|gunicorn|java|tomcat" || echo "No web services found by name."'

  say "Ports 80 and 443 (the app needs both)"
  remote '(ss -ltnpH 2>/dev/null || netstat -ltnp 2>/dev/null) | grep -E ":(80|443)\b" || echo "Both are free."'

  say "Internet access (needed to build the images)"
  for url in https://registry-1.docker.io/v2/ https://registry.npmjs.org/ https://database.clamav.net/; do
    remote "curl -s -o /dev/null -m 10 -w '%{http_code}' $url >/dev/null && echo 'reachable: $url' || echo 'NOT reachable: $url'"
  done
  echo
  echo "Nothing was changed. If an old app holds port 80 or 443, stop it first (or ask me to)."
}

deploy() {
  [[ -z "$(git status --porcelain)" ]] ||
    echo "Note: you have uncommitted changes. Only committed code is deployed ($(git rev-parse --short HEAD))."

  # Ports 80 and 443 must be free, or already ours (a redeploy).
  local busy
  busy=$(remote bash -s <<'EOF'
ours=$(docker ps --format '{{.Names}} {{.Ports}}' | grep -E ':(80|443)->' || true)
if [ -n "$ours" ]; then
  echo "$ours" | grep -v '^cms-nginx ' || true
else
  ss -ltnH 2>/dev/null | awk '{print $4}' | grep -E ':(80|443)$' || true
fi
EOF
)
  if [[ -n "$busy" ]]; then
    printf 'Port 80 or 443 is in use on the VM:\n%s\nRun "check", and free it first.\n' "$busy" >&2
    exit 1
  fi

  say "Copying the code ($(git rev-parse --short HEAD)) to ~/$APP_DIR"
  remote "mkdir -p ~/$APP_DIR/ssl"
  git archive --format=tar HEAD | remote "tar -x -C ~/$APP_DIR"

  say "Settings (~/$APP_DIR/.env)"
  remote "cd ~/$APP_DIR && if [ -f .env ]; then echo 'Keeping the existing .env.'; else
    sed -e 's/^APP_ENV=.*/APP_ENV=qa/' \
        -e \"s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=\$(openssl rand -hex 24)/\" \
        -e \"s/^JWT_SECRET=.*/JWT_SECRET=\$(openssl rand -hex 32)/\" .env.example > .env
    echo \"DEMO_STAFF_PASSWORD=Demo-\$(openssl rand -hex 6)\" >> .env
    echo \"APP_COMMIT=$(git rev-parse --short HEAD)\" >> .env
    chmod 600 .env; echo 'Created .env with new secrets.'; fi
    sed -i 's/^APP_COMMIT=.*/APP_COMMIT=$(git rev-parse --short HEAD)/' .env"

  say "HTTPS certificate"
  remote "cd ~/$APP_DIR/ssl && if [ -f fullchain.pem ] && [ -f privkey.pem ]; then echo 'Keeping the existing certificate.'; else
    openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj '/CN=$HOST' \
      -addext 'subjectAltName=IP:$HOST' -keyout privkey.pem -out fullchain.pem 2>/dev/null &&
    chmod 600 privkey.pem && echo 'Made a self-signed certificate for $HOST (browsers will warn once).'; fi"

  say "Building and starting (the first build takes several minutes)"
  remote "cd ~/$APP_DIR && docker compose up -d --build"

  say "Waiting for the app"
  for _ in $(seq 1 60); do
    if remote "curl -sk -o /dev/null -w '%{http_code}' https://localhost/api/health | grep -q 200"; then
      echo "Up: https://$HOST"
      remote "cd ~/$APP_DIR && docker compose ps --format 'table {{.Name}}\t{{.Status}}'"
      echo "Next: docs/deployment/deploy-vm.sh demo $TARGET   (demo staff accounts)"
      return
    fi
    sleep 5
  done
  echo "The app did not answer within 5 minutes. Logs: ssh $TARGET 'cd ~/$APP_DIR && docker compose logs --tail 50'" >&2
  exit 1
}

demo() {
  say "Creating or resetting the demo staff accounts"
  remote "cd ~/$APP_DIR && set -a && . ./.env && set +a &&
    docker compose exec -T -e APP_ENV=dev -e DEMO_STAFF_PASSWORD=\"\$DEMO_STAFF_PASSWORD\" backend node dist/cli/seed-demo-staff.js"
  echo
  echo "Their password is DEMO_STAFF_PASSWORD in ~/$APP_DIR/.env on the VM:"
  echo "  ssh $TARGET \"grep ^DEMO_STAFF_PASSWORD ~/$APP_DIR/.env\""
}

data() {
  echo "This replaces ALL complaints, users and files on $HOST with the ones on this machine."
  read -r -p "Type the VM address ($HOST) to go ahead: " answer
  [[ "$answer" == "$HOST" ]] || { echo "Cancelled."; exit 1; }
  set -a && . ./.env && set +a

  say "Stopping the app on the VM"
  remote "cd ~/$APP_DIR && docker compose stop nginx backend"

  say "Copying the database"
  docker exec "$LOCAL_DB" pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner --no-privileges |
    remote "cd ~/$APP_DIR && set -a && . ./.env && set +a &&
      docker compose exec -T db psql -q -v ON_ERROR_STOP=1 -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\"" >/dev/null

  say "Copying uploaded files"
  remote "cd ~/$APP_DIR && docker compose start backend >/dev/null"
  sleep 5
  docker exec cms-backend tar -c -C /app/uploads . |
    remote "cd ~/$APP_DIR && docker compose exec -T backend tar -x -C /app/uploads"

  remote "cd ~/$APP_DIR && docker compose up -d"
  echo "Done. Staff sign in with this machine's passwords; run 'demo' to reset them to the VM's."
}

case "$ACTION" in
  check) check ;;
  deploy) deploy ;;
  demo) demo ;;
  data) data ;;
  *) echo "Unknown action: $ACTION (check, deploy, demo or data)" >&2; exit 2 ;;
esac
