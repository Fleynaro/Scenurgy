# Horse · imported

[Animals](../README.md) → **Horse · imported** in Models (URL query
`?model=animals%2Fimported-horse`). Try **Animate → Face close-up → Open**,
**Pant**, either blink and **Reset expression**, or scrub **Walk** and rotate
the head. This separate builder is available in Models, not a replacement
for the procedural **Horse** card or a change to installed World recipes.
Reuse `ImportedHorseBuilder`, `importedHorse` and `importedHorses` from
`@scenurgy/animals-pack/imported-horse` when binding another host.

![Bay, default preset in Models](gallery-reference.jpg)

![Jaw open, HD](face-open.jpg)

![Walk at phase 0.125, HD](walk.jpg)

## Shape, fitting and motion

One imported indexed body includes the shoulders, hips, four legs, crest,
ears, hooves and tail. The importer welds exact positional duplicates at UV
seams. It follows the connected switch below its dock before simplifying:
a leg under hair must never bind to the tail just because it is nearby.
The LOD pass collapses disjoint edges while preserving manifold edge counts
and contact points. A separate local cut across the lips adds paired upper
and lower arcs. Material boundaries use exactly matching positions and
skin weights. Hip, shoulder and barrel use common vertex indices, so normals
are averaged across semantic boundaries.

The canonical frame is metric, +Y up, +Z muzzle, +X animal left. The four
limb chains, pelvis, chest, neck, head, ears and ten tail joints use the
same identifiers, ordering, parents, motion solver and facial channels as
the procedural Horse inspection model. Rest landmarks are fitted to this
particular mesh, not copied from unrelated proportions. There is no foreign
skeleton or pre-baked action. [Surface](surface.ts) assigns per-triangle
ownership at construction; [skin](skin.ts) blends joints in bind space
rather than making cut-out rigid limbs. Foot contacts are explicit sole
points. As with other animals, the physical trunk proxy is not a dynamic
per-leg collider.

[The mouth](mouth.ts) shares paired rim positions with the visible skin.
The soft palate, gums and tongue meet behind the incisors. Lower-lip
offsets turn around the corner of the mouth, feathering to zero there;
jaw and tongue motion are head-local. The tongue-out corrective is gated
by jaw opening. Eyes use the pack's glossy iris / pupil and blink rig.
Hoof horn, long hair and fur use different finishes. The coat mask carries
source pigment contrast, not baked lighting; near detail gets metric fibre
coordinates and individually tapered silhouette locks.

## Editable recipe

**Bay**, **Grey** and saddled **Trail chestnut** are starting values, not
three skeletons. [Controls, ranges and defaults](controls.ts):

- `height` (1.25–1.84 m nominal withers), `length` (0.87–1.14 back stretch),
  `width` (0.85–1.14 build); the head keeps its local proportions.
- `eyeSize` (0.9–1.15) and `eyeSpacing` (0.97–1.03) fit the eye caps.
- `base`, `dark`, `light`, `iris`, `tongue`, `maneColor`, `muzzle` and
  `hoofColor` are independent sRGB dyes; `seed` (0–65535) and `variation`
  change the pattern. `sock` controls stocking height and `blaze` forehead width.
- `fluff` controls coat nap. `mane` and `switch` control added locks,
  not removal of the underlying crest and tail.
- `saddle`, `blanket`, `seat`, `leather`, `cloth` reuse the pack's horse tack.
  Continuous controls without explicit bounds above use 0–1. The riding
  anchor is not a rider simulation.

### Projected Bay (before renderer-specific allocations)

| Mesh LOD | Vertices | Triangles | Meshes | Geometry + rig bytes |
| --- | ---: | ---: | ---: | ---: |
| Near | 17,520 | 34,018 | 7 | 1,715,952 |
| Mid | 6,042 | 11,006 | 7 | 617,624 |
| Far | 1,886 | 3,088 | 6 | 262,820 |

Only the requested LOD loads after recipe verification. All three keep
33 joints, oral lining, expressions and limb contacts. Mid reduces strands;
Far omits secondary locks and individual teeth. Rendering quality remains
independent of mesh LOD.

## Provenance and reproduction

Geometry and neutral pigment mask adapted from [Brown Horse by Mint](https://mint.gg/free-3d-models/brown-horse),
published under [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/).
The source is a static model, not an anatomical scan. Original GLB:
1,260,280 bytes, SHA-256
`4e583bef94d0a9c7b3135c60adb87abd22f8c68356f0592c4252c26111c092c5`.
The compiler rejects other revisions. No runtime fetch. Rebuild from the
repository root (authoring only: Python 3.12, NumPy 2.3.5, Pillow 13.0.0):

```sh
curl -fL https://mint.gg/free-3d-models/download/brown-horse -o /tmp/brown-horse.glb
python3 asset-packs/animals/imported-horse/import-body.py /tmp/brown-horse.glb
git diff --exit-code -- asset-packs/animals/imported-horse/compiled
npx vitest run tests/integration/assets/imported-horse.test.ts tests/integration/assets/horse-profile.test.ts tests/integration/assets/animal-retained-pose.test.ts
```

The generated [packet directory](compiled/) stores one separate module
per level, not an extra copy of the raw GLB. Each little-endian payload
starts with vertex, triangle and lip-pair counts (three uint16s), then
8 bytes per point (40 μm XYZ, chroma, membership), uint16 triangles
and paired uint16 lip edges. This compact format is private to the pinned
importer and [decoder](surface.ts); it is not a general glTF loader.

On desktop Chromium, select Bay at Near and HD, use **Scene view** for the
opening frame and **Animate → Walk** for the stride. Check the abdomen,
armpits and hocks during the full gait, not just the bind pose. These are
real-time, artistically fitted meshes. There is no cloth simulation, dynamic
rider, damage model, or mobile frame-rate claim for this card.
