# Invisible Hand · observation deck props

[Props](../README.md) · [Star Wars](../../README.md) · [SDK](../../../../packages/asset-sdk/README.md)

Four independent procedural builders. Each has its own Models card, installed worker operation,
signed construction record, floor mount and three editable presets. The props do not require a
particular room. No dais, deck lights, columns, scenery or actors are baked into them.

![Tactical table, wing console, observation seat and beacon stand](overview.jpg)

**Models → Star Wars → Props**. Select a shape below for its complete parameter reference, preset
gallery, orthographic views and three levels of detail. Counts exclude the Models LOD selector.

| Builder                                        | Placement key      | Controls | Default triangles (near / mid / far) |
| ---------------------------------------------- | ------------------ | -------: | -----------------------------------: |
| [Tactical table](tactical-table/README.md)     | `tactical-table`   |       31 |                    8264 / 2936 / 884 |
| [Observation seat](observation-seat/README.md) | `observation-seat` |       25 |                      980 / 720 / 420 |
| [Observation beacon](beacon-stand/README.md)   | `beacon-stand`     |       24 |                    2580 / 1332 / 496 |
| [Wing console](wing-console/README.md)         | `wing-console`     |       25 |                    3340 / 1436 / 448 |

## Reference and scale

The [ship name](https://www.starwars.com/databank/invisible-hand) and
[general's quarters](https://www.starwars.com/films/star-wars-episode-3-revenge-of-the-sith-story-gallery)
follow the official Episode III reference; the
[observation deck description](https://www.starwars.com/databank/obi-wan-kenobi)
places the chair in that space. The object names are descriptive, not canon designations.
Proportions were estimated from the supplied deck views. The following dimensions are measured
from the default generated shapes, not claims about a film set. No external geometry or textures
are distributed here.

| Object                     | X width (m) | Y height (m) | Z interval (m) | Floor contacts |
| -------------------------- | ----------: | -----------: | -------------: | -------------: |
| Tactical table, both seats |       4.063 |        1.320 | −1.745 … 1.745 |              3 |
| Observation seat           |       1.417 |        1.900 | −0.720 … 0.630 |              1 |
| Beacon stand               |       1.117 |        4.446 | −0.323 … 0.470 |              3 |
| Wing console               |       1.833 |        1.270 | −0.531 … 0.419 |              1 |

## Placement

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { placeHandProp } from "@scenurgy/star-wars-pack/props/invisible-hand";

const meshes: GalleryMesh[] = [];
const table = placeHandProp(
  meshes,
  0,
  "tactical-table",
  {
    id: "pit.table",
    at: [0, 0, 0],
    yaw: 0,
  },
  { rightSeat: false, panels: 4 },
);

for (const side of [-1, 1]) {
  placeHandProp(meshes, 0, "beacon-stand", {
    id: side < 0 ? "window.left" : "window.right",
    at: [side * 2.3, 0, 8],
    yaw: Math.PI,
  });
}
```

- All attachments use a finished-deck frame in metres: +Y up, +Z forward, positive yaw in
  radians turns +Z toward +X. The table spine runs along Z. A chair occupant faces +Z.
  For a wing console, +Z points toward the standing operator. Lamps face +Z.
- Match the required `deck` attachment to `star-wars:hand.deckMount` v1 in the same frame
  within 1 mm. Resolve the actual load-bearing `requiresSupport` contacts separately. Loads
  are nominal static estimates. The builder does not simulate a moving mount.
- `buildHandProp(kind, lod, edits)` returns independent local meshes, measured bounds,
  mount and SDK construction. `placeHandProp` validates and appends transformed meshes.
  Mesh parts, surface slots and returned mount already have the supplied occurrence prefix.
  Its `construction` stays local and unprefixed; apply `deckPose` once when composing.
  `contact` is a conservative enclosing box as 12 triangles. Use the compound solid
  proxies for individual contacts and the optical triangles for visible surfaces.
- Length controls scale normalized drawing coordinates. The actual envelope follows the
  enabled parts. Recheck clearances after editing; a placement does not stretch to fit.
  The [shared stock writer](../shared/stock.ts) measures the physical envelope independently
  of omitted trim. Profile sampling and decoration density decrease with detail; ports and
  structural collision proxies remain fixed. The [instrument surfaces](instruments.ts) belong
  to individual bays, and repeated optics retain separate IDs even within a shared draw.

## Verification

Run `npx vitest run tests/integration/assets/star-hand-props.test.ts tests/integration/assets/star-palace-props.test.ts`.
The [prop suite](../../../../tests/integration/assets/star-hand-props.test.ts) checks replay, actual
optical picks and landing shoes, occlusion gaps, instance prefixes, seat and lamp omission,
stale work, modified mounts and geometry budgets. It compares direct and SDK geometry for 12
presets plus the two range endpoints per object at all LODs (60 builds); an additional
deterministic sweep rotates through the available detail levels.

Images come from the native Models viewer in Chromium using SwiftShader, grid off. The
plates compare the default, independent parameter variations, front, rear, both sides, top
and near/mid/far perspectives. The numbers are indexed geometry costs, not GPU timings or
mobile throughput. The displays and lamps are static emissive PBR surfaces. They are not
operable equipment, a real-time light system or gameplay controls.

- [Command bridge fittings](command-bridge-fittings/README.md): separate configurable console banks, terminals, crew chairs, suspended displays and command chair.

- [Escape pod hatches and interiors](escape-pod-hatch/README.md): separately configurable fittings for the round boarding bays.

- [Broadside deck scenery](broadside-deck/README.md): independent static display, overhead light spine and storage modules.
