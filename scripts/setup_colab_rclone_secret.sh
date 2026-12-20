#!/usr/bin/env bash
set -euo pipefail

# One-time setup: generates a persistent Google Drive OAuth refresh token via rclone
# for pathfindr.game@gmail.com and copies the resulting rclone.conf to the clipboard
# so you can paste it ONCE into Google Colab Secrets as `RCLONE_CONFIG`.

if ! command -v rclone >/dev/null 2>&1; then
  echo "rclone not found. Install with: brew install rclone" >&2
  exit 1
fi

echo "==> Starting one-time Google Drive OAuth via rclone (sign in with pathfindr.game@gmail.com)..."
rclone config delete gdrive >/dev/null 2>&1 || true
rclone config create gdrive drive scope=drive

CONF_PATH="$(rclone config file | tail -n 1 | xargs)"
if [[ ! -f "$CONF_PATH" ]]; then
  echo "Could not find rclone.conf at: $CONF_PATH" >&2
  exit 1
fi

# Extract only the [gdrive] block and copy to macOS clipboard
python3 - "$CONF_PATH" <<'PY' | pbcopy
import configparser, io, sys
cp = configparser.ConfigParser()
cp.read(sys.argv[1])
out = configparser.ConfigParser()
out['gdrive'] = cp['gdrive']
buf = io.StringIO()
out.write(buf)
print(buf.getvalue().strip())
PY

echo ""
echo "DONE! Your [gdrive] rclone.conf has been copied to your clipboard."
echo ""
echo "Next (one-time in Google Colab):"
echo "  1. Open any Colab notebook -> click the Key icon (Secrets) in the left sidebar."
echo "  2. Add a secret named:  RCLONE_CONFIG"
echo "  3. Paste (Cmd+V) into Value and toggle 'Notebook access' ON."
echo ""
echo "After that, Colab notebooks mount Google Drive automatically with zero OAuth popups."
