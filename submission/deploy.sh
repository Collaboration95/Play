#!/usr/bin/env bash
# Deploy playables to the pm2 Lightsail box. Keeps server-side state (drafts, leaderboards, games published on the server).
set -euo pipefail
APP=playables PORT=5130 IP=18.139.127.128 KEY=~/.ssh/theatre-chess.pem
HOST=$APP.${IP//./-}.sslip.io
SSH="ssh -i $KEY -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10"
cd "$(dirname "$0")"
$SSH ubuntu@$IP "mkdir -p ~/apps/$APP"
# no --delete: games published on the server and runtime data must survive redeploys
rsync -az -e "$SSH" --exclude node_modules --exclude '.env*' --exclude drafts --exclude data/leaderboards.json --exclude '*.log' ./ ubuntu@$IP:~/apps/$APP/
$SSH ubuntu@$IP "test -f ~/apps/$APP/.env" || { $SSH ubuntu@$IP "umask 077; cat > ~/apps/$APP/.env" < ../.env; echo "seeded .env"; }
$SSH ubuntu@$IP "cd ~/apps/$APP && npm i --omit=dev --no-audit --no-fund >/dev/null 2>&1 && (test -d ~/.cache/ms-playwright/chromium_headless_shell-* || npx playwright install --with-deps chromium >/tmp/pw-install.log 2>&1) && \
  (PORT=$PORT pm2 restart $APP --update-env >/dev/null 2>&1 || PORT=$PORT pm2 start server.js --name $APP --node-args=--env-file=.env >/dev/null) && pm2 save >/dev/null && sleep 1 && curl -fsS localhost:$PORT/api/health"
echo
$SSH ubuntu@$IP "grep -q '^$HOST ' /etc/caddy/Caddyfile" || $SSH ubuntu@$IP "printf '\n%s {\n  encode gzip\n  reverse_proxy localhost:%s\n}\n' $HOST $PORT | sudo tee -a /etc/caddy/Caddyfile >/dev/null && sudo caddy validate --config /etc/caddy/Caddyfile >/dev/null 2>&1 && sudo systemctl reload caddy && echo caddy: added $HOST"
echo "deployed → https://$HOST/"
