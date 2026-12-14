# Invisible Hand · Turbolifts

A static lift bank, a separate walk-in car and a continuous shaft with landing rooms. These three **Levels** cards share the same instruments, apertures and stock. The reference landing has three bays. You can enter the right-hand car; the other two doors have both visible leaves and solid contact. The luminous keys and arrows are static details, not a running elevator simulation.

![Looking through the Levels entrance at the three-bay bank](lobby.jpg)

![From inside the parked car looking out into the vestibule](docked.jpg)

## Babylon HD inspection

![Turbolift cabin](../../review/hand-turbolift-cabin.jpg)

![Lobby with one car docked](../../review/hand-turbolift-lobby.jpg)

![Two landings in section](../../review/hand-turbolift-shaft.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Attach a landing

```ts
import {
  buildTurboliftLobby,
  buildTurboliftShaft,
  planTurboliftLobby,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/turbolifts";

// run.b is the existing Levels sweep's room-side Socket.
const landing = planTurboliftLobby({}, run.b);
const lobby = await buildTurboliftLobby(0, landing.c, run.b);

// Alternative: a second landing one deck up. Attach another run there.
const stack = await buildTurboliftShaft(1, { bays: 2, deckRise: 10, dockedLevel: 2 }, run.b);
const upper = stack.mouths[1];
```

- `planTurbolift{Lobby,Cabin,Shaft}(overrides?, origin?)` is the allocation-light layout pass. `buildTurbolift{Lobby,Cabin,Shaft}(lod?, overrides?, origin?)` adds real, material-batched geometry. LOD is positional on these functions; the gallery uses the `lod` field. Use either the single lobby, the standalone cabin **or** a multi-landing shaft at a location, not three coincident copies.
- Metres, +Y up. At the default origin the external mouth faces +Z; the visitor moves along −Z. Bay 1 is at negative local X. The mouth centre is on the walking surface, not at mid-door. If supplied, the parent's floor centre, yaw, profile, width and height replace defaults without quantization. Incompatible explicit values are rejected; use a Levels taper on the incoming run for a different profile.
- `entry` is `mouths[0]`. Every storey has a separate `{socket, port}`, identified by `landing.N.entry`, required `levels:Passage` v1, using the room-side orientation. Attach the corridor's complementary sweep port. Each additional entry is translated by its storey height and must be connected or closed by the parent independently. No unmarked wall occupies an entrance.
- The outer openings are split along the actual Levels `section` samples, including a round passage's usable sill. Inside, each bay's quarter-circle shoulders, split leaves, threshold and car wall use one shared contour. Well pitch accommodates both the car and the approach aperture. Only a docked car may have an open hatch. A through-well is **not** copied into each landing or fitted with fictitious duplicate cars.
- `meshes` respects inspection cutaways; `complete` retains intact geometry without duplicating buffers. Commit the latter with `construction` and `contact`, not the peeled display set. The static contact shape is an unindexed XYZ triangle stream identified by SHA-256. It includes the structural walls, sill, floor, ceiling, pit and every closed leaf, not protruding lettering or small fittings.

## Editable controls

The independent car shows only applicable controls. Rates and colour controls are numeric; colours are sRGB integers (`0xRRGGBB`). Presets supply ordinary values, not an alternate code path. See [the live field definitions](plan.ts) for exact defaults and increments.

| Controls                                          | Domain                                              | Meaning                                                                                                                                       |
| ------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `profile`, `portalWidth`, `portalHeight`          | square, chamfer, round, arch, vault; 2–9 m; 2.3–7 m | Exterior Levels seam. Defaults: chamfer 4.2 × 3.8 m; independent car square 2.35 × 2.85 m.                                                    |
| `bays`, `spacing`, `lobbyDepth`                   | 1–5; 0.4–1.8 m; 4–12 m                              | Wells across each landing, minimum separation and distance from approach to hatches.                                                          |
| `landingCount`, `deckRise`, `tail`                | 1–3; 8.4–24 m; 0–14 m                               | Storeys, floor-to-floor rise and pit allowance below a multi-storey shaft.                                                                    |
| `dockedBay`, `dockedLevel`, `dockedOpen`          | −1 last, 0 absent, otherwise 1–5; 1–3; boolean      | One stationary car. Its address must exist in this layout. False closes even an occupied bay.                                                 |
| `doorWidth`, `doorHeight`, `doorRadius`, `reveal` | 2–3.2 m; 2.3–3.7 m; 0.03–0.24; 0.19–0.55 m          | Internal clear width, height, upper corner radius as a fraction of width and throat depth.                                                    |
| `headroom`, `grilleCount`, `arrows`, `cylinders`  | 1.9–4 m; 3–14; 2–8; boolean                         | Header space, paired louver count, chevrons and service cylinders on the lit separators.                                                      |
| `carDepth`, `returnWidth`, `overhead`             | 3.4–7 m; 0.8–1.4 m; 0.42–1.4 m                      | Car depth, additional width on **each** side of the inlet and clearance above it.                                                             |
| `rows`, `slats`, `fanScale`, `legends`            | 1–4; 2–8; 0.4–0.95; boolean                         | Recessed light banks per wall, blades per bank, oval diameter relative to the smaller plan dimension and vertical LEVEL / ACTIVATE lettering. |
| `ringScale`, `pitch`, `strokes`, `seed`           | 0.34–0.94; 0.7–2.6 m; 0–42; integer 0–65535         | Ground marker diameter, landing plate spacing, strokes per warning row and deterministic plate tint seed.                                     |
| `panelTint`, `frameTint`, `deckTint`              | sRGB                                                | Coated plating, recessed alloy and lighter deck stock.                                                                                        |
| `lampTint`, `statusTint`, `codeTint`              | sRGB                                                | Amber guide lamps and oval, status arrows, legends and indicator keys.                                                                        |
| `glow`, `wear`, `gloss`                           | 0–2.5; 0–1; 0–1                                     | Emission, alloy weathering and polish. Emission is not baked indirect illumination.                                                           |
| `lod`, `cutaway`                                  | 0, 1, 2; boolean                                    | Geometry detail and independent display-only inspection skin.                                                                                 |

## Variations

| Standalone car                                                                            | Wider four-row cargo car                                          |
| ----------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| ![Single car in inspection mode; the bare mouth is available for a Levels run](cabin.jpg) | ![Wide cargo-car passage with cooler ceiling lighting](cargo.jpg) |

| Two landing rooms, car upstairs                      | Three stations, car in the middle                           |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| ![Two-bay shared wells and the upper car](shaft.jpg) | ![One shaft, three distinct vestibules](three-stations.jpg) |

![Four closed bays in the After hours preset with all cars absent](closed.jpg)

## Ownership, LOD and verification

Each drawable span maps back to its authored part and corresponding opaque surface slot. For example, `landing.1.bay.3.car.wall.2.light.1.blades` and `landing.1.bay.2.call.2` remain distinguishable in a shared material batch. The shaft, rails, storeys, bay surrounds, control arrays, lamps and leaves have separate addresses. Hidden parts are not substitutes for a first visible hit. Low LOD omits fine loops, lettering and fittings rather than advertising those as exact hits. All surviving addresses, physical triangles and passage poses stay stable.

Measured **intact** render triangles / typed vertex, normal and index bytes. Counts exclude the contact stream and JS metadata.

| Configuration                        |             LOD0 |             LOD1 |            LOD2 | Contact triangles |
| ------------------------------------ | ---------------: | ---------------: | --------------: | ----------------: |
| Three-bay landing                    |  9,090 / 554,124 |  6,884 / 414,840 | 3,676 / 218,952 |               458 |
| Level 1 car                          |  1,832 / 109,200 |   1,328 / 79,104 |    616 / 36,048 |                52 |
| Two landings, two bays, car upstairs | 13,552 / 828,480 | 10,412 / 629,064 | 5,378 / 319,788 |               634 |

The reference lobby has 301 near parts in 23 material/inspection batches. The full-module guard is 84,000 triangles, 6,800,000 render bytes and 8,192 semantic records. Near uses rounded light capsules, detailed controls and service fittings; middle simplifies the rings, blades and service caps; far keeps legible aperture silhouettes, fewer stripes and broad luminous strips. These counts are not a mobile frame-time measurement.

Run `npx vitest run tests/unit/invisible-hand-turbolifts.test.ts` from the repository root. The suite checks all editable presets, extreme configurations, independent projected optical and contact hits, occlusion, transformed unquantized seams, an unobstructed sill and a clear undocked well, plus SDK validation across LODs. To inspect with `npm run dev`, select **Levels → Invisible Hand · Turbolift Lobby / Cabin / Shaft**. All images above are actual Chromium WebGL2 captures of generated meshes in the Babylon gallery renderer, studio light, grid off, near LOD, 1,344 × 854. Lobby and docked first-person views use intact geometry, the other examples use the explicitly peeled inspection view. The three LODs were additionally checked at fixed cameras. Reference cues were taken from the supplied lobby, car and multi-deck cutaways; the dimensions here are configurable scene units, not asserted film measurements.

**Models interactions.** `Sealed three-stop travel` moves the real cabin
between its three surveyed levels without changing the walls or guide rails.
Its stop list follows the installed shaft. The same retained drive also
serves the express shaft; absent cars, isolated cabins and open boarding
stops do not expose travel. This is not a persistent World transport action.
