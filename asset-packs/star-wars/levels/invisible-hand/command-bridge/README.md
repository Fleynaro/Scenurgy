# Invisible Hand · Command Bridge Shell

[Ship interiors](../README.md) · [Fitted bridge](scene/README.md) · [Pressure visor](visor/README.md) · [Aft bulkhead](bulkhead/README.md) · [Public API](index.ts) · [Tests](../../../../../tests/unit/star-wars-command-bridge.test.ts)

This is the forward command bridge, **not** [General’s Quarters](../generals-quarters/README.md). The shell owns the pressure glazing, roof, structural deck, visible floor plates, light guides, aft service yokes and crew aperture. The [assembled version](scene/README.md) owns station placement, chairs, terminals and the optional [transfer corridor](../transfer-corridors/README.md).

![Clockwise from upper left: open bridge facing the bow, sealed watch facing aft, deeper blue-lit survey bridge, and a roof-off inspection](presets.jpg)

Open **Models → Star Wars → Levels → Invisible Hand · Command Bridge Shell** or `/models.html?model=star-wars%2Finvisible-hand-bridge-shell`. Read the sheet in row order: **Forward bridge**, **Closed watch**, **Inspection**, **Deep survey**. Each is just an editable parameter bundle. The flared waist, clipped bow, divided glazing, green deck strips, diagonal buttresses and round door follow the five supplied images. See also Lucasfilm's [film excerpt](https://www.starwars.com/video/grievous-meets-anakin) and [set construction gallery](https://www.starwars.com/revenge-of-the-sith-behind-the-scenes). The dimensions and internal mechanisms are artistic estimates, not canonical engineering measurements. No film pixels or game meshes are used as geometry or texture.

## Build and connect

```ts
import {
  buildCommandBridge,
  buildBridgeShellPart,
  checkBridgeCartridge,
  bridgeMount,
  verifyCommandBridge,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";

const room = await buildCommandBridge(1, { width: 26, profile: "arch", doorHeight: 3.7 });
if (!room.door) throw Error("An open crew route is required");
const sweep = await buildTransferCorridor(
  2,
  { length: 8.4, endProfile: "round" },
  room.door.socket,
);
matchPassageEndpoint(room.door.socket, sweep.run);
const bracket = bridgeMount(room.plan, "ceiling.one", -2, 1.25, true);
const alternative = await buildBridgeShellPart("visor", 0, { ...room.c, forward: 5 });
checkBridgeCartridge(room.plan, alternative); // replacement, never overlay two visors
await verifyCommandBridge(room);
```

1. [The planner](plan.ts) validates sparse choices before allocating a mesh. Metres, right-handed, X across the ship, +Y up, +Z forward, origin at deck centre. The hexagonal deck footprint clips the two forward corners. The visor shares every station with the deck, roof and back wall. Independent modules retain these coordinates rather than centring themselves on their own bounds.
2. The **open** default exports a real `levels:Passage` in `room.door` at (0, 0, −depth/2), yaw −π/2, using the [native Levels contract](../../../../levels/plan/connection.ts). Use a real adapter for mismatched sections. `sealed: true` adds a solid static iris and removes the port: the remaining `plan.socket` is only the profile used to fabricate the cap. The shell itself does not create a route beyond the wall.
3. `checkBridgeCartridge` compares the shared break geometry and the **opposed** plug at the real forward sill or lintel, contract/version, clocking and at most 0.1 mm separation. Rebuild the host with the chosen stock; checking compatibility does not mutate it. A different colour, pane division or lock count can fit. A differently flared rim at the same origin cannot.
4. [The plates](planes.ts) carry the whole interior at Y=0 and at `roofMountY = height − 0.36`. `bridgeWalkableSpan(plan,z)` returns the conservative **full width** left after reserving the sill, oblique jambs and aft machinery. `bridgeMount(plan,id,x,z,above)` offers a +Y `star-wars:hand.deckMount` or a −Y `star-wars:bridgeFit.ceilingMount`, both v1. This only attests a point, not load capacity or the clearance of a whole desk. The assembler checks each footprint and fitted point.
5. [The yard](stock.ts) sizes then fills material batches, with an explicit part, parent, pose, slot, substance and optical response per visible occurrence. For example a pick distinguishes `bridge.glass.2.bay.1.lower` from its metal bar and each small status tick. The light-conducting slats remain opaque to vision. Glass is optically transmissive **and** physically solid. Labels follow stable fabrication addresses, not material or draw order.

## Parameter reference

[controls.ts](controls.ts) is the canonical schema. The 54 independent controls below use inclusive bounds; counts are integral and colours are packed RGB. The positional LOD argument takes precedence over a value copied from a Models preset. The visor and bulkhead cards expose only their relevant subset. The planner rejects a roof with insufficient clearance, an opening that consumes either equipment shoulder, or bars too wide for their glazing pitch. Unknown fields, off-grid numbers and nonfinite values are errors, never silent clamps.

| Group    | Control       | Range; step                         | Default  | Effect                                                                        |
| -------- | ------------- | ----------------------------------- | -------- | ----------------------------------------------------------------------------- |
| Hull     | `width`       | 18–38; 0.25                         | 24       | Beam at deck (m)                                                              |
| Hull     | `depth`       | 14–30; 0.25                         | 18       | Deck length (m)                                                               |
| Hull     | `height`      | 4.6–8; 0.05                         | 5.4      | Crown elevation (m)                                                           |
| Hull     | `nose`        | 0.52–0.82; 0.01                     | 0.61     | Bow / beam                                                                    |
| Hull     | `shoulder`    | 0.16–0.33; 0.005                    | 0.215    | Shoulder Z / length                                                           |
| Visor    | `flaring`     | 0.04–0.2; 0.005                     | 0.14     | Window belt flare                                                             |
| Visor    | `taper`       | 0.015–0.15; 0.005                   | 0.065    | Brow contraction                                                              |
| Visor    | `belt`        | 0.34–0.64; 0.005                    | 0.49     | Belt elevation fraction                                                       |
| Visor    | `sill`        | 0.12–0.84; 0.01                     | 0.35     | Lower sill (m)                                                                |
| Visor    | `rail`        | 0.1–0.36; 0.005                     | 0.29     | Belt section (m)                                                              |
| Visor    | `mullion`     | 0.13–0.48; 0.005                    | 0.305    | Rake bars (m)                                                                 |
| Visor    | `forward`     | 1–6; 1                              | 3        | Front bays                                                                    |
| Visor    | `corners`     | 1–4; 1                              | 1        | Oblique bays per side                                                         |
| Visor    | `sides`       | 1–6; 1                              | 3        | Beam bays per side                                                            |
| Visor    | `ticks`       | 0–18; 1                             | 9        | Status marks per bar                                                          |
| Passage  | `doorWidth`   | 2.35–5.45; 0.05                     | 3.5      | Finished width (m)                                                            |
| Passage  | `doorHeight`  | 2.4–5.5; 0.05                       | 3.3      | Finished height (m)                                                           |
| Passage  | `jamb`        | 0.06–0.38; 0.01                     | 0.27     | Reveal (m)                                                                    |
| Passage  | `surround`    | 0.18–0.84; 0.01                     | 0.49     | Collar width (m)                                                              |
| Passage  | `locks`       | 3–14; 1                             | 8        | Lock segments per cheek                                                       |
| Services | `pylon`       | 0.13–0.52; 0.01                     | 0.31     | Raking pylon thickness (m)                                                    |
| Services | `pierDepth`   | 0.35–1.4; 0.01                      | 1.07     | Aft pylon projection (m)                                                      |
| Services | `conduits`    | 0–6; 1                              | 3        | Service runs per side                                                         |
| Services | `vents`       | 2–16; 1                             | 6        | Slots per fitting                                                             |
| Deck     | `panels`      | 4–16; 1                             | 10       | Fore–aft deck plate rows                                                      |
| Deck     | `across`      | 4–18; 1                             | 12       | Deck plate columns                                                            |
| Deck     | `grillePairs` | 0–3; 1                              | 2        | Pairs of guide lanes                                                          |
| Deck     | `tracks`      | 2–16; 1                             | 7        | Grilles per lane                                                              |
| Deck     | `slats`       | 4–24; 1                             | 13       | Slots per grille                                                              |
| Deck     | `aisle`       | 0.065–0.17; 0.005                   | 0.085    | Inner track offset / beam                                                     |
| Overhead | `ribWidth`    | 0.095–0.4; 0.005                    | 0.235    | Ceiling beams (m)                                                             |
| Overhead | `boss`        | 0.28–1.25; 0.01                     | 0.92     | Radial crown radius (m)                                                       |
| Overhead | `roofLines`   | 1–6; 1                              | 3        | Interior ceiling seams                                                        |
| Overhead | `lamps`       | 0–10; 1                             | 4        | Spine lamps per half                                                          |
| Finish   | `paint`       | 0–0xffffff; 1                       | 0x858e90 | Enamel                                                                        |
| Finish   | `iron`        | 0–0xffffff; 1                       | 0x495562 | Window frames                                                                 |
| Finish   | `lightMetal`  | 0–0xffffff; 1                       | 0xa0acb2 | Bare edges                                                                    |
| Finish   | `paving`      | 0–0xffffff; 1                       | 0x858388 | Deck plating                                                                  |
| Finish   | `cap`         | 0–0xffffff; 1                       | 0x3f454a | Ceiling                                                                       |
| Finish   | `guide`       | 0–0xffffff; 1                       | 0x8feb58 | Guide lenses                                                                  |
| Finish   | `light`       | 0–0xffffff; 1                       | 0xf2faff | Pylon lenses                                                                  |
| Finish   | `signal`      | 0–0xffffff; 1                       | 0xffb856 | Status lenses                                                                 |
| Finish   | `tint`        | 0–0xffffff; 1                       | 0x4f6589 | Glazing tint                                                                  |
| Finish   | `opacity`     | 0.02–0.74; 0.005                    | 0.095    | Glass opacity                                                                 |
| Finish   | `glow`        | 0–3; 0.01                           | 1.24     | Lamp gain                                                                     |
| Finish   | `bounce`      | 0–0.6; 0.01                         | 0.24     | Ambient fill                                                                  |
| Finish   | `wear`        | 0–1; 0.01                           | 0.39     | Panel grain                                                                   |
| Finish   | `roughness`   | 0.18–0.88; 0.01                     | 0.53     | Paint roughness                                                               |
| Finish   | `seed`        | 0–65535; 1                          | 681      | Surface seed                                                                  |
| Inspect  | `lod`         | 0–2; 1                              | 0        | Detail                                                                        |
| Passage  | `profile`     | square, chamfer, arch, round, vault | chamfer  | Shape of the actual finished opening                                          |
| Passage  | `sealed`      | boolean                             | false    | Installs pressure backing and locks; no open port                             |
| Inspect  | `cutaway`     | boolean                             | false    | Hides roof and visor surface ranges only in the projected shell               |
| Inspect  | `spaceView`   | boolean                             | true     | Camera-relative Models sky, suppressed in cutaway and excluded from SDK stock |

PBR finishes use explicit metallic, roughness and lens emission, not a point light per switch. `bounce` is a pigment-relative ambient approximation. `seed` changes both the shared grain field and dark plate pattern; `wear: 0` removes the swatch. The inert pressure shell has no fracture animation. Its collision stream contains the structural skins, pressure bars, load-bearing plates, yokes, jamb and closed backing, not each slat, latch or millimetre of decorative relief.

## Cost and evidence

The complete shell is built only for the requested detail. LOD0 draws individual guide blades, clips, fasteners, conduit ends and a shared 128² swatch. LOD1 groups blades, removes minor fittings and uses 64² grain. LOD2 substitutes continuous optical guide strokes, coarse plating and a reduced iris with no texture. The supported topology, physical collision digest and passage survive all levels. `bridgeShellSurvey` remaps visible indices and ranges without editing `complete`, its registered slots or contacts.

| LOD | Triangles | Vertices | Draws | Mesh bytes | Parts | Slots | Construction JSON bytes |
| --- | --------: | -------: | ----: | ---------: | ----: | ----: | ----------------------: |
| 0   |     7,916 |   15,878 |    12 |    589,064 | 1,485 | 1,455 |                 643,081 |
| 1   |     3,288 |    6,622 |    12 |    237,456 |   656 |   626 |                 265,116 |
| 2   |     1,556 |    3,142 |    12 |     84,744 |   277 |   247 |                 106,285 |

Measured default intact room, 922 contact triangles at each level. Mesh bytes count positions, normals, indices, UVs and shared pixel storage once, excluding the optional preview sky, physical data and driver overhead. JSON is UTF-8 serialized construction size, not heap usage. The one-resident guard is 65,000 triangles, 16 draws, 12 MiB and 16,000 combined part, slot and attachment records. The all-high sealed envelope measured 29,932 triangles at near. Preparation scales with generated faces and texture pixels; no Babylon state, cross-frame work, entity spawning or autonomous World mutation occurs here.

Run `npx vitest run tests/unit/star-wars-command-bridge.test.ts` for independent optical/contact ray tests, all five open/closed sections, a fitted transfer, cartridge substitution, actual SDK audits, invalid choices, deterministic geometry, cutaway and all card × LOD combinations. The headless probes include a deep clipped bow and an all-high width/height/flare combination not present in the gallery. They also reject a mismatched stock profile, a displaced plug and a pinched corner. A compatible corridor can consume the same interface without another room-specific branch.

All images here and in the component folders are actual Babylon.js WebGL2 renders from the client Models viewer in Chromium/SwiftShader, seed 681, 1440 × 810, studio intensity 1, no grid. The cards use the same `createViewer` and the shared panoramic sky for bow-facing interior shots. The sheet uses eye → target and vertical FOV in radians:

- Forward: (2.1, 2.35, −6.8) → (−2.8, 2.15, 6), 0.90.
- Closed: (2.7, 2.15, 5.5) → (−1.1, 2.7, −8.3), 0.92; preview sky off.
- Inspection: (15.6, 18.2, 18.7) → (0, 1, −1.2), 0.93.
- Survey: (0.47, 2.45, −6.8) → (0.15, 2.47, 8), 0.95.

Inspected matched LOD views of the three builders separately. No phone timing, dynamic lighting, gameplay traversal, save/replay or autonomous scene-generation claims follow from these captures.
