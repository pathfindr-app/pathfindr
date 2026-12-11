#!/bin/zsh
set -eu
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:$PATH"
task_root="${0:A:h:h}"
cd "$task_root"
if curl -fsS --max-time 1 http://127.0.0.1:4176/api/state >/dev/null 2>&1; then
 /usr/bin/open http://localhost:4176/dashboard/
 exit 0
fi
node scripts/dashboard-server.cjs &
dashboard_pid=$!
trap 'kill -TERM "$dashboard_pid" 2>/dev/null || true' EXIT INT TERM
sleep 1
/usr/bin/open http://localhost:4176/dashboard/
wait "$dashboard_pid"
