# Fitted body for Horse

[Animals](../README.md) → [Horse](../horses/README.md) in Models. There is
one public Horse card, not a second species or a second rig. To build the
same projection in another host use `fittedHorses` or `ImportedHorseBuilder`
from `@scenurgy/animals-pack/imported-horse`, with the standard
`horse.parse(...)` from `@scenurgy/animals-pack`. The World 1.0.0 operation
still reconstructs its signed anatomy.

![Trail mount in Models, HD](gallery-reference.jpg)

![Open jaw with the noseband above the mouth, HD](face-open.jpg)

![Tacked walk at phase 0.125, HD](walk.jpg)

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

The [standard Horse controls and examples](../horses/index.ts) are the only
schema. See the [control reference](../horses/README.md#controls). The
[bind-space warp](controls.ts) applies the same coordinates to the rest
surface, skeletal landmarks and accessory stations. Facial ownership, joint
weights and markings are evaluated **before** the warp. This keeps a
pony’s muzzle a muzzle when its size changes. The [noseband](bridle.ts)
uses measured sections of the neutral bridge; the [fitted saddle](saddle.ts) shares
a measured cross-section chart with its removable cloth. Both skirts
curve down over the pad rather than piercing it at their leading edges.
The seat and stirrup leathers use the same torso joint. Removing the pad
fits the leather underside closer to the coat without changing the
`saddle.mount` anchor. Neither simulates cloth or rider physics.
[Clearance probes](../../../tests/integration/assets/horse-saddle.test.ts)
read the actual material-batched triangles on both sides at all three LODs.

### Models projection (before renderer-specific allocations)

| Example | Mesh LOD | Vertices | Triangles | Meshes | Geometry + rig bytes |
| --- | --- | ---: | ---: | ---: | ---: |
| Bay | Near | 17,860 | 34,678 | 7 | 1,747,112 |
| Bay | Mid | 6,227 | 11,356 | 7 | 633,044 |
| Bay | Far | 1,900 | 3,112 | 6 | 263,972 |
| Trail mount | Near | 20,740 | 40,326 | 10 | 1,988,360 |
| Trail mount | Mid | 7,467 | 13,756 | 10 | 736,724 |
| Trail mount | Far | 2,550 | 4,356 | 9 | 318,236 |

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
