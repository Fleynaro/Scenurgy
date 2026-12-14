# Theed Palace Power Core

[Palace](../README.md) · [Star Wars levels](../../../README.md) · [Walkway](../../../walkway/README.md) · [Control console](../../../../props/console/README.md) · [Levels](../../../../../levels/README.md)

This room adapts the supplied chamber and entrance views. The name follows
[Lucasfilm's description of the Theed Palace power core](https://www.starwars.com/video/duel-into-the-core-video-the-phantom-menace-starwars.com).
It is one open well in the larger generator facility. The rose shafts are luminous,
transmissive visual effects, not solid posts, hazards or horizontal security gates.

![Theed Palace Power Core: annular galleries above the main bridge](hall.jpg)

![View from inside the attached Levels sweep, toward the opposing mouth](passage.jpg)

## Babylon HD inspection

![Plasma gallery from the upper ring](../../../review/theed-power-core.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Place a room, attach a corridor

The public entry is [index.ts](index.ts). Dimensions are artistic estimates in
metres, not surveyed dimensions. The chamber is centred on the bridge datum
`[0,0,0]`, Y up, with the stone entrance at −Z. Its 16 planes have apothem
`radius`. Native Levels planning reserves a box of width and depth `2*radius`
at Y=0. Reserve the volume down to `-depth` separately when placing other floors.
The room carries **two real cutouts**, not solid wall quads with a door texture.

```ts
import { buildModule } from "@scenurgy/levels-pack";
import {
  buildPowerHall,
  matchHallMouth,
  verifyPowerHall,
} from "@scenurgy/star-wars-pack/levels/theed-power-core";

const hall = await buildPowerHall(1, {
  approach: false,
  departure: false, // leave both sockets available
  portalWidth: 3.9,
  portalHeight: 3.2,
  endProfile: "arch",
  outerWidth: 3.1,
  bend: -17,
});
const entry = hall.plan.spans.find(({ socket }) => socket.via === "entry");
if (!entry) throw new Error("Missing mouth");
matchHallMouth(entry.socket, entry.run);
const passage = await buildModule(entry.run, hall.plan.c.seed, 1);
// hall.complete and passage.mesh already share a frame. Use each once.
// An optional whole-assembly SDK audit uses the intact, not the clipped, geometry:
await verifyPowerHall(hall.construction, hall.complete, 1, hall.plan.c);
```

- [plan.ts](plan.ts) exports `planPowerHall` and the editable native
  `hallIntent`. Its two outer cells are alignment anchors, not furnished
  rooms. Do not also emit the placeholder hall cell: its floor would cap the pit.
- The near section of a corridor must be square, with matching centre, bearing,
  width and height. `matchHallMouth(socket, run)` returns the matching end
  (0 or 1) or throws. A separately authored incoming run works too. To meet a
  different section, use the normal Levels taper to an independent far profile.
  The two room-side `ports` use the SDK `levels:Passage` contract. The sweep
  port faces the opposite way. The approach and departure toggles add actual
  Levels mesh, metadata and contact, not just preview labels.
- [decks.ts](decks.ts) asks the independent walkway builder for a through
  span, closed ring/link circuits and operator pads. `bridgePorts` meet the two
  split `landings`; `deckJoins` records both measured faces of every clipped
  annulus/arc seam. Each tier is a continuous walkable loop. The loops do not
  imply ladders or lifts between levels. Cross-slot fitting uses the actual cut
  section and opposed outward +X normals, not just a coincident centre.
- `consoleMounts` remain available with `desks: false`. Their platform
  frames are hall-aligned, +Y up and pose-local +Z toward the operator.
  Installed desks use the console provider's own root, parts and slots.
  `bearings` are the corresponding pad-side load points after composing each
  shoe's parent transforms and checking it against the inscribed tread.
  Removing both balconies removes those targets as well.

## Independent controls

[controls.ts](controls.ts) is the canonical range, increment, default and
preset table. The first Models preset removes the viewing side and roof for
inspection; the direct builder defaults to an intact room. The preset name
never enters geometry.

| Group           | Controls and effect                                                                                                                                                                                                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Shell           | `radius` 21–26 (25), `height` 10–20 (16), `depth` 18–44 (27) m. `subdivisions` 1–4 panel bays per facet, `stacks` 0/2/4 cooling drums, `rackPitch` 1.5–4 m strap pitch, `litFraction` 0–1, `seed` 0–65535 for lamp occupancy and glints.                                                             |
| Optical columns | `shaftCount` 4–12 even, `orbit` 0.50–0.63 of wall apothem, `beamRadius` 0.30–1.25 m, `opacity` 0.05–0.95, `glow` 0.25–3, `filaments` 0–32, `beams` on/off. The half-bay phase leaves the bridge axis clear.                                                                                          |
| Suspended walks | `upperTiers` 0–2, `lowerTiers` 0–4, `spacing` 3.5–6 m. `ringRadius` 1.6–3.2 m is the centreline, `ringWidth` 1–2.2, `linkWidth` 0.8–2.2, `bridgeWidth` 1.4–3.6 m. `consoles` adds balconies, `desks` populates them; `deskOffset` 0–1.05 m, `deskAngle` −25° to 25° independently position the pair. |
| Openings        | `portalWidth` 2.6–5.4, `portalHeight` 2.8–5 m. `corridorLength` 6–22 m, `bend` −45° to 45°, `outerWidth` 2.6–6 m, `endProfile` from Levels. `approach` and `departure` independently install the sweeps.                                                                                             |
| Finish          | `wallColor`, `stoneColor`, `deckColor`, `lightColor`, `gridColor`, `beamColor` are packed sRGB `0xRRGGBB`. [surface.ts](surface.ts) separates metallicity, roughness, opacity, weathering and emission.                                                                                              |
| Inspection      | `lod` 0/1/2, `cutaway` draw mask. Neither removes collision. The `complete` output always retains the intact representation.                                                                                                                                                                         |

Geometry refuses intersecting annuli, undersized shaft apertures, impossible
floor clearances and invalid inputs instead of silently resizing a hard request.
Editable alternatives include **Through the gates** (two curved approaches),
**Ice column exchange** (six axes, four cooler galleries) and **Silent lower
galleries** (ten axes, no shafts, consoles or automatic passages).

## Verification and reproduction

Open `/models.html?model=star-wars%2Ftheed-power-core` via `npm run dev`.
The pictures use the actual Scenurgy Models renderer in headless Chromium
(WebGL2, SwiftShader), studio light, no grid, 1440 × 810, first preset with
`cutaway: false`, LOD0, seed 40. Interior camera tuples are
`[eye XYZ] → [target XYZ]`, followed by vertical field of view in radians:

- Gallery: `[19.7,8,11.5] → [-5,-0.4,-7]`, 0.84.
- Entry: `[0,2.77,-28] → [0,2.1,12]`, 0.66.

[perimeter.ts](perimeter.ts) emits the wall bays, soffits and caps without
a closing face inside either opening. [light-columns.ts](light-columns.ts)
uses independently sortable optical skins. Medium detail thins vanes, lamp
rows and glints; far detail drops these finer patches and simplifies deck
fascias, stripe banks and lens tessellation. Only the requested level is built.
[identity.ts](identity.ts) binds addressed features to semantic vocabulary;
[assembly.ts](assembly.ts) connects their surface ranges, slots, poses and
optics to the resident SDK construction. Contact is a separate static triangle
soup with an SHA-256 digest. Desk envelopes are conservative; optics follow
their actual surfaces. This is a level composition API, **not** a saved World
or a monolithic worker recipe.

| Intact defaults | Vertices | Triangles | Mesh buffer bytes | Parts / slots |
| --------------- | -------: | --------: | ----------------: | ------------: |
| Near            |  194,152 |    92,052 |         5,211,960 | 5,678 / 5,761 |
| Medium          |  106,960 |    51,408 |         2,875,488 | 4,441 / 4,364 |
| Far             |   45,756 |    21,920 |         1,229,664 | 3,516 / 3,439 |

All three retained the same 4,830 structural triangles. Assembly limits:
390,000 triangles, 32 MiB mesh buffers, 65,536 semantic records. This is
desktop evidence, not a mobile frame-time or global streaming claim.

Run the [hall checks](../../../../../../tests/integration/assets/star-wars-power-hall.test.ts)
and [reverse corridor fixture](../../../../../../tests/integration/assets/star-wars-levels-join.test.ts):

```sh
npx vitest run tests/integration/assets/star-wars-power-hall.test.ts tests/integration/assets/star-wars-levels-join.test.ts
```
