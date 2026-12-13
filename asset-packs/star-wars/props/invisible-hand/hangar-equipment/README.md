# Invisible Hand · Main Hangar equipment

[Props](../../README.md) · [Star Wars](../../../README.md)

The six builders can be inspected in **Models → Star Wars → Props** or placed
without an enclosing level. They use the supplied Main Hangar views as visual
references: hanging articulated arms, shorter deck fixtures, colour-coded
drums, paired wall reservoirs, circular overhead grilles and trailing cables.
The [ship name](https://www.starwars.com/databank/invisible-hand) is official.
The workshop labels and estimated dimensions describe the generated parts,
not canonical equipment names, measurements or engineering specifications.
No film stills, borrowed geometry or reference textures are included.

| Workshop card and generated pictures                                           | Key                | Controls | Default triangles (near / mid / far) |
| ------------------------------------------------------------------------------ | ------------------ | -------: | -----------------------------------: |
| [Overhead cargo manipulator](manipulator/README.md#overhead-cargo-manipulator) | `ceiling-arm`      |       26 |                   7456 / 3016 / 1248 |
| [Deck maintenance arm](manipulator/README.md#deck-maintenance-arm)             | `ground-arm`       |       26 |                    5068 / 2204 / 920 |
| [Domed utility cylinders](utility-cylinder/README.md)                          | `utility-cylinder` |       32 |                    3552 / 1536 / 588 |
| [Wall-mounted reservoir rack](wall-tanks/README.md)                            | `wall-tanks`       |       20 |                     2644 / 980 / 340 |
| [Suspended ventilation unit](duct-fan/README.md)                               | `duct-fan`         |       19 |                    3144 / 1704 / 532 |
| [Suspended cable harness](cable-harness/README.md)                             | `cable-harness`    |       18 |                     2064 / 852 / 452 |

Three independent example recipes per card. Edit any scalar or component
without switching back to a style name. Use the linked parameter tables for
bounds, optional topology, assumptions, images and measured budgets.

## Placement

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildHangarEquipment,
  placeHangarEquipment,
  planHangarEquipment,
} from "@scenurgy/star-wars-pack/props/invisible-hand/hangar-equipment";

const layout = planHangarEquipment("ceiling-arm", { wrist: -8 });
const loose = buildHangarEquipment("ceiling-arm", 0, { wrist: -8 });
const meshes: GalleryMesh[] = [];
const installed = placeHangarEquipment(
  meshes,
  1,
  "utility-cylinder",
  { id: "store.a", at: [8, 0, -4], yaw: Math.PI / 2 },
  { count: 2, phase: 1, pitch: 1.12, braces: false },
);
```

- Right-handed source frames use X across the fixture, +Y up and +Z forward
  in metres. Positive installation yaw turns +Z toward +X in **radians**.
  The scale control multiplies all authored dimensions, never angles or
  proportions. Nominal support loads scale as volume.
- A local plan validates edits and measures full-detail extents without
  building render buffers. A local build adds just the requested meshes and
  a source-relative Float32 triangle soup from the SDK compound solids.
  Contact is **not** the bounding box and never supplies optical truth.
- Each mount belongs to the source root. For `star-wars:main.crane-seat`
  the local +Z socket axis points up (+Y), opposite a downward rail seat.
  For `star-wars:main.wall-seat` the axis points back (−Z), opposite the
  host wall normal. These two mate at the origin to 0.1 mm. The
  `star-wars:hand.deckMount` convention aligns a horizontal floor station's
  frame within 1 mm, rather than opposing normals. Every repeated drum has
  its own support witness even when the cluster origin is between feet.
- `placeHangarEquipment` stages an occurrence before touching the caller's
  mesh list. Its transformed bounds, contact and draws are in assembly
  coordinates. Its mount IDs and optical owners already carry the prefix;
  construction remains local, without that prefix. Apply `deckPose` to
  the latter only once. A host must still check real host clearance and
  seat compatibility for its chosen settings. These generic builders
  neither search for host surfaces nor assume a particular hangar.
- Turned sections and curved strips are sampled less densely at distance.
  The common stock writer batches by finish while retaining a stable owner
  for every surface range. A hidden fastener remains in the recipe, not
  in the distant view's hit ranges. Substance and colour are separate;
  label emission is optical, not a dynamic lamp or a live panel.

## Verification

Run `npx vitest run tests/integration/assets/main-hangar-equipment.test.ts`
from the repository root. The focused suite compares all 18 recipes across
three LODs against the SDK gallery path, verifies optical ownership and
transfer budgets, checks real support faces, fork clearances, cable and drum
gaps, and exercises a rotated installation plus rejected edits.

These are captures of the actual Models Babylon renderer using the public
gallery operation, not artist mock-ups. Use the linked model routes, first
preset unless specified, studio light at 1.02, 800 × 640, grid, spin and
wireframe off. For a matching perspective, begin with the viewer's fitted
camera, set these optional angles in radians and multiply the fitted radius.
Orthographic frames use the stock front, left, back and right commands.

| Key              | Camera alpha | Camera beta | Radius factor |
| ---------------- | ------------ | ----------- | ------------: |
| ceiling-arm      | 0.837        | π/2 + 0.195 |          0.78 |
| ground-arm       | 0.623        | fitted      |          0.84 |
| utility-cylinder | 1.13         | fitted      |          0.84 |
| wall-tanks       | 1.13         | fitted      |           0.8 |
| duct-fan         | fitted       | π/2 + 0.62  |          0.87 |
| cable-harness    | 1.12         | π/2 + 0.25  |         0.914 |

Default draw counts, referenced parts and bytes are measured from the first
preset at each level. Geometry bytes include positions, normals and indices.
The examples used headless Chromium with software WebGL; these are not mobile
frame-time or memory measurements. No live mechanics or fracture are advertised.
