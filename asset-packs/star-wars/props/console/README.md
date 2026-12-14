# Banked control console

![Control console · Generator lookout · Babylon HD, deck](hd.jpg)

At this angle the banked side panels and the gap between the centre supports are both visible. The small coloured keys are part of the model.

[Reproduce this view and compare LOD costs](../README.md#native-gallery-review).

[Props](../README.md) · [Power hall](../../levels/naboo/theed-palace/power-core/README.md) · [Asset SDK](../../../../packages/asset-sdk/README.md)

Open **Models → Star Wars → Props → Control console**, or `/models.html?model=star-wars%2Fconsole`.
The desk is a static, freestanding prop. A deck, disk or surrounding hall is **not** part of
the model. Switches, indicators and displays are individually pickable geometry, not live controls.

![Four editable console presets rendered in Models](examples.jpg)

Clockwise from upper left: **Generator lookout** (reference layout), **Single station**
(no wings or drum), **Dark switchboard** (straight, worn, unlit), **Port return**
(one deeply swept bank). The [presets](index.ts) only fill in controls. Change any
field afterwards; the provider cannot see a preset name.

## Attach to a deck

The required `deck` attachment on root `console` uses `star-wars:console.deckMount` v1,
identity pose, 1 mm positional tolerance. Put it at the centre of the desired floor datum.
Use coincident frames: +Y is up, +X points to the operator's right when looking at the
panel from +Z. A positive yaw rotates +Z toward +X. No half-turn or height offset is needed.
The deck anchor aligns the assembly. Each shoe also owns a separate, required
`requiresSupport` port on its actual underside. Match those contacts to the pad surface
after composing the parent transforms; the nominal 60 kg static load is shared across the feet.

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { placeConsole } from "@scenurgy/star-wars-pack/props/console";

const meshes: GalleryMesh[] = [];
const station = placeConsole(
  meshes,
  1,
  { id: "upper.port", at: [3, 6, -2], yaw: Math.PI / 2 },
  { right: false, sweep: 36, tilt: 27, blue: 0x34bada },
);
```

[Placement](mount.ts) returns the **desk-local** construction, the prefixed
part-local mount, `deckPose` in assembly space and a 12-triangle `contact`
envelope in assembly space. The envelope reserves clearance, not an optical
surface or the individual physical shapes. Use distinct occurrence IDs per
assembly. Mesh positions and normals are already transformed. For local,
unplaced buffers call `buildConsole(level, overrides)`. For a worker or saved
recipe, use the pinned [provider](provider.ts) `star-wars:makeConsole` →
`star-wars:Console`. It validates sparse assignments before preparation and
rederives the construction before building a restored recipe.

## Controls

[Control metadata](controls.ts) is shared between Models and the SDK. Distances
are metres, controls for angles are degrees, and placement yaw is in radians.

| Control           |    Default | Range / step      | Effect                                                 |
| ----------------- | ---------: | ----------------- | ------------------------------------------------------ |
| `spine`           |       0.64 | 0.52–1.10 / 0.01  | Centre-bank width                                      |
| `wing`            |       0.93 | 0.52–1.34 / 0.01  | Width of each optional return before bending           |
| `sweep`           |         28 | 0–42 / 1          | Inward bend at each bank seam                          |
| `tilt`            |         34 | 15–58 / 1         | Backward recline from vertical                         |
| `fascia`          |       0.58 | 0.40–0.80 / 0.01  | Face length along its inclined surface                 |
| `height`          |       1.01 | 0.82–1.38 / 0.01  | Face centre above deck; posts follow automatically     |
| `depth`           |       0.14 | 0.09–0.22 / 0.01  | Housing thickness normal to the face                   |
| `ledge`           |       0.17 | 0.09–0.28 / 0.01  | Front reach of horizontal sill                         |
| `foot`            |       0.36 | 0.20–0.52 / 0.01  | Floor shoe length                                      |
| `bezel`           |      0.075 | 0.04–0.12 / 0.005 | Inset fraction per edge                                |
| `keyScale`        |       0.76 | 0.55–1 / 0.01     | Keycap fill within each cell                           |
| `columns`, `rows` |       5, 2 | 2–7, 1–4 / 1      | Key matrix on each rack                                |
| `dials`           |          3 | 0–4 / 1           | Knobs per wing                                         |
| `readouts`        |          4 | 0–5 / 1           | Bars per glass inset                                   |
| `toggles`         |          8 | 0–10 / 1          | Keys per wing sill                                     |
| `slots`           |          5 | 0–8 / 1           | Rear louvers per bank                                  |
| `radius`          |       0.12 | 0.08–0.16 / 0.005 | Transverse drum radius                                 |
| `seed`            |        162 | 1–65535 / 1       | Key finishes and bar lengths, indexed by local feature |
| `emission`        |       0.27 | 0–2.5 / 0.01      | Lens self-light, not a scene light                     |
| `wear`, `gloss`   | 0.31, 0.37 | 0–1 / 0.01        | Weathering and lacquer                                 |
| `lod`             |       near | near / mid / far  | Models selection only; SDK requests levels 0, 1 or 2   |

All six switches start **on**: `left` and `right` independently add a wing
with its leg; `drum` adds the banded top housing, `panels` adds the glass and
readouts, `trim` adds inlays, sockets and markers, and `rivets` adds corner bolts.
Palette fields accept packed sRGB integers from `0x000000` to `0xffffff`:
`shell` 0x53627d, `frame` 0x292f3f, `well` 0x313a50, `chrome` 0x98a4b9,
`red` 0xaf271f, `blue` 0x335b9b, `white` 0xb6c9d8, `glass` 0x121d31.
All lenses are backed and optically opaque.

## Geometry and verification

[Layout](design.ts) joins cases and sills on shared bisectors. For horizontal
depth _d_ the cut shifts by _d_ × tan(sweep / 2); the depth includes the
projection of each inclined corner. This avoids daylight gaps when changing
both tilt and sweep. [Stock generation](stock.ts) batches surfaces by finish
while preserving per-part index ranges. Near adds rolled edges, trim and
individual switches. Mid removes tiny hardware and reduces circular spans.
Far keeps the main silhouette, screens and coloured indicator strip. Attachment,
support, collision and part identities are independent of rendering level.

![Operator, rear and both sides; plan and near, mid, far detail in the same perspective](views.jpg)

Models PNG captures from Chromium / SwiftShader with grid disabled. First row:
front, back, left, right. Second row: top, near, mid, far. The default desk
occupies X ±1.272 m, Y 0–1.447 m, Z −0.518 to +0.620 m, rounded outwards.
Its 321 part records include non-rendering parents. There are four shoe contacts,
one deck mount and 16 static box colliders. Smaller trim is not separately solid.

| Preset            | Triangles, near / mid / far | Vertices, near / mid / far | Typed bytes, near / mid / far |
| ----------------- | --------------------------- | -------------------------- | ----------------------------- |
| Generator lookout | 7292 / 2580 / 600           | 16876 / 5580 / 1272        | 448776 / 149400 / 34128       |
| Single station    | 1832 / 624 / 156            | 4180 / 1248 / 312          | 111312 / 33696 / 8424         |
| Port return       | 3684 / 1180 / 288           | 8400 / 2400 / 576          | 223704 / 64680 / 15552        |
| Dark switchboard  | 7920 / 2768 / 528           | 18384 / 6036 / 1128        | 488736 / 161472 / 30240       |

Counts cover positions, normals and 16-bit indices, not renderer overhead.
There are at most eight finish batches. These measurements are not a mobile
frame-time claim. Run the [integration checks](../../../../tests/integration/assets/star-console.test.ts)
with `npx vitest run tests/integration/assets/star-console.test.ts` for registry
replay, budget and cancellation handling, physical and optical probes, placement,
twelve preset/LOD builds, extreme assignments and 100 mixed seam checks.
