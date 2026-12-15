# OG-9 mesh survey

This is an offline adapter for one submitted glTF, not a general importer.
See the [artwork licence](../../asset-packs/star-wars/vehicles/ground/og-9/LICENSE.mesh.md)
and [runtime builder](../../asset-packs/star-wars/vehicles/ground/og-9/README.md).

With CPython 3.10+ (no packages, optimizations off), from the repository root:

```sh
python3 tools/og-9-remake/extract.py /path/to/homing_spider_droid.glb
python3 tools/og-9-remake/extract.py /path/to/homing_spider_droid.glb asset-packs/star-wars/vehicles/ground/og-9
node_modules/.bin/vitest run tests/unit/og-9.test.ts
```

The first form prints an island survey only. The second replaces four generated
TypeScript files in the indicated existing directory. Both check the original
file SHA-256:
`6bf2011dee05e48f08f9443026dada8636dae422aef029e2c71ec55bb8129517`.
The file is not shipped. Re-exports can change indices and must be re-surveyed
rather than accepted by changing only the digest.

The 14 original meshes have 11,754 triangles, one palette and no animation.
The extractor inspects the indexed position, normal, joints, weights and
inverse-bind accessors. It does not access image views or the artist's UV
accessors. Within each primitive, only the connectivity analysis joins equal
points across hard edges. The final vertices retain their separate normals,
four original joint indices and weights. Exceptional corner normals that
would cross the face under supported aspect changes are replaced by face
normals. UVs are new, computed in rest space. An azimuth wrap can duplicate
a vertex, never a triangle. No lighting or reference pixels are stored.

- `stock.ts` records the source joint index, parent and pivot in palette order,
  the neutral extents and the ordered directory of 273 physical islands.
  Entries carry the part name, owner, finish, last visible tier, vertex
  count and index count. The semantic owner does not override skin weights.
- `structure.ts` stores the persistent body and leg chains. `links.ts`
  adds the Mid parts; `pins.ts` adds the rest at Near. Each contains a
  base64 gzip member with a declared decoded byte count. Within each band,
  filter the directory by last visible tier without changing its order.
- For each directory entry, read N packed little-endian records of 52 bytes:
  float32[3] position, float32[3] normal, uint8[4] joint IDs,
  float32[4] weights and float32[2] new UV. Next are M local uint16 indices.
  There is no padding or source glTF dependency at runtime.

## Visual review

[views.json](views.json) supplies the fixed HD viewpoints. Run on a clean
checkout with an unused output directory:

```sh
SCENURGY_REVIEW_WIDTH=1440 SCENURGY_REVIEW_SCOPED=1 \
  node tools/provider-fixtures/asset-review.mjs /tmp/og9-review tools/og-9-remake/views.json
```

The stock fixture shows the bind pose in perspective. To reproduce stepping
frames, use the following in place of its existing `viewer.setModel` statement
in a disposable review checkout. This uses the native Models player and does
not alter the builder or rendered vertices:

```ts
const player = viewer.setModel({ ...built, stage: stageFor(built, item) }, true);
if (!player) throw Error("No skeletal player");
const select = /^walk-(\d+)/.exec(request.file);
if (select) player.set({ clip: "walk", phase: Number(select[1]) / 1000, playing: false });
```

For the four orthographic comparisons set the active camera's mode to 1
after its pose is established for files starting with `ortho-`. Set
`orthoTop` and `orthoBottom` to +4.35 and −4.35 and multiply those limits
by the 16/9 aspect ratio for the right and left limits.
