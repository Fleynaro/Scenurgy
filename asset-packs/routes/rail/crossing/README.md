# Level crossings

[Routes](../../README.md) · [Rail](../README.md) · [Roads](../../roadway/README.md) · [Walking surfaces](../../pedestrian/README.md) · [Route frames](../../core/README.md)

A level crossing joins a **real road with optional sidewalks** or a **standalone path** to a straight rail module. The two approaches stop at opposite ballast toes. The panels between them leave four physical recesses around the two continuous running heads. No road, contact box or paint layer extends across the openings. A positive `infill` on an ordinary railway is a separate boarded detail; it does not perform this connection.

![Town street and towpath above; yard transfer and freight avenue below](landings.jpg)

Actual Models output, in preset order. Run `npm run dev`, open [Routes → Rail, road & path crossing](http://localhost:5173/models.html?model=routes%2Flevel-crossing), choose **Day**, hide the grid and use **Save PNG** in perspective. The sheet uses the centre 682 × 402 px, offset 10 px down, of each 975 × 852 canvas at a 1336 × 920 viewport. The local Chromium/SwiftShader inspection also covered front, left, right and back views and the same Town camera at LOD 1 and 2. These are isolated assets without ground, terrain, traffic or a World mutation.

## Compose and place

```ts
import { buildLevelCrossing, verifyLevelCrossing } from "@scenurgy/routes-pack/rail/crossing";

const asset = await buildLevelCrossing({
  placement: { origin: [41, 5, -37], heading: -39.2 },
  rail: { length: 18.9, gauge: 1.1, seed: 58791, lod: 0 },
  station: 9.27,
  lengths: [9.11, 10.22],
  panel: "steel",
  approach: {
    kind: "road",
    section: {
      lanes: 2,
      laneWidth: 3.3,
      walkLeft: 1.8,
      walkRight: 0.6,
      curb: 0,
    },
  },
});
const { edgeGap, railError } = verifyLevelCrossing(asset.members, asset.survey);
```

To make an isolated stone path instead, replace the approach with `{ kind: "walk", section: { width: 2.39, stock: "stone", bond: 0.37, lift: 9, missing: 0.33 } }`. A caller can supply an `AbortSignal` as the second argument. The builder returns only after all four [SDK](../../../../packages/asset-sdk/README.md) products and their measured joints have passed. The caller owns their buffers.

- [Input contract](assembly.ts): `placement` is the rail-start centre at tread height in local metres, each axis within ±256. Default origin is [0,0,0], heading 0° follows +Z; positive turns towards +X. The crossing direction follows local +X (west to east), not geographic east. With +Y up, the right of a road travelling along +X lies towards −Z. Thus asymmetric sidewalks change the occupied longitudinal interval without shifting the running lane.
- `station` measures from rail start, default halfway. Leave ≥0.5 m clear at both rail ends **after** accounting for both sidewalks. Cover at least two full sleepers at the selected pitch. `lengths` are the two distances **outwards from the toes**, defaults [8,8] m, accepted range 2–60 m each (centimetre steps on paths). `panel` chooses timber (default), rubber or steel substance; colour and wear remain independent.
- `rail` accepts sparse [track controls](../parameters.ts). Use a straight level line with no bank, bridge or competing insert. Gauge measures inside faces. Each flange opening must clear the lateral projection of the foot beyond the head by at least 1 mm. Sleeper pitch is fitted to a whole number of bays. The insert sits at rail-top level with its underside at bearer height. Optional bolts, marker lamps, tufts and loose stone are masked in the reserved interval and one adjacent bay. The exposing track ends still accept ordinary curved or graded extensions.
- `approach.kind` defaults to `road`: [section settings](../../roadway/section.ts) apply to both arms. The adapter defaults to flush curbs rather than the standalone road's raised ones. A nonzero curb with a sidewalk needs a separate ramp before this module. For `walk` the [path controls](../../pedestrian/controls.ts) default to a 2.4 m wide, physically straight path with no edge strips. Request matching entrance and exit widths without stairs, turn, grade, curbs or shoulders; length and LOD come from the assembly, not the path section. Ordinary approach materials, joints, damage and paving detail still come from their own builders.
- The [Gallery parameter reference](index.ts) lists all scalar limits, steps, defaults, units and groups; its two selectors are transverse construction and panel substance. Gallery values are a complete editable assignment distinct from sparse API defaults. `position` is a length fraction, `left` / `right` are sidewalk widths, `margin` is the road shoulder, `paths` is path width. `plank` sets grip spacing, `boardColor` the main panels, `tieColor` the sidewalk panels and sleepers. A preset supplies values, never a branch of the geometry algorithm.

## Evidence and limits

The [assembler](assembly.ts) preserves the separate recipes of `through`, `deck`, `west` and `east`. Exterior rail and supporting deck sockets retain their addresses. Outer approaches are prefixed, e.g. `west.start`, `east.end.left` when present. The Gallery prefixes member part and slot addresses, so a picked west lane cannot alias an east lane. The contact stream is independent of optical finishes. Panels and each retained grip have distinct surface slots; grip strips are optical only.

The [survey](survey.ts) checks profile mates, searches actual tread and bed edges, unions the projected top edges on each joint, and integrates the upward areas of both heads and the cut insert. It clips **each indexed and contact triangle** to the protected interval down to one fifth of rail height: at 160 mm height, the verified open depth is 32 mm. This is a conservative constant-head region, not a claim about deeper web clearance. The shared 0.1 mm tolerance allows for packed local coordinates. [Focused tests](../../../../tests/unit/assets/routes-rail.test.ts) independently pick all four grooves, hide a solid box under the panel whose corners lie outside the openings, remove an internal tread while retaining valid sockets and test rotated asymmetry, incompatible profiles, cancellation and budgets. Run `npm exec vitest run tests/unit/assets/routes-rail.test.ts`.

LOD 0 includes grip detail, resolved rail stock, fasteners and paving. LOD 1 thins the grips, simplifies rail profiles and paving. LOD 2 removes all grips but retains the openings, heads, panel boundaries and attachment frames. Each level builds only its own geometry; contact digests are unchanged for the tested variants. The [core limits](../../core/skin.ts) apply **also to the sum** of all four residents. Exceeding them fails without silently changing LOD. Split long detailed approaches at their external sockets.

| Gallery example | Triangles near / mid / far | Geometry bytes near / mid / far | Draws near / mid / far |
| --------------- | -------------------------- | ------------------------------- | ---------------------- |
| Town crossing   | 8,210 / 1,675 / 630        | 640,380 / 130,650 / 49,140      | 33 / 24 / 19           |
| Towpath         | 15,336 / 2,353 / 670       | 1,196,208 / 183,534 / 52,260    | 22 / 19 / 12           |
| Yard transfer   | 5,812 / 875 / 348          | 453,336 / 68,250 / 27,144       | 20 / 15 / 12           |
| Freight avenue  | 7,776 / 2,525 / 1,112      | 606,528 / 196,950 / 86,736      | 34 / 25 / 20           |

Geometry bytes count positions, normals and indices, not contact data, semantic ranges or total heap. The highest measured surface-range count here was 641. These CPU measurements do **not** establish mobile GPU performance. This is a static **perpendicular, single-track** adapter, not a skew or multi-track crossing, a grade separator, wheel/suspension model, train interlocking, navigation proof or structural certification.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../../previews/hd/README.md).

**Rail, road & path crossing · Town crossing**

![Rail, road & path crossing, Town crossing, rendered in the asset inspector](../../previews/hd/level-crossing.jpg)
