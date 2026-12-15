# A-wing exterior intake

[Tools](../README.md) · [Builder](../../asset-packs/star-wars/spacecraft/ships/a-wing/README.md) · [Source attribution and licence](../../asset-packs/star-wars/spacecraft/ships/a-wing/LICENSE.mesh.md)

Input: a locally supplied copy of Daniel's [Star Wars: A- Wing](https://sketchfab.com/3d-models/star-wars-a-wing-eea1fe7e7cf54cb9b1b508a1841c09b9), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Expected SHA-256: `6954dc4793e5ed3aab5d43e1d66b1782b0852f9ef6086586b236213cc2dd1c1c`. The raw file is not in this repository. Never change the hash to accept a different file without rechecking its licence, axes, material indices, partitions and surface boundaries.

Use Python 3.10+ (standard library). No installation, download or untrusted external URI resolution is performed:

```sh
dest="$(mktemp -d)"
folder=asset-packs/star-wars/spacecraft/ships/a-wing
python3 -B tools/a-wing/extract.py /path/to/star_wars_a-_wing.glb "$dest"
cmp "$dest/skins.ts" "$folder/skins.ts"
cmp "$dest/slices.json" "$folder/slices.json"
```

[extract.py](extract.py) parses only positions and local indices from the pinned mesh. It fits the flight basis at the paired light centres. After an adjacency-only weld, five right-hand plate partitions are identified by the reviewed face counts. Their vertices are re-indexed after quantisation to 1/8192 m; no triangle collapses on this input. Reflection is deferred to assembly to avoid a second buffer. Thirteen transverse sections separately measure the shared main hull and spine. The red centreline opening is recorded but not copied into the artwork: the adjustable cockpit replaces it.

The builder consumes no imported images, texture coordinates, skeletons, materials or animations. Each call creates local procedural surfaces with a common material family, explicit pick ranges, independently articulated legs and hatch, and selectable geometry quality.
