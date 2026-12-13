# Invisible Hand · Main Hangar Shell

[Ship interiors](../README.md) · [Dressed hangar](../main-hangar-scene/README.md) · [Flight deck](../main-hangar-deck/README.md) · [Public API](index.ts) · [Geometry tests](../../../../../tests/unit/star-wars-main-hangar.test.ts)

![Looking across the flight deck towards the open, blue-edged mouth](open.jpg)

Open **Models → Star Wars → Levels → Invisible Hand · Main Hangar Shell**, or `/models.html?model=star-wars%2Finvisible-hand-main-hangar`. Pick **Inspection gallery** for a view from above. The default **Open flight deck** is intact; move inside to see the framing. The **Sealed maintenance shift** changes the footprint, beam count, crew door profile and actual flight closure. The **Narrow tender bay** below uses one round side exit, warm paint and a narrower gate. These are edits of the same component graph, not separate room algorithms.

![Narrower, warm-sided bay with one round passage and a shorter roof](tender.jpg)

The ship is the **Invisible Hand** seen in Episode III. The six supplied views include film imagery and game/artist studies. The repeated shield-shaped recesses, yellow-and-white deck markings and rib spacing follow those references; the editable dimensions are artistic estimates, **not** official surveyed measurements. The [complete scene](../main-hangar-scene/README.md) distinguishes film and game dressing and documents the sources. No screenshot or extracted game texture is mapped onto the room.

## Assembly in metres

The centre of the finished deck is (0, 0, 0), +Y up. The reference room is 64 m across X, 78 m along Z and 21 m high. Port is −X, starboard +X, the flight mouth faces −Z and the opposite wall has an opaque shutter. The two crew connections are at (−32, 0, 0) and (32, 0, 0) with outward Levels bearings π and 0. The 4.2 × 3.8 m chamfered openings are cut in the actual side plates and collision mesh. Do not attach a crew corridor to the wide flight mouth.

```ts
import {
  buildMainHangar,
  buildMainHangarPart,
  checkMainSeat,
  verifyMainHangar,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar";
import { buildTransferCorridor } from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";
import { matchPassageEndpoint } from "@scenurgy/levels-pack";

const room = await buildMainHangar(1, { depth: 90, doorShift: 0.09 }, { rows: 4 });
const door = room.doors[0];
if (!door) throw Error("Crew route required");
const access = await buildTransferCorridor(1, { endProfile: "arch", length: 8.4 }, door.socket);
matchPassageEndpoint(door.socket, access.run);

// Check a replacement cartridge before installation, not a second copy over the first.
const gate = await buildMainHangarPart("gate", 1, { ...room.c, flightClosed: true });
const back = gate.ports.find((p) => p.id === "main.gate.back");
if (!back) throw Error("Unregistered gate");
checkMainSeat(room.gateSeat, back);
await verifyMainHangar(room);
```

- `planMainHangar(edits)` computes the rectangular envelope, plate centres, apertures and named seats before allocating render buffers. `buildMainHangarShell(lod, edits)` provides walls and roof **without** a floor. The Models shell card uses `buildMainHangar(lod, edits, floorEdits)`, which also mounts the independently generated [deck](../main-hangar-deck/README.md). It checks the actual joint and both half-extents, then scopes the two modules as `shell` and `deck` in one [LevelAssembly](../../shared/README.md).
- `buildMainHangarPart(kind, lod, edits)` exposes three reusable cartridges: [wall](wall-bay/README.md), [gate](flight-gate/README.md) and [truss](roof-truss/README.md). All are built in the same local ship frame, not recentered at an inferred mesh midpoint. Each carries an opposed plug with a measured stock envelope. `checkMainSeat` rejects mismatched contract, version, pose, dimensions and clocking, with at most 0.1 mm positional tolerance. Only a circular overhead joint can opt into axial spin.
- Crew passages use the native [Levels connection](../../../../levels/plan/connection.ts). Changing the end profile or elevation requires a real sweep or adapter. The side openings intentionally remain available to a host; the shell is not a watertight exterior ship, a registered World mutation or a claim that a neighbouring room exists.
- `room.craneSeats`, `fanSeats`, `cableSeats` and `wallSeats` receive the independently built [equipment](../../../props/invisible-hand/hangar-equipment/README.md). Narrow tracks may have no space for a harness. A low upper wall can lose its tank seat rather than place a tank through a beam. `room.deck.plan.mounts` gives the floor's pad, arm and rack reservations. Nothing in this builder spawns a parked vehicle, an actor or moving mechanisms.

## Parameter reference

[controls.ts](controls.ts) is the canonical table of bounds, steps, defaults and units. There are 48 room controls; only the standalone wall exposes two extra sample controls. Counts are integers. Ranges are not unconditional promises: [plan.ts](plan.ts) rejects a combination that cannot fit.

| Group      | Effect                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Envelope   | `width` 46–94 m, `depth` 55–124 m, `height` 16–29 m. The deck and the two end plates share the exact room rectangle.                                                                                                                                                                                                                                                                                                          |
| Sides      | `bays`, `band`, `ventRows`, `jamb`, `foot`, `covers`, `hatchEvery`, `outriggers`: longitudinal subdivision, lower belt height, exhaust rhythm, pilaster width/projection, recess count, service hatch cadence and illuminated shoulder straps. See [wall bay](wall-bay/README.md).                                                                                                                                            |
| Access     | `port`, `starboard`, `doorCount`, `doorShift`, `doorWidth`, `doorHeight`, `profile`, `reveal`: choose active sides, one to three crew openings per side, offset within each bay, shape and frame depth. At least one side must remain open in a room.                                                                                                                                                                         |
| Flight     | `aperture`, `head`, `bevel`, `leaves`, `lip`, `flightClosed`, `atmosphere`, `opacity`, `spaceView`: span, height, clipped corners, shutter segmentation, gasket, solid closure, veil, and optional inspector sky. [Gate details](flight-gate/README.md).                                                                                                                                                                      |
| Roof       | `beamPairs`, `roofPanels`, `drop`, `track`, `girder`, `spots`: support stations, plate rows, rail underside, rail separation, beam width and lamp pairs. [Truss details](roof-truss/README.md).                                                                                                                                                                                                                               |
| Finish     | `paint`, `frame`, `steel`, `soffit`, `line`, `lamp`, `signal` are packed sRGB colors for panels, petrol bands, trim, deckhead, blue guides, work lights and amber markers. `wear`, `gloss`, `bounce` 0–1 set grain, polish and approximate pigment-relative indirect fill. `gain` 0–3 adjusts practical light emission. `seed` 0–65,535 drives deterministic tint and sky variations. No dynamic light simulation is implied. |
| Inspection | `lod` 0/1/2 chooses near/mid/far. In code the first argument selects LOD. `cutaway` hides the roof and starboard surface ranges in the projected draw only. `complete`, SDK construction and collision data remain intact.                                                                                                                                                                                                    |

## Rendering, identity and verification

[Foundry](metal.ts) sizes and fills indexed material batches while recording stable component addresses. For example, a ray can distinguish `shell.main.side.starboard.3.portal.right.line` from the metal edge underneath it, and a work light from its housing. Each surface range resolves to a part, slot, substance, appearance and optical response. The atmospheric screen is transmissive. A closed shutter is opaque and solid. The contact stream describes a static conservative shell, not exact relief on every decorative screw or groove. There is no fracture model.

Near adds individual louvers, fasteners, strap trim and a shared 256² architectural grain field. Mid decimates small blades, cover and light details with a 128² field. Far drops grain maps, bulbs, slats and bevel returns while preserving structural faces. The independently generated floor also selects its own resident level. Default room with deck, measured on the **intact** representation:

| Resident level | Triangles | Vertices | Draws | Mesh bytes | Parts | Construction JSON bytes |
| -------------- | --------: | -------: | ----: | ---------: | ----: | ----------------------: |
| Near           |    34,852 |   72,456 |    23 |  4,310,888 | 4,751 |               2,147,994 |
| Mid            |    21,728 |   45,332 |    23 |  2,034,512 | 3,309 |               1,488,303 |
| Far            |    10,244 |   21,728 |    20 |    582,936 | 1,856 |                 827,969 |

All three use the same 1,382 contact triangles. Mesh costs count positions, normals, indices, optional vertex data and shared image storage once. JSON sizes are UTF-8 measurements, not estimates of JS heap usage. Inspector-only sky, contact data and GPU allocation are outside the mesh figure. Hard composition limits: 260,000 triangles, 36 MiB, 48,000 records and 88 draws. A larger 94 × 124 × 29 m trial with 11 bays, six exits, 18 shutter leaves and eight crossbeams measured 59,506 triangles at near with the standard floor. This is not a phone frame-time measurement.

Run `npx vitest run tests/unit/star-wars-main-hangar.test.ts` for SDK validation, independent geometric probes, a physical corridor seam, five profiles, gate optics, rejection cases and LOD stability. Images here and in each cartridge folder are actual client Babylon WebGL2 renders in Chromium/SwiftShader, 1440 × 810, studio intensity 1, grid off. The first interior uses eye (25, 9, 29), target (−14, 6, −11), FOV 1.04 radians. The tender uses (−19, 7, 22) towards (6, 6, −15), FOV 1.09. The [preset sheet](presets.jpg) also shows the sealed and inspection variants.
