#!/usr/bin/env bash
# Keep variant source and browser output separate. Timeout never shortens the route.
set -euo pipefail
base=32b801df28fbd08f29b1a19fa1215463cb140627
treeid=513a0818c110e50699aa0ea98fe71090d4029a5d
source_rev=${SOURCE_COMMIT:-$base}
observer=f31d13fc4779b282b864c80ce9c86bc0015896b5
d=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
test "$(git rev-parse "$source_rev^{tree}")" = "$treeid"
node -e 'if(process.version!=="v22.16.0")throw Error("Node 22.16.0 required")'
out=$(realpath -m "${1:?new results path}")
mode=${2:?build, smoke, AB or BA}
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 SCENURGY_NO_GAMEPADS=1
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
tmp=$(mktemp -d)
server=
stop_server() {
  if [[ -n $server ]]; then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
    server=
  fi
}
trap 'stop_server; rm -rf -- "$tmp"' EXIT
case "$mode" in
 build)
  mkdir "$out"
  for variant in A B; do
    tree="$tmp/$variant"
    mkdir "$tree" "$out/$variant"
    git archive "$source_rev" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
    git archive "$observer" -- tools/urban-flight/{bundle.mjs,serve.mjs,probe.mjs,observe.mjs,linux-pss.py,report.mjs} | tar -xf - -C "$tree"
    patch --batch --forward -s -F0 -d "$tree" -p1 < "$d/observe-modern.patch"
    if [[ $variant == B ]]; then
      patch --batch --forward -s -F0 -d "$tree" -p1 < "$d/candidate.patch"
      (cd "$tree"; sha256sum -c --quiet "$d/candidate.sha256")
    else
      (cd "$tree";printf '%s\n' '3285312d2b561f7177b28b1db36e84f005f5ac919eb61d2e2f3200e1452b426a  packages/contracts/values/canonical.ts' | sha256sum -c --quiet)
    fi
    mkdir -p "$tree/node_modules/@scenurgy"
    for pkg in "$root"/node_modules/*; do
      if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
    done
    for pkg in "$root"/node_modules/@scenurgy/*; do
      path=$(realpath --relative-to="$root" "$pkg")
      [[ $path != ../* && -f $tree/$path/package.json ]]
      ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
    done
    (cd "$tree";node tools/urban-flight/bundle.mjs browser)
    cp -r "$tree/browser" "$out/$variant/"
    if [[ $variant == A ]];then
      cp -r "$tree/tools/urban-flight" "$out/"
    else
      diff -qr "$out/urban-flight" "$tree/tools/urban-flight"
    fi
    rm -rf -- "$tree"
  done
  (cd "$out"; sha256sum {A,B}/browser/* urban-flight/* > build.sha256)
  printf '%s\n' "$base $treeid" > "$out/pin"
  exit 0;;
 smoke) trials=(A0);;
 AB)
    test -s "$out/smoke.json"
    python3 - "$out/identity.json" "$base" "$treeid" <<'PYIDENT'
import json,sys
proof=json.load(open(sys.argv[1]))
assert proof["identical"] is True and (proof["pin"],proof["tree"])==tuple(sys.argv[2:])
assert len(proof["windows"])==5 and proof["workers"]==2
PYIDENT
    trials=(A1 B1);;
 BA) test -s "$out/AB.json";trials=(B2 A2);;
 *) exit 2;;
esac
[[ ${3:-} == --slot-confirmed ]] || { echo 'Quiet slot required';exit 2; }
test "$(<"$out/pin")" = "$base $treeid"
(cd "$out";sha256sum -c --quiet build.sha256)
for trial in "${trials[@]}"; do test ! -e "$out/$trial"; done
python3 "$d/preflight.py" --before > "$out/$mode-preflight.json"
mkdir "$tmp/tools"
git archive "$source_rev" -- tools/provider-fixtures/no-gamepads.js | tar -xf - -C "$tmp"
cp -r "$out/urban-flight" "$tmp/tools/"
ln -s "$root/node_modules" "$tmp/node_modules"
sed "s/a3ac8af56739595dfd8b10547f0e4aec7260f53e/$base/g" "$d/phase-clock.py" > "$tmp/stages.py"
cd "$tmp"
for trial in "${trials[@]}"; do
  variant=${trial:0:1}
  export OUTPUT_DIR="$out/$trial"
  mkdir "$OUTPUT_DIR"
  if curl -sf "$ORIGIN/generation.html" >/dev/null;then echo 'Loopback port occupied';exit 1;fi
  node tools/urban-flight/serve.mjs "$out/$variant/browser" > "$OUTPUT_DIR/server.log" 2>&1 &
  server=$!
  for _ in {1..50}; do
    kill -0 "$server"
    if curl -sf "$ORIGIN/generation.html" >/dev/null;then break;fi
    sleep .1
  done
  kill -0 "$server"
  curl -sf "$ORIGIN/generation.html" | cmp - "$out/$variant/browser/generation.html"
  date -u +%FT%TZ > "$OUTPUT_DIR/load"
  head -1 /proc/stat >> "$OUTPUT_DIR/load"
  cat /proc/loadavg >> "$OUTPUT_DIR/load"
  timeout 180 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs A | tee "$OUTPUT_DIR/run.log"
  date -u +%FT%TZ >> "$OUTPUT_DIR/load"
  head -1 /proc/stat >> "$OUTPUT_DIR/load"
  cat /proc/loadavg >> "$OUTPUT_DIR/load"
  stop_server
done
for trial in "${trials[@]}"; do
  variant=${trial:0:1}
  export OUTPUT_DIR="$out/$trial"
  (cd "$out/$variant"; sha256sum browser/{app,generation.worker}.js) > "$OUTPUT_DIR/sha"
  node tools/urban-flight/report.mjs "$OUTPUT_DIR" > "$OUTPUT_DIR/summary.json"
  python3 stages.py "$OUTPUT_DIR" > "$OUTPUT_DIR/breakdown.json"
done
python3 "$d/review.py" "$out" "$mode" > "$out/$mode-pending.json"
python3 "$d/preflight.py" --after "$out/$mode-pending.json" > "$out/$mode-postflight.json"
mv "$out/$mode-pending.json" "$out/$mode.json"
echo "Confirmed $mode at $base"
