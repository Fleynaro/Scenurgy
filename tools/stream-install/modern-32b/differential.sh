#!/usr/bin/env bash
# Test-only internal exports; the runtime patch never exports a writer.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
base=32b801df28fbd08f29b1a19fa1215463cb140627
src=${SOURCE_COMMIT:-$base}
test "$(git rev-parse "$src^{tree}")" = "513a0818c110e50699aa0ea98fe71090d4029a5d"
node -e 'if(process.version!=="v22.16.0")throw new Error("Use Node 22.16.0")'
toolsdir=$(realpath "$(dirname "$0")")
tmp=$(mktemp -d)
trap 'rm -rf -- "$tmp"' EXIT
mkdir -p "$tmp/cases/A" "$tmp/cases/B" "$tmp/tests/unit"
git archive "$src" -- packages/contracts/values/{canonical,fault}.ts | tar -xf - -C "$tmp"
cd "$tmp"
cp packages/contracts/values/*.ts cases/A/
patch -F0 --batch -s -p1 < "$toolsdir/candidate.patch"
sha256sum -c --quiet "$toolsdir/candidate.sha256"
cp packages/contracts/values/*.ts cases/B/
ln -s "$root/node_modules" node_modules
cp "$toolsdir/differential.mjs" .
node differential.mjs
