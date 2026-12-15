# Lambda mesh intake and reproduction

[Tools](../README.md) · [Builder](../../asset-packs/star-wars/spacecraft/ships/lambda-remake/README.md)

Input: the owner's local copy of [Imperial Shuttle (Lambda-class T-4a) - Star Wars](https://sketchfab.com/3d-models/imperial-shuttle-lambda-class-t-4a-star-wars-8312856f2c794c569ea6978f2c90bc99), by [Quiznos323](https://sketchfab.com/quiznos323), [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). The GLB is 3,443,140 bytes; SHA-256 `1edf6de41dca4348f28c6a54d7b90bc3fd99ffc7fe793c98827b83e3e7d2b686`. Do not commit the raw GLB, maps, screenshots or authoring files. Keep the two derived files under their [separate mesh license](../../asset-packs/star-wars/spacecraft/ships/lambda-remake/LICENSE.mesh.md) and out of commercial distributions.

The committed `stock.ts` and `stock-check.json` are sufficient to build and test. To reproduce them locally, use Python 3.10+ and the author-provided GLB. The [reader](scene.py) verifies the byte pin before parsing. The [compiler](extract.py) writes newly named files only. It never uses the network, follows asset URIs, executes source code, invokes a DCC application, or embeds authored maps.

```sh
out=asset-packs/star-wars/spacecraft/ships/lambda-remake
fresh="$(mktemp -d)"
python3 -B tools/lambda-remake/extract.py /absolute/path/to/owner-file.glb "$fresh"
cmp "$fresh/stock.ts" "$out/stock.ts"
cmp "$fresh/stock-check.json" "$out/stock-check.json"
npx --no-install vitest run tests/integration/assets/lambda-remake.test.ts --maxWorkers=1 --minWorkers=1
```

The generated module contains the original connected geometry in a new flight frame, not an external loader. The sidecar holds a parked landmark per region. The interleaved stream is 816,144 bytes, SHA-256 `9140aafeaad554ed8d03339fb99771a680908799ef99345894024ea800b83b21`. Do not change the pin just to admit a different download: reassess attribution and all 13 mesh bindings, face assignments, assembly pivots, structural ports and optical material boundaries.

## Why this differs from replaying an animation

The source contains one skin, and every vertex has one nonzero weight. Source-space wings are in flight, the landing legs are not. For each endpoint, remove the animated root and express each rigid joint relative to the pressure hull, then multiply by that joint's inverse bind. Legs are siblings of the body and need the body's inverse local matrix. This omits the original fly-in and display transform without moving the cockpit. Wings, secondary fairings, doors, feet and both ramp sections retain independent working frames. The parked comparison targets come from the original joint endpoints, not the new hinge math.

Each source triangle must belong to one joint. Connected islands are grouped with rounded keys for adjacency alone, not welded geometry. In two narrow bow triangles and two console triangles the interpolated normals opposed the winding. Neighbouring edge directions are consistent; splitting just those twelve normal corners preserves every triangle's winding and positions.
