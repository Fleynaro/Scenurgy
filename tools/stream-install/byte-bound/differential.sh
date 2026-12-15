#!/usr/bin/env bash
# Test-only internal exports; the runtime patch never exports a writer.
set -euo pipefail
root=$(git rev-parse --show-toplevel)
cd "$root"
base=52c3e2f89e6d8570aa42b0c9630760afb3dd0e04
src=${SOURCE_COMMIT:-$base}
test "$(git rev-parse "$src^{tree}")" = "c40a69f40c013bfcc071a242bb155529d77604f2"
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
