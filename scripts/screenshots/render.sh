#!/bin/bash
# Renders the README screenshots (docs/screenshots/*-light.png, *-dark.png) from the windows in ui/.
# The pages run in headless Google Chrome with stub.js standing in for Electron's ipcRenderer (sample data).
# Usage: scripts/screenshots/render.sh   (from the repo root; needs Google Chrome and python3)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
HERE="$ROOT/scripts/screenshots"
OUT="$ROOT/docs/screenshots"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PORT=8765
WORK="$(mktemp -d)"
trap 'kill $SERVER 2>/dev/null; rm -rf "$WORK"' EXIT

# Copy of ui/ with the stub loaded before anything else
cp -R "$ROOT/ui" "$WORK/ui"
cp "$HERE/stub.js" "$HERE/frame.html" "$HERE/hero.html" "$WORK/"
for f in "$WORK"/ui/*.html; do sed -i '' 's#<head>#<head><script src="../stub.js"></script>#' "$f"; done

python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$WORK" >/dev/null 2>&1 &
SERVER=$!
disown
sleep 1
BASE="http://127.0.0.1:$PORT"
mkdir -p "$OUT"

enc() { python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.argv[1], safe=""))' "$1"; }

# shot <name> <url> <width> <height>  →  <name>-light.png and <name>-dark.png
shot() {
    for mode in light dark; do
        local scheme=1 extra=()
        [ "$mode" = dark ] && scheme=0 && extra=(--force-dark-mode)
        "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=2 \
            --default-background-color=00000000 --virtual-time-budget=4000 \
            --user-data-dir="$WORK/chrome" --blink-settings=preferredColorScheme=$scheme ${extra[@]+"${extra[@]}"} \
            --window-size="$3,$4" --screenshot="$OUT/$1-$mode.png" "$2" 2>/dev/null
    done
    echo "$1"
}

# Window sizes and traffic-light offsets match the BrowserWindow options in the main process
frame() { echo "$BASE/frame.html?w=$1&h=$2&tl=$3&src=$(enc "$4")"; }

shot hero                "$BASE/hero.html" 1032 340
shot actions             "$(frame 760 560 9 'ui/settings.html?tab=actions&action=Fix grammar&blur=1')" 840 630
shot general             "$(frame 760 560 9 'ui/settings.html?tab=general&blur=1')" 840 630
shot providers           "$(frame 760 560 9 'ui/settings.html?tab=general&provider=anthropic&blur=1')" 840 630
shot translator-settings "$(frame 760 560 9 'ui/settings.html?tab=translator&blur=1')" 840 630
shot translate           "$(frame 640 560 13 'ui/translate.html?fill=1')" 720 630
shot result              "$(frame 560 400 13 'ui/result.html')" 640 470
shot custom-action       "$(frame 760 560 9 'ui/settings.html?tab=actions&set=custom&action=Проверка&blur=1')" 840 630
shot custom-result       "$(frame 560 400 13 'ui/result.html?set=custom')" 640 470
