# Reproduce the AT-TE survey

[Builder](../../asset-packs/star-wars/vehicles/ground/at-te/README.md) · [Artwork credit & licence](../../asset-packs/star-wars/vehicles/ground/at-te/LICENSE.mesh.md)

This is an offline compiler for one specific, authorised edition, **not** a
loader for arbitrary glTF. Its source model is not in the repository. Supply the
user's local `at-te_walker_animated.glb` (12,699,480 bytes, SHA-256
`571d9fbe8c6b6d188c036227f348466b6ad735df04e60a560ce47e01840c9a7b`).
The script rejects other revisions before interpreting accessors: the node
table, island roles and coating boundaries were surveyed for this edition.

From the repository root with Python ≥3.11, NumPy and SciPy:

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 tools/at-te-remake/extract.py \
  /path/to/at-te_walker_animated.glb asset-packs/star-wars/vehicles/ground/at-te
node_modules/.bin/vitest run tests/unit/at-te.test.ts --maxWorkers=1 --minWorkers=1
```

The output files are generated, not hand records:

- `bind.ts`: absolute rest pivots, bind orientations and parent-local offsets of
  all 124 palette entries. Inverse skin matrices, not posed node defaults,
  define the bind. The unweighted exporter root retains the Y-up conversion.
- `action.ts`: the source **Action**, isolated from the geometry. Input clocks
  are deduplicated by bytes. Its 355 channel spans count Float32 scalars.
  Reading a span recovers its original clock and packed XYZW or XYZ samples,
  including otherwise insignificant scale jitter. This is the only clip.
- `shell.ts`: the owner, finish, visibility tier, vertex count, index count and
  semantic role of each connected component partition. Stable numbers refer
  to this source's triangle-count ordering, never the order of runtime draws.
- `frame.ts`, `details.ts`, `trim.ts`: additive Far, Mid and Near members.
  Within each partition the streams are Float32 position, normal, weight;
  Uint8 palette index and chart axis; then local Uint16 triangle indices.
  gzip is just lossless packaging. Each selector is made from positions,
  face orientation or the original skin, **not** colour data. There is no glTF
  import, sampler fetch or dependency on the private file in the application.
- `tests/unit/at-te.probes.ts`: independent reference samples for the native
  Babylon player. The oracle multiplies source node transforms including
  scale, inverse bind and influences at frames 1, 22, 50, 87, 383 and 500.
  It uses the actual initial frame at 0.04 s; omitted timestamps are
  interpolated linearly for vectors and by shortest-arc SLERP for rotations.
  The fixture includes both original mesh primitives and blended vertices.

Only byte hashing sees the complete file. The converter does not decode,
sample or copy image buffer views, material settings, source UVs or lighting.
A change of Python/zlib or numerical library can change compressed bytes or
last-bit floating-point roundoff. Verify actual playback, counts and reference
error after regenerating, not only compressed member lengths.

The Far member also includes the seventeen original Mid upper casing islands
needed to connect the roof silhouette. The rank of these retained parts is
recorded in `shell.ts` so the closer draw buffers keep their original order.
