#!/usr/bin/env bash
# Run only after a dedicated quiet slot has been confirmed. One trace per invocation.
set -euo pipefail
d=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
pin=52c3e2f89e6d8570aa42b0c9630760afb3dd0e04
source_rev=${SOURCE_COMMIT:-$pin}
test "$(git rev-parse "$source_rev^{tree}")" = c40a69f40c013bfcc071a242bb155529d77604f2
test "${1:-}" = --slot-confirmed || { echo "Reserve a quiet Linux slot before replay"; exit 2; }
stock=$(realpath "${2:?pass a frozen stock build directory}")
output=$(realpath -m "${3:?pass a new output path}")
mode=${4:?choose off, longtask or trace}
case "$mode" in off|longtask|trace) ;; *) exit 2;; esac
test ! -e "$output"
test ! -e "$stock/B"
manifest="$d/../build.sha256"
diff <(grep -E '  (A/browser|urban-flight)/' "$manifest") "$stock/build.sha256"
(cd "$stock"; sha256sum -c --quiet build.sha256)
node -e 'if(process.version!=="v22.16.0")throw Error("Node 22.16.0 required")'
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 SCENURGY_NO_GAMEPADS=1
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
tmp=$(mktemp -d)
server=
cleanup() {
  if [[ -n $server ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
  fi
  rm -rf -- "$tmp"
}
trap cleanup EXIT
if curl -sf "$ORIGIN/generation.html" >/dev/null; then echo "Loopback port busy"; exit 2; fi
git archive "$source_rev" -- tools/provider-fixtures/no-gamepads.js | tar -xf - -C "$tmp"
cp -r "$stock/urban-flight" "$tmp/tools/"
ln -s "$root/node_modules" "$tmp/node_modules"
mkdir "$output"
python3 "$d/adapt.py" "$tmp/tools/urban-flight/probe.mjs" "$tmp/tools/urban-flight/short.mjs"
cp "$d/timing.mjs" "$tmp/tools/urban-flight/"
cd "$tmp"
# Refusal is diagnostic only. Do not loop or lower the gate.
python3 "$d/../noise/preflight.py" --before > "$output/preflight.json"
node tools/urban-flight/serve.mjs "$stock/A/browser" > "$output/server.log" 2>&1 &
server=$!
for _ in {1..50}; do
  kill -0 "$server"
  if curl -sf "$ORIGIN/generation.html" >/dev/null; then break; fi
  sleep .1
done
kill -0 "$server"
curl -sf "$ORIGIN/generation.html" | cmp - "$stock/A/browser/generation.html"
export OUTPUT_DIR="$output" SHORT_TRACE_MODE="$mode"
date -u +%FT%TZ > "$output/load"
head -1 /proc/stat >> "$output/load"
cat /proc/loadavg >> "$output/load"
timeout 170 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/short.mjs A | tee "$output/run.log"
date -u +%FT%TZ >> "$output/load"
head -1 /proc/stat >> "$output/load"
cat /proc/loadavg >> "$output/load"
kill "$server"
wait "$server" || true
server=
(cd "$stock/A"; sha256sum browser/{app,generation.worker}.js) > "$output/sha"
node tools/urban-flight/report.mjs "$output" > "$output/summary.json"
python3 "$d/analyse.py" "$output" > "$output/diagnostic.json"
python3 "$d/../noise/preflight.py" --after "$output/diagnostic.json" > "$output/postflight.json"
