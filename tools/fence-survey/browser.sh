#!/usr/bin/env bash
# A fresh source archive, process tree and Playwright profile for every pass.
# The user's checkout and the earlier PBR experiment are both read-only.
set -euo pipefail
base=57a06b14cd5a78187db58f99d17c2fdfbbbc011a
candidate=7adea597e2b9fb241f53c33a21a4cbba26cfd870
observer=f31d13fc4779b282b864c80ce9c86bc0015896b5
writer=packages/contracts/values/canonical.ts
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
files=(apps/client/generation/{flight-bench,follow,viewer,pacing,residency,materials}.ts)
tools=(tools/urban-flight/{bundle.mjs,serve.mjs,probe.mjs,observe.mjs,linux-pss.py,report.mjs})
git diff --exit-code "$observer^" "$base" -- "${files[@]}"
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
output=$(realpath -m "${1:?Use: bash tools/fence-survey/browser.sh new-directory A1 B1 B2 A2}")
shift
(( $# )) || exit 2
mkdir -p "$output"
for id in "$@"; do
  [[ $id =~ ^[AB][1-9][0-9]*$ ]] || exit 2
  export OUTPUT_DIR="$output/$id"
  mkdir "$OUTPUT_DIR"
  (
    tree=$(mktemp -d)
    server=
    trap 'if [[ -n $server ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$tree"' EXIT
    git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
    git archive "$observer" -- "${files[@]}" "${tools[@]}" | tar -xf - -C "$tree"
    patch -s -d "$tree" -p1 < "$toolsdir/observe-workers.patch"
    if [[ ${id:0:1} == B ]]; then git show "$candidate:$writer" > "$tree/$writer"; fi
    # Resolve package names to staged sources, not the original worktree.
    mkdir -p "$tree/node_modules/@scenurgy"
    for pkg in "$root"/node_modules/*; do
      if [[ ${pkg##*/} != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
    done
    for pkg in "$root"/node_modules/@scenurgy/*; do
      path=$(realpath --relative-to="$root" "$pkg")
      [[ $path != ../* && -f $tree/$path/package.json ]]
      ln -s "$tree/$path" "$tree/node_modules/@scenurgy/${pkg##*/}"
    done
    cd "$tree"
    sha256sum "$writer" > "$OUTPUT_DIR/writer"
    node tools/urban-flight/bundle.mjs browser
    sha256sum browser/{app,generation.worker}.js > "$OUTPUT_DIR/sha"
    node tools/urban-flight/serve.mjs browser > "$OUTPUT_DIR/server.log" 2>&1 &
    server=$!
    for _ in {1..50}; do
      kill -0 "$server"
      if curl -sf "$ORIGIN/generation.html" >/dev/null; then break; fi
      sleep 0.1
    done
    kill -0 "$server"
    curl -sf "$ORIGIN/generation.html" >/dev/null
    timeout 280 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs "${id:0:1}" | tee "$OUTPUT_DIR/run.log"
    node tools/urban-flight/report.mjs "$OUTPUT_DIR" > "$OUTPUT_DIR/summary.json"
  )
done
