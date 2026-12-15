#!/usr/bin/env bash
# Run one controlled flight in an isolated tree. No A/B flag in the live app.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
observer=f31d13fc4779b282b864c80ce9c86bc0015896b5
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
OUTPUT_DIR=$(realpath -m "${1:?supply a fresh directory}")
export OUTPUT_DIR
arm=${2:?pass A or B}
[[ $arm == A || $arm == B ]]
mkdir "$OUTPUT_DIR"
tree=$(mktemp -d)
server=
trap 'if [[ -n $server ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$tree"' EXIT
git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
git archive "$observer" -- tools/urban-flight/{bundle.mjs,serve.mjs,probe.mjs,observe.mjs,linux-pss.py,report.mjs} | tar -xf - -C "$tree"
if [[ $arm == B ]]; then
  # The shared observer has zero-context line numbers. Apply it against
  # the stock viewer, then splice the *verified* one-line controller opt-in.
  viewer=apps/client/generation/viewer.ts
  cp "$tree/$viewer" "$tree/stock-viewer"
  patch --batch -s -F0 -d "$tree" -p1 < "$toolsdir/candidate.patch"
  (cd "$tree";sha256sum -c --quiet "$toolsdir/candidate.sha256")
  mv "$tree/$viewer" "$tree/candidate-viewer"
  mv "$tree/stock-viewer" "$tree/$viewer"
fi
patch --batch --forward -s -F0 -d "$tree" -p1 < "$toolsdir/../observe.patch"
(cd "$tree"; python3 "$toolsdir/observe-owner.py" "$arm")
mkdir -p "$tree/node_modules/@scenurgy"
for pkg in "$root"/node_modules/*; do
  if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
done
for pkg in "$root"/node_modules/@scenurgy/*; do
  path=$(realpath --relative-to="$root" "$pkg")
  [[ $path != ../* && -f $tree/$path/package.json ]]
  ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
done
cd "$tree"
echo "3285312d2b561f7177b28b1db36e84f005f5ac919eb61d2e2f3200e1452b426a  packages/contracts/values/canonical.ts" | sha256sum -c
node tools/urban-flight/bundle.mjs browser
sha256sum browser/{app,generation.worker}.js > "$OUTPUT_DIR/sha"
if [[ $* == *" --bundle-only" ]]; then exit; fi
node tools/urban-flight/serve.mjs browser > "$OUTPUT_DIR/server.log" 2>&1 &
server=$!
for _ in {1..50}; do
  kill -0 "$server"
  if curl -sf "$ORIGIN/generation.html" >/dev/null; then break; fi
  sleep 0.1
done
kill -0 "$server"
curl -sf "$ORIGIN/generation.html" >/dev/null
cat /proc/loadavg > "$OUTPUT_DIR/load"
timeout 165 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs "$arm" | tee "$OUTPUT_DIR/run.log"
cat /proc/loadavg >> "$OUTPUT_DIR/load"
node tools/urban-flight/report.mjs "$OUTPUT_DIR" > "$OUTPUT_DIR/summary.json"
sed 's/trace\["variant"\]=="A"/trace["variant"] in ("A","B")/' "$toolsdir/../analyse.py" > analysis.py
python3 analysis.py "$OUTPUT_DIR" --compact > "$OUTPUT_DIR/record.json"
python3 "$toolsdir/check-browser.py" "$OUTPUT_DIR" "$arm" > "$OUTPUT_DIR/metrics.json"
cat "$OUTPUT_DIR/metrics.json"
