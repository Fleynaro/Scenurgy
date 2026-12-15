# Human · Studio mesh

[Human](../README.md) · [Original Blender Studio data and CC0 attribution](../../../../tools/human-bases/README.md) · [Tests](../../../../tests/unit/human-native.test.ts)

Open **Models → Characters → Human · Studio mesh** (`characters/human-native`).
Choose **Studio · male** or **Studio · female** for the two 1.76 m references.
Then try **Distance runner**, **Soft build** or **Sprinter** and the walk clip.
This is a separately loaded Gallery comparison. The normal Human, Species,
World installation and saved recipes do not switch to this mesh.

| Studio · male | Studio · female |
| --- | --- |
| ![Male, native bind pose](male.jpg) | ![Female, native bind pose](female.jpg) |
| ![Male, face and neck](male-face.jpg) | ![Female, face and neck](female-face.jpg) |

![Distance runner with Scenurgy's walk clip at phase 0.25](runner-walk.jpg)

## What changes

The comparison uses the **actual 10,582 paired positions** and all **21,160
oriented triangles** of the [packed, unsubdivided base](../base/README.md) at
Near, not section measurements, analytical replacement limbs or a second
head. The two source endpoints already share a canonical triangulation.
The first two presets deliberately set asymmetry to zero; the tests compare
the final submitted skin triangles to both original streams exactly. Hair,
eyes, brows and tongue are additional Scenurgy surfaces. There is no source
skeleton, cached Blender pose or Blender material dependency.

A source ID is independent of a material or a GPU vertex index:

1. [The atlas](atlas.ts) gathers **all** incident sculpt groups per ID. One
   dominant region is useful for inspection; ownership of a rendered face
   comes from its own group and landmarks. The 102 authored groups distinguish
   e.g. finger segments, but not the nasal bridge from the cheeks. Overlapping
   masks in the shared rest frame localize those edits. Body falloffs spread
   along real edges, not between two unrelated points which happen to touch.
2. [Sculpt](sculpt.ts) interpolates corresponding positions, then applies
   local slider deltas in millimetres. Masks are not animation weights.
   [The rig](rig.ts) registers the 61 Scenurgy joints to the source stance,
   using the actual seam loops for 30 finger pivots. It smooths and normalizes
   up to four influences once per source vertex at build time.
3. [Surface assembly](surface.ts) shares origins, weights and sparse facial
   actions at every paint/crease duplicate. [Portrait](portrait.ts) maps the
   52 expression channels onto the cage, projects brows onto the deformed
   forehead and fits eyes in the original sockets. These procedural actions
   approximate expression movement; they are not captured facial animation.

For an exact explanation of an individual point, query the source index,
**not** an offset into the combined Gallery mesh:

```ts
import { inspectNative } from "@scenurgy/characters-pack/studio-native";

const inspect = inspectNative({ femininity: 0, asymmetry: 0 });
const { vertex, position, sliders, weights, expressions } = inspect(8014);
// Nose: vertex.groups, vertex.region and overlapping vertex.zones.
// position in metres; sliders = nonzero XYZ travel from min to max,
// other parameters fixed; weights = normalized bone contributions.
// inspect(7956) is on the left eye rim and has an eyeBlinkLeft offset.
```

This optional authoring query computes bindings once. It does not run on
animation frames. A slider changing pigment or an accessory does not appear
as a geometric displacement of the underlying point.

## Scope and tradeoffs

- The [card](gallery.ts) exposes 65 fields including LOD. It retains the
  [body proportions](../body/parameters.ts), stature, muscle and fat, source
  blend, skin, hair and headwear, plus the [face controls](../head/parameters.ts).
  Eye size, spacing, tilt, lid opening/fold, jaw, chin, cheeks, nose width,
  length, tip and bridge, mouth size/position and lip volume move the source
  itself. Iris size and brow thickness affect the fitted inserts.
- Apparel is a close-fitting surface finish, not a simulated garment:
  tank/tee/long sleeves and shorts/trousers with independent colours. No
  outerwear, gloves, footwear, tie, garment fit, beard, moustache, face paint,
  Species blending or third-party wardrobe in this experiment. Use the
  ordinary Human for these. No claim that all clothing, hair styles or
  extreme facial poses are free of intersections.
- Chromium/Babylon HD, 720×405. The second visual pass replaced a stepped
  collar with the actual collar loop and a hard lip paint cut with a feathered
  pigment mask. Hair edges and exposed eye whites remain stylized. Mid/Far
  simplify the shirt edge; use Near for portraits. Counts below are for the
  same male preset, including inserts and hair. Bytes are measured model
  buffers, not JS heap, GPU allocation, download size or mobile performance.

| LOD | Native triangles | Drawn triangles | Drawn vertices | Bytes | Geometry draws |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Near](male.jpg) | 21,160 | 29,134 | 16,055 | 1,809,760 | 10 |
| [Mid](mid.jpg) | 12,600 | 15,375 | 8,243 | 963,598 | 10 |
| [Far](far.jpg) | 5,300 | 6,260 | 3,370 | 427,412 | 10 |

Mid/Far use [precomputed edge collapses](../../../../tools/human-bases/retire.py)
with a surviving source ID at each corner. The test checks all oriented
edges, all preset/LOD builds, facial channel presence and actual Babylon
skin deformation at a walk pose, including duplicate vertices at seams.
Use `npx vitest run tests/unit/human-native.test.ts` from repository root.
