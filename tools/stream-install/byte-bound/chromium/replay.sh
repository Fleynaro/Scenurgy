#!/usr/bin/env bash
# No atomic-material flag, owner speculation, preload, or scheduler change.
# Both runs exercise the same ordinary two-worker gateway via Shift+D.
set -euo pipefail
base=52c3e2f89e6d8570aa42b0c9630760afb3dd0e04
source_rev=${SOURCE_COMMIT:-$base}
treeid=c40a69f40c013bfcc071a242bb155529d77604f2
observer=f31d13fc4779b282b864c80ce9c86bc0015896b5
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export ORIGIN=http://127.0.0.1:5464 NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2
unset EXAMPLE PAGE_X PAGE_Z GEOMETRY HORIZON EXTENT
out=$(realpath -m "${1:?pass a browser results directory}")
mode=${2:?choose build, build-stock, AB, BA or AA}
test "$(git rev-parse "$source_rev^{tree}")" = "$treeid"
node -e 'if(process.version!=="v22.16.0")throw Error("Node 22.16.0 required")'
tmp=$(mktemp -d)
server=
stop_server(){
  if [[ -n $server ]];then
    kill "$server" 2>/dev/null || true
    wait "$server" 2>/dev/null || true
    server=
  fi
}
trap 'stop_server; rm -rf -- "$tmp"' EXIT
case $mode in
 build|build-stock)
  mkdir "$out"
  variants=(A B)
  if [[ $mode == build-stock ]]; then variants=(A); fi
  for variant in "${variants[@]}"; do
    tree="$tmp/$variant"
    mkdir "$tree" "$out/$variant"
    git archive "$source_rev" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
    git archive "$observer" -- tools/urban-flight/{bundle.mjs,serve.mjs,probe.mjs,observe.mjs,linux-pss.py,report.mjs} | tar -xf - -C "$tree"
    patch --batch --forward -s -F0 -d "$tree" -p1 < "$toolsdir/../../observe.patch"
    if [[ $variant == B ]]; then
      patch --batch -s -F0 -d "$tree" -p1 < "$toolsdir/../candidate.patch"
      (cd "$tree"; sha256sum -c --quiet "$toolsdir/../candidate.sha256")
    else
      (cd "$tree";echo '3285312d2b561f7177b28b1db36e84f005f5ac919eb61d2e2f3200e1452b426a  packages/contracts/values/canonical.ts'|sha256sum -c --quiet)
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
  if [[ $mode == build-stock ]]; then
    (cd "$out";sha256sum A/browser/* urban-flight/* > build.sha256)
  else
    (cd "$out";sha256sum {A,B}/browser/* urban-flight/* > build.sha256)
  fi
  exit 0;;
 AA)
  # Stock controls have an isolated results directory. Never replace a paired run.
  [[ ! -e $out/B && ! -e $out/all.json && ! -e $out/AA.json ]]
  grep -E "  (A/browser|urban-flight)/" "$toolsdir/build.sha256" | cmp - "$out/build.sha256"
  trials=(A3 A4);;
 AB) trials=(A1 B1);;
 BA) test -s "$out/AB.json";trials=(B2 A2);;
 *) exit 2;;
esac
(cd "$out";sha256sum -c --quiet build.sha256)
mkdir "$tmp/tools"
git archive "$source_rev" -- tools/provider-fixtures/no-gamepads.js | tar -xf - -C "$tmp"
cp -r "$out/urban-flight" "$tmp/tools/"
ln -s "$root/node_modules" "$tmp/node_modules"
sed "s/a3ac8af56739595dfd8b10547f0e4aec7260f53e/$base/g" "$toolsdir/../../analyse.py" > "$tmp/stages.py"
cd "$tmp"
for trial in "${trials[@]}";do
  variant=${trial:0:1}
  export OUTPUT_DIR="$out/$trial"
  mkdir "$OUTPUT_DIR"
  if curl -sf "$ORIGIN/generation.html" >/dev/null;then echo 'Loopback port occupied';exit 1;fi
  node tools/urban-flight/serve.mjs "$out/$variant/browser" > "$OUTPUT_DIR/server.log" 2>&1 &
  server=$!
  for _ in {1..50}; do
    kill -0 "$server"
    if curl -sf "$ORIGIN/generation.html" >/dev/null; then break; fi
    sleep .1
  done
  kill -0 "$server"
  curl -sf "$ORIGIN/generation.html"|cmp - "$out/$variant/browser/generation.html"
  date -u +%FT%TZ > "$OUTPUT_DIR/load"
  head -1 /proc/stat >> "$OUTPUT_DIR/load"
  cat /proc/loadavg >> "$OUTPUT_DIR/load"
  # "A" means normal scheduling/materials in BOTH variants.
  timeout 240 python3 tools/urban-flight/linux-pss.py node tools/urban-flight/probe.mjs A | tee "$OUTPUT_DIR/run.log"
  date -u +%FT%TZ >> "$OUTPUT_DIR/load"
  head -1 /proc/stat >> "$OUTPUT_DIR/load"
  cat /proc/loadavg >> "$OUTPUT_DIR/load"
  stop_server
done
# Analyse only after both fresh processes have closed. Keep raw captures
# intact even if an unrelated offline assertion fails.
for trial in "${trials[@]}";do
  variant=${trial:0:1}
  export OUTPUT_DIR="$out/$trial"
  (cd "$out/$variant"; sha256sum browser/{app,generation.worker}.js) > "$OUTPUT_DIR/sha"
  node tools/urban-flight/report.mjs "$OUTPUT_DIR" > "$OUTPUT_DIR/summary.json"
  python3 stages.py "$OUTPUT_DIR" > "$OUTPUT_DIR/breakdown.json"
done
python3 "$toolsdir/review.py" "$out" "${trials[@]}" > "$out/$mode.json"
if [[ $mode == AA ]];then
  cp "$out/AA.json" "$out/all.json"
elif [[ $mode == BA ]];then
  python3 "$toolsdir/review.py" "$out" A1 B1 B2 A2 > "$out/all.json"
fi
