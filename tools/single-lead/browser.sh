#!/usr/bin/env bash
# A fresh source archive, process tree and Playwright profile for every pass.
# The user's checkout and the earlier PBR experiment are both read-only.
set -euo pipefail
base=57a06b14cd5a78187db58f99d17c2fdfbbbc011a
candidate=4ca6199b3a26a51eac9bc3008b2ed378e22fc028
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
output=$(realpath -m "${1:?Use: bash tools/single-lead/browser.sh new-directory A2 C2 C3 A3}")
shift
(( $# )) || exit 2
mkdir -p "$output"
for id in "$@"; do
  [[ $id =~ ^[AC][1-9][0-9]*$ ]] || exit 2
  export OUTPUT_DIR="$output/$id"
  mkdir "$OUTPUT_DIR"
  (
    tree=$(mktemp -d)
    server=
    trap 'if [[ -n $server ]]; then kill "$server" 2>/dev/null || true; fi; rm -rf -- "$tree"' EXIT
    git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
    git archive "$observer" -- "${files[@]}" "${tools[@]}" | tar -xf - -C "$tree"
    patch -s -d "$tree" -p1 < "$toolsdir/observe-workers.patch"
    # Overlay only the Single flight policy. Preserve all observer hooks in
    # the driver, and reject conflicts instead of silently changing either side.
    if [[ ${id:0:1} == C ]]; then
      for path in apps/client/generation/{follow,viewer}.ts; do
        git show "$candidate:$path" > "$tree/lead.ts"
        git show "$base:$path" > "$tree/base.ts"
        git merge-file -p "$tree/lead.ts" "$tree/base.ts" "$tree/$path" > "$tree/resolved.ts"
        mv "$tree/resolved.ts" "$tree/$path"
      done
      path=apps/client/generation/gateway.ts
      git show "$candidate:$path" > "$tree/$path"
      rm -- "$tree/lead.ts" "$tree/base.ts"
    fi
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
    echo "3285312d2b561f7177b28b1db36e84f005f5ac919eb61d2e2f3200e1452b426a  $writer" | sha256sum -c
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
