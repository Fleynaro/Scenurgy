#!/usr/bin/env bash
# Stage an instrumented copy, never edit the working tree or production loader.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
observer=f31d13fc4779b282b864c80ce9c86bc0015896b5
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
OUTPUT_DIR=$(realpath -m "$1")
export OUTPUT_DIR
mkdir "$OUTPUT_DIR"
tree=$(mktemp -d)
server=
trap 'if [[ -n $server ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$tree"' EXIT
git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
git archive "$observer" -- tools/urban-flight/{bundle.mjs,serve.mjs,probe.mjs,observe.mjs,linux-pss.py,report.mjs} | tar -xf - -C "$tree"
patch --batch --forward -s -F0 -d "$tree" -p1 < "$toolsdir/observe.patch"
# Link workspaces only to their staged copy, not to a moving local checkout.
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
timeout 280 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs A | tee "$OUTPUT_DIR/run.log"
node tools/urban-flight/report.mjs "$OUTPUT_DIR" > "$OUTPUT_DIR/summary.json"
python3 "$toolsdir/analyse.py" "$OUTPUT_DIR" > "$OUTPUT_DIR/breakdown.json"
python3 "$toolsdir/analyse.py" "$OUTPUT_DIR" --compact > "$OUTPUT_DIR/record.json"
