# Theed Palace furnishings

[Props](../README.md) · [Star Wars](../../README.md) · [SDK](../../../../packages/asset-sdk/README.md)

Six **independent prop builders** for the palace. Each has its own published type, worker operation,
Models card, geometry, controls and three editable starting points. No room is needed to construct,
inspect or place a prop. There is no palace-style selector. The pale stone, red segmented cushions,
gold upholstery and dark wood are combinations of low-level controls.

![Throne, high-back chair, council desk, foyer urn, hooded statue and wall sconce](overview.jpg)

Open **Models → Star Wars → Props**. The links below show every control, the three presets, five
orthographic views, and three levels of detail. Counts exclude the Models LOD selector.

| Builder                                      | Placement key     | Controls | Default triangles (near / mid / far) |
| -------------------------------------------- | ----------------- | -------: | -----------------------------------: |
| [Palace throne](throne/README.md)            | `throne`          |       20 |                     1696 / 992 / 640 |
| [High-back chair](high-back-chair/README.md) | `high-back-chair` |       18 |                      956 / 612 / 308 |
| [Council desk](council-desk/README.md)       | `council-desk`    |       17 |                     2096 / 980 / 364 |
| [Foyer urn](urn/README.md)                   | `urn`             |       16 |                      704 / 368 / 200 |
| [Hooded votive](statue/README.md)            | `statue`          |       17 |                     1640 / 736 / 372 |
| [Palace sconce](sconce/README.md)            | `sconce`          |       16 |                     1164 / 476 / 212 |

The visual references are the supplied views of the Main Foyer, Throne Room and Northern Hall.
Room names follow the map author's [Duel of the Fates development notes](https://community.moviebattles.org/threads/the-evolution-of-duel-of-the-fates.4741/).
Geometry is procedural; no map meshes or textures are distributed here. The central capture
marker is not a chair, a desk or part of the floor and is not included in this kit.

## Close inspection

In **Models**, set **LOD → Near**, then vary **Geometry** independently of the
material setting. Eco uses fewer sections. Standard keeps the construction
silhouette and smooths the continuous surfaces. High and Ultra reconstruct
rounded edges, upholstery, flutes and turned mouldings from the current
dimensions. The additional geometry belongs to the original visible parts,
not to new draws. The [profile tools](relief.ts) keep the hard boundaries
between adjoining pieces. No relief is applied to a Mid or Far representation.

This is an opt-in [Gallery projection](../shared/inspection.ts), not a
change to the pinned provider: placed assemblies, saved parameters, support
datums and collision shapes still use the original construction. The selector
does not spend extra polygons on nearby furniture in a palace-wide build.

First preset, Near. Counts are subject triangles, draws and indexed position +
normal + index bytes, not the cost of the review stage or textures.

| Prop            |  Eco | Standard | High | Ultra | Draws | Eco → Ultra bytes |
| --------------- | ---: | -------: | ---: | ----: | ----: | ----------------: |
| Throne          | 1312 |     1696 | 4144 | 11472 |     5 |    80880 → 670224 |
| High-back chair |  636 |      956 | 2892 |  8268 |     4 |    38712 → 475608 |
| Council desk    | 1168 |     2096 | 5036 | 11108 |     3 |    65376 → 607896 |
| Foyer urn       |  368 |      704 | 2168 |  7712 |     2 |    21600 → 429312 |
| Hooded votive   | 1192 |     1640 | 4692 | 13360 |     2 |    72480 → 750864 |
| Palace sconce   |  636 |     1164 | 3852 | 10988 |     4 |    39528 → 621384 |

Each linked prop page shows the Ultra frame. To reproduce both Standard and
Ultra from the same angle with the same HD material, use this [review plan](geometry-review.json)
from the repository root, with a new output directory:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=992 node tools/provider-fixtures/asset-review.mjs review-palace asset-packs/star-wars/props/theed-palace/geometry-review.json
npx vitest run tests/integration/assets/theed-geometry.test.ts
```

The [inspection tests](../../../../tests/integration/assets/theed-geometry.test.ts)
check increasing detail across all 18 presets, visible picks, empty space,
replay, normals, extreme parameters and byte-identical distance fallback.

## Placement

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { placePalaceProp } from "@scenurgy/star-wars-pack/props/theed-palace";

const meshes: GalleryMesh[] = [];
const throne = placePalaceProp(meshes, 0, "throne", {
  id: "audience.seat",
  at: [0, 0, -1.8],
  yaw: 0,
});
const desk = placePalaceProp(
  meshes,
  0,
  "council-desk",
  {
    id: "audience.desk",
    at: [0, 0, 0],
    yaw: 0,
  },
  { cutout: 0.54, vein: false },
);
```

- Use metres, +Y up. At yaw zero, +Z points toward the front of each prop.
  Positive yaw rotates +Z toward +X, in radians. The desk opens toward −Z;
  use the same yaw as the throne. Each instance needs a distinct local ID.
- The required `floor` attachment at the footprint centre uses `star-wars:palace.floorMount` v1.
  Align matching frames within 1 mm. Resolve physical `requiresSupport` contacts on the
  actual base or individual feet, not at an assumed translation from the root.
  The wall light instead has a `wall` attachment at the centre of its backing plate
  (`star-wars:palace.wallMount` v1). Its +Z axis points into the room.
- Meshes are appended only after validation. Their optical slots and parts and the returned
  `mount` ID already have the supplied prefix. `construction` is the unprefixed prop-local SDK
  record; `deckPose` maps it into the assembly. Apply that transform once, not once per parent.
  `contact` is an enclosing twelve-triangle box for conservative assembly clearance. Use
  `construction.colliders` for compound contacts and the indexed surfaces for optics. The
  desk recess remains open in the actual mesh and the standalone compound colliders.
- [Standalone construction](mount.ts) accepts `buildPalaceProp(kind, level, edits)`.
  [Models](gallery.ts) uses the [pinned SDK operation](provider.ts). Both resolve the
  same [profile library](profiles.ts) and [part plan](stock.ts). Each retained surface
  carries its stable owner; repeated pieces such as throne segments and chair feet
  keep separate identities even when submitted in one draw.

## Verification

Run `npx vitest run tests/integration/assets/star-palace-props.test.ts`. The
[integration tests](../../../../tests/integration/assets/star-palace-props.test.ts)
cover registry replay, independent ray picks, the empty desk opening, support planes,
rotated copies, cancellation, invalid assignments and re-signed edits. The preset suite
checks exact mesh bytes against the direct API for 18 presets at all three LODs. A
second deterministic lattice sweep covers 100 assignments per builder, rotating detail.

The plates use actual Models PNG outputs from headless Chromium / SwiftShader, grid off.
Per-builder byte counts cover the submitted position, normal and index buffers, not
renderer overhead or a measured mobile budget. Stepped stone and upholstery use PBR
finishes. Opal emits a visible colour, not a dynamic room light. These are static props,
not animated or destructible characters, working controls or gameplay objectives.
