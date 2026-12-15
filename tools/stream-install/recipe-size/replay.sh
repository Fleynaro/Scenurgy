#!/usr/bin/env bash
# One change: meter V1 sealed recipe bytes from the admitted SHA envelope.
# Each trial gets the original source pin, gateway and worker count.
# Run only with Node 22.16 and the recorded dependency versions.
# All writes are in an untracked scratch copy or a fresh evidence directory.
set -euo pipefail
base=a3ac8af56739595dfd8b10547f0e4aec7260f53e
toolsdir=$(realpath "$(dirname "$0")")
root=$(git rev-parse --show-toplevel)
cd "$root"
export NODE_DISABLE_COMPILE_CACHE=1 GOMAXPROCS=2 NODE_OPTIONS=--max-old-space-size=1050
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0 to match the reference fingerprints")'
test -r /proc/thread-self/schedstat
stock="$toolsdir/../overlap"
observer="$toolsdir/../centre-cpu"
mode=${2:?choose profile, route or near}
case $mode in
  profile) trials=(A-proof B-proof);;
  route) trials=(A1 B1 B2 A2);;
  near) trials=(Anear Bnear);;
  *) exit 2;;
esac
out=$(realpath -m "${1:?pass a fresh results path}")
mkdir "$out"
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
for trial in "${trials[@]}";do
  tree="$tmp/$trial"
  mkdir "$tree"
  git archive "$base" -- '*.ts' '*.tsx' '*.js' '*.mjs' '*.css' '*.html' '*.woff2' '*.json' '*.py' | tar -xf - -C "$tree"
  mkdir -p "$tree/node_modules/@scenurgy" "$tree/tools/owner-scope"
  for pkg in "$root"/node_modules/*; do
    if [[ $(basename "$pkg") != @scenurgy ]]; then ln -s "$pkg" "$tree/node_modules/"; fi
  done
  for pkg in "$root"/node_modules/@scenurgy/*; do
    path=$(realpath --relative-to="$root" "$pkg")
    [[ $path != ../* && -f $tree/$path/package.json ]]
    ln -s "$tree/$path" "$tree/node_modules/@scenurgy/$(basename "$pkg")"
  done
  cp "$stock"/{flight,worker,hash,build}.mjs "$tree/tools/owner-scope/"
  if [[ $trial == B* ]]; then
    patch -F0 --batch -s -p1 -d "$tree" < "$toolsdir/candidate.patch"
    (cd "$tree"; sha256sum -c --quiet "$toolsdir/candidate.sha256")
  fi
  if [[ $mode == profile ]];then
    cp "$observer"/{flight,worker,build}.mjs "$tree/tools/owner-scope/"
  elif [[ $mode == near ]]; then
    cp "$stock/near.mjs" "$tree/tools/owner-scope/"
    sed -i 's|entryPoints: \[|entryPoints: ["tools/owner-scope/near.mjs", |' "$tree/tools/owner-scope/build.mjs"
  fi
  (
    cd "$tree"
    node tools/owner-scope/build.mjs
    if [[ $mode == near ]]; then
      node js/near.mjs > "$out/$trial.json"
    else
      # A is the stock gateway policy for both variants: zero provisional owners.
      node js/flight.mjs "A-$trial" > "$out/$trial.json"
    fi
  )
  # Do not retain a second copy of the world between trials.
  rm -rf -- "$tree"
done
node "$toolsdir/check.mjs" "$out" "$mode" > "$out/summary.json"
echo "$mode checks passed. See $out/summary.json"
