# V-19 Torrent

[Ships](../README.md) · [Shared kit](../../shared/README.md) · [Controls](parameters.ts) · [Integration tests](../../../../../tests/integration/assets/v19-torrent.test.ts)

Choose **V-19 Torrent** in Models. **Republic · Flight** is the clean single-seat drawing. Drag **Flight → deck** to raise the wings or choose **Hangar · Parked** to inspect the deployed feet. Open **Pilot canopy** separately. The **Boarding** preset includes a port R2; **Patrol** moves a different chassis to starboard. **Workshop** freezes the mechanism partway through its stroke. A Models drawing can launch Space flight; switch to the pilot view with **C**.

## What is measured, what is interpreted

The [Star Wars Databank](https://www.starwars.com/databank/v-19-torrent) specifies the six-metre length. The four supplied views constrain the flight silhouette, parallel nacelles, wing-root colouring, asymmetric roundels, ventral fin and upright parking stance. The cockpit detailing, aft stowage arc, landing mechanism and **optional** droid socket are design interpretations. The socket is not a claim that a production Torrent carried an astromech. No external model is loaded.

## Assembly and movement

- [Frames](frames.ts) use metres, +Y dorsal and +Z forward. The panel pivots are coincident with the axes of two fixed nacelles; all painted children follow the panel. In the default drawing the panels travel from −59° to +89°. The centre fin sweeps aft in the first 70% of the stroke, the outer pair finishes at 78%, and only then do the three shoes unfold. A deck attachment exists only for the final parked recipe. The live slider moves the visible assembly; it does not rewrite the authored contact survey or change the stage floor mid-stroke.
- [Cabin](cockpit.ts) builds around an actual opening. The rear fairing lifts with the arch to clear the pilot. Seat travel moves the eye and cushion together while the pedals and floor stay fixed. The restraint, dual hand controls, rocker banks and five dial faces have separate inspection ranges. Instruments are scenic, not live telemetry. Lighting and engine power are distinct dimmers.
- [Fixed shoulder](hull.ts) plates split around the optional 0.87 × 0.62 m opening. A real floor is 0.765 m below its lip, beside and just aft of the pilot. The [same adapter as the X- and Y-wing](../../shared/astromech-bay.ts) accepts a separately built R2 through R9 at scale 1 via the versioned deck mount. It checks the standing envelope, never stretches the resident, and the well does not ride on the moving foils.
- [Foils](foils.ts) share a span/chord chart for metal, stripes, repair panels, seams and tips. [Construction](construction.ts) keeps part names and ports independent of viewing distance. Fixed stock, glazing, padding and trim have distinct [inspection fracture roles](stock.ts). The contact shapes are conservative proxies, not a live physical landing simulation.
- [Gallery](gallery.ts) uses an opt-in inspection manifest, not a change to the pinned World catalog. [Flight](flight.ts) uses the same indexed surfaces, ports and engine lights. Eco, Standard, HD and Ultra HD material selection is independent of geometry quality and the three distance bands. Near geometry changes the physical arch, engine profiles, gauge rims, rocker surrounds and secondary trim. Mid and Far reduce detail without moving the pilot or service floor.

## Editing

| Controls                                                       | Domain                             | Effect                                     |
| -------------------------------------------------------------- | ---------------------------------- | ------------------------------------------ |
| `park`, `canopy`                                               | 0–100%, 0–82°                      | Conversion and independent access          |
| `dihedral`, `parkedAngle`                                      | 52–68°, 84–90°                     | Flight and parking endpoints               |
| `reach`, `sweep`, `chord`                                      | 525–655 cm, −28…43 cm, 79–111%     | Outer panel planform                       |
| `tail`, `tailAngle`                                            | 365–470 cm, 5–16°                  | Fin length and aft lift                    |
| `stripe`, `bars`, `insignia`, `tips`                           | 20–37%, 0–7, toggles               | Panel fields and silhouette                |
| `hub`, `radius`, `ribs`, `vanes`                               | 229–264 cm, 34–43 cm, 6–16, toggle | Spacing, throat and exhaust trim           |
| `driveLight`, `consoleLight`                                   | 0–100% independently               | Light circuits                             |
| `astromech`, `portWell`, `droidSeries`                         | toggles, R2–R9                     | Install the well, choose side and occupant |
| `customEnamel`, `droidAccent`, `domeTurn`                      | toggle, RGB, −160…160°             | Resident presentation                      |
| `crown`, `opacity`                                             | 63–73 cm, 8–72%                    | Hood rise and glass transmission           |
| `seatSlide`, `seatLift`                                        | −6…7 cm, −4…3 cm                   | Pilot reference and seat carriage          |
| `harness`, `switches`                                          | toggle, 2–6                        | Restraints and switch rows                 |
| `hull`, `plate`, `red`, `gold`, `rim`, `seat`, `glass`, `glow` | sRGB8                              | Independent palette                        |
| `wear`, `polish`, `detailSeed`                                 | 0–100%, 0–100%, 0–65535            | Metal, enamel and repair pattern           |
| `lod`                                                          | near, mid, far                     | Observer distance                          |

## Reproduction

[Camera plan](hd-review.json): flight, front, rear, plan, landing transition, both parked sides, boarding, resident, pilot-eye Standard/Ultra geometry, colourways and matched flight LOD views. Use an empty destination for native captures.

```sh
node_modules/.bin/vitest run tests/integration/assets/v19-torrent.test.ts --minWorkers=1 --maxWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/torrent-review asset-packs/star-wars/spacecraft/ships/v19-torrent/hd-review.json
```


## Optional Republic instrument station

Set **Detailed cockpit** or choose **Blue Squadron - live flight deck**, then select **Pilot: instrument panel**. Near and Mid mount the instrument receivers and moving grips at the actual flight eye; Far omits that hardware. Unlike the Rebel stations, the V-19 uses a central round repeater on a raised horseshoe casting, two differently sized cheek instruments and low side controls. When the game supplies live instruments the gauges consume real flight state; an ordinary Models inspection deliberately does not invent contacts or damage. The existing seat, pedal well, canopy mechanism and passive cockpit remain available.

The [Lucasfilm V-19 Databank](https://www.starwars.com/databank/v-19-torrent) and [the *Children of the Force* episode stills](https://www.starwars.com/series/clone-wars/children-of-the-force-episode-gallery) guide the single-seat envelope and Republic finish. [*Storm over Ryloth* stills](https://www.starwars.com/series/clone-wars/storm-over-ryloth-episode-gallery) provide visual language for Republic cabin materials and fittings. These are not a complete frontal V-19 instrument survey: the exact console and gauge assignment are an original interpretation. No source artwork is embedded.
