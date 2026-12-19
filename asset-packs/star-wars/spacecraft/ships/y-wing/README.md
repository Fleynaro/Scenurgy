# BTL-A4 Y-wing starfighter

**Models → Vehicles → BTL-A4 Y-wing starfighter** · card `star-wars/y-wing` · seed 416.

![Gold Patrol, front quarter in the orbit stage](./hd.jpg)

The [Y-wing starfighter](https://www.starwars.com/databank/y-wing-starfighter) is modelled here as a **single-pilot BTL-A4**. Four supplied reference views inform the forked shoulder stripes, cut-back instrumentation, exposed spine, radiator cages and the seat-eye view. The 16 m drawing, paint and fit are an interpretation, not a film mesh or a claim about exact dimensions.

| Gold · Patrol (rear)                        | Gold · Boarding (landing gear)                      |
| ------------------------------------------- | --------------------------------------------------- |
| ![Open aft rings and long rails](./aft.jpg) | ![Three shoes on the deck, canopy open](./deck.jpg) |

## Pilot station

![Looking through the windshield from the pilot eye](./pilot.jpg)

### First-person geometry

| Standard geometry                             | Ultra geometry                                       |
| --------------------------------------------- | ---------------------------------------------------- |
| ![Standard, pilot eye](./y-wing-standard.jpg) | ![Ultra, identical eye and lens](./y-wing-ultra.jpg) |

The [comparison plan](./flight-deck-review.json) holds preset, **Near** LOD,
**HD** materials, `eye`, aim and field of view fixed. Change **Geometry**,
not texture resolution. Eco reduces round sections; Standard is the unchanged
default. High and Ultra use [shared instrument tooling](../../shared/instrument-face.ts).
The angled switch banks carry stepped rockers and separate lamp windows. Recessed dial plates, raised bezels, analogue needles, ladder and bar readouts, folded louvres and the scalloped grip silhouette are geometry. The upper profile adds fine index marks, secondary grooves, extra hose samples and the small fittings on the lower board.

The dials are decorative, not live telemetry. All tiers retain the same
material groups, semantic part slots, canopy mechanism and optional droid.
At preset 0 the airframe alone uses **17,538 / 19,364 / 21,122 / 24,924** triangles
(Eco / Standard / High / Ultra). The second and third distance cuts and
`interior=false` bypass these detail passes. See the
[card regressions](../../../../../tests/integration/assets/cockpit-quality.test.ts).

The camera sits at the actual `eye` anchor with slight downward pitch for the instruments. The seat pad, harness, grips, tilted banks, corrugated lead and bell are geometry. The front and side panes are transmissive; there is no picture of the sky in the glass. The lid, frames, panes, attached fittings and main contact proxies pivot about the same rear axle. At 80° the seat pad is visible from above. Set `interior=false` to omit the furniture and both pilot ports without filling the cabin.

| Seat with canopy raised            | Blue · Refit, narrower span and three rails  |
| ---------------------------------- | -------------------------------------------- |
| ![Open pilot seat](./boarding.jpg) | ![Blue paint and narrower span](./refit.jpg) |

## Exchangeable astromech

| Default R2-D2                                   | R5 in the same mount                            | Empty receiver                                                |
| ----------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------- |
| ![R2 in its split retaining collar](./well.jpg) | ![R5, same position and camera](./resident.jpg) | ![Shoulder-width opening with retainers removed](./empty.jpg) |

- In Models select `droidSeries` to swap the **whole** [independent astromech](../../../props/droids/astromech/README.md). The legacy R2 keeps its familiar trim. Other series use the independent recipes. `domeTurn` rotates the head only. `customEnamel` enables the accent override, not a recolour of every panel.
- Switch `astromech` off to remove the child and open the two retainer halves. To see the chassis installed without the collar, leave the droid on and switch `retainer` off. This is a static assembly, not an animation or simulated insertion.
- The [shared well](../../shared/astromech-well.ts) reserves 0.870 × 0.620 m down to a real floor 0.765 m below the lip. The [adapter](../../shared/astromech-bay.ts) checks the child's `star-wars:hand.deckMount` v1, invariant bounds and stance before uniformly scaling its mesh around its sole datum. Its two feet meet the floor; the shoulders are below the two removable halves. The collar sits 74–96 mm above the rim and leaves a true 277 mm radial opening before tessellation. Its polygon tangent, even at far LOD, clears the rotating crown.
- `yWingAnchors(airframe)` returns ship-local poses in metres. Use `astromech.position` for the floor, **not** `lip.position`. In the nominal drawing the latter is `[0, stance + 0.645, 1.89]`, behind the cockpit. The optional `deck` origin remains distinct. The `seat` and `eye` datums translate together with `slide`. A separate provider is responsible for any actor or mounted occupant.

## Editable controls

All four examples are ordinary editable numbers, switches and colours. Start with Gold · Patrol, Gold · Boarding, Blue · Refit or Copper · Recon and mix their values. [Airframe schema](./parameters.ts) and the [card](./gallery.ts) define the admission grids. Metres are **nominal** except `length`: the complete sketch, resident and mount positions scale by `length / 16`. With nose details off, the visible fore end is shorter than that envelope. Angles use degrees; RGB fields are packed sRGB integers. The 39 airframe controls are independent of the five berth controls and geometry LOD.

| Key            | Range                                 | Initial | Meaning                   |
| -------------- | ------------------------------------- | ------- | ------------------------- |
| `length`       | 13…19m                                | 16      | Overall drawing scale     |
| `noseWidth`    | 3.18…4.1m                             | 3.68    | Command pod beam          |
| `brow`         | 55…75%                                | 64      | Forward taper             |
| `stripe`       | 0…115%                                | 95      | Shoulder stripe width     |
| `markings`     | on/off                                | true    | Squadron paint            |
| `noseTips`     | on/off                                | true    | Twin nose details         |
| `crossWidth`   | 1.74…2.21m                            | 1.93    | Midship beam              |
| `conduitCount` | 2…7                                   | 5       | Side service lines        |
| `hatches`      | 2…8                                   | 5       | Access hatches            |
| `retainer`     | on/off                                | true    | Split astromech collar    |
| `gear`         | on/off                                | false   | Landing gear              |
| `stance`       | 1.32…1.95m                            | 1.56    | Deck height               |
| `span`         | 6.18…8.62m                            | 7.06    | Nacelle centre spacing    |
| `radius`       | 0.72…0.97m                            | 0.84    | Sleeve radius             |
| `capLength`    | 0.64…1.25m                            | 0.94    | Nose cap depth            |
| `ribCount`     | 6…24                                  | 17      | Collar flutes             |
| `rails`        | 3…5                                   | 4       | Longitudinal rails        |
| `railRoll`     | 0…90°                                 | 45      | Rail clocking             |
| `ringSize`     | 69…98%                                | 83      | Aft ring diameter         |
| `vanes`        | on/off                                | true    | Curved aft vanes          |
| `power`        | 0…100%                                | 67      | Drive emission            |
| `interior`     | on/off                                | true    | Pilot furniture           |
| `canopy`       | 0…80°                                 | 0       | Canopy opening            |
| `fragments`    | on/off                                | true    | Dorsal fittings           |
| `opacity`      | 6…91%                                 | 41      | Pane opacity              |
| `frame`        | 80…125%                               | 100     | Frame width               |
| `slide`        | -0.12…0.19m                           | 0       | Seat travel               |
| `panelLights`  | 0…100%                                | 68      | Panel emission            |
| `switches`     | 3…9                                   | 6       | Indicators per side       |
| `enamel`       | RGB                                   | #e9e6da | Pod enamel                |
| `squadron`     | RGB                                   | #f1be29 | Markings                  |
| `shellColor`   | RGB                                   | #97968e | Tubing and outer panels   |
| `capColor`     | RGB                                   | #6c8091 | Forward collar            |
| `frameColor`   | RGB                                   | #727e89 | Canopy alloy              |
| `glassColor`   | RGB                                   | #172338 | Glazing                   |
| `cushion`      | RGB                                   | #403837 | Upholstery                |
| `glowColor`    | RGB                                   | #ff7959 | Drive apertures           |
| `wear`         | 0…100%                                | 67      | Weathering                |
| `polish`       | 0…100%                                | 34      | Polish                    |
| `astromech`    | on/off                                | true    | Fit independent astromech |
| `droidSeries`  | R2 / R3 / R4 / R5 / R6 / R7 / R8 / R9 | R2      | Resident chassis          |
| `customEnamel` | on/off                                | false   | Override droid enamel     |
| `droidAccent`  | RGB                                   | #114d9c | Droid enamel              |
| `domeTurn`     | -160…160°                             | 0       | Dome yaw                  |
| `lod`          | near / mid / far                      | near    | Geometry detail           |

## Construction and costs

- `+Y` is up, `+Z` forward, `+X` right in drawing coordinates. [Frame](./frame.ts) fixes hinge, well and shoe locations. [Command pod](./hull.ts) uses two separately lofted cheek sections around the open cockpit bath; paint boundaries follow those cross sections. [Cockpit](./cockpit.ts) rotates the assembled greenhouse, never the pilot. [Nacelles](./nacelle.ts) share a reflected polar frame, inverse-scaled cap normals and independent indexed rails terminating at open, bevelled hoops.
- The [SDK provider](./builder.ts) owns the airframe. [Construction](./construction.ts) derives the parent chain, optical slots, contact proxies, ports and LOD coverage from the same occurrence list as [fabrication](./surfaces.ts). A material batch retains separate part ranges; the resident retains its own `resident.astromech.*` range prefix. The default airframe has 487 logical parts, 15 conservative collider proxies, three attachment datums and 183,277 bytes of UTF-8 construction JSON before packing. The default R2 adds 206 logical parts. No individual fastener needs a new draw.
- The inspection edition does **not** modify historical World pins. It exposes a static kinematic model and independent optional droid projection. Contact proxies approximate major volumes; they are not optical truth. No pilot control, flight, boarding behaviour or autonomous gameplay is installed.
- LOD0 retains individual switches, corrugations and fine panels. LOD1 reduces tessellation and drops minor detail. LOD2 omits cockpit furniture and secondary machinery while retaining exterior apertures and the logical mounts. The resident is small relative to the ship, so the adapter selects its own medium / far / far representations. Only the requested representation is fabricated. Airframe-only admission ceilings are 28,500 / 12,500 / 5,800 triangles; a fitted child has its own budget.
- HD is independent of LOD. Enamel, plated alloy, transparent panes and small emissive lenses use intrinsic material parameters and procedural finish. No light or reflection is painted into the hull. The standard orbit/deck stage contributes one context draw. The HD orbit view uses a 2048 shadow target, no object bitmap maps, 21,844 sky bytes and 32,760 probe bytes. Standard quality uses a 1024 shadow target, with identical object geometry.

**Measured Gold · Patrol, R2 fitted**, 1440 × 810, Babylon/Chromium headless. Bytes count object geometry buffers. Draws list object batches and total visible calls for this exterior camera, not a mobile frame-rate guarantee.

| LOD  | Vertices | Triangles | Buffer bytes | Geometry draws | Total |
| ---- | -------: | --------: | -----------: | -------------: | ----: |
| Near |   62,404 |    27,920 |    1,665,216 |             22 |    23 |
| Mid  |   25,962 |    11,420 |      691,608 |             20 |    21 |
| Far  |   11,906 |     5,364 |      317,928 |             17 |    18 |

| Same camera, medium geometry | Same camera, far geometry    |
| ---------------------------- | ---------------------------- |
| ![Medium level](./mid.jpg)   | ![Far silhouette](./far.jpg) |

## Reproduce

From the repository root with the pinned toolchain and Chromium installed, use a new output directory:

```sh
node_modules/.bin/vitest run tests/integration/assets/y-wing.test.ts tests/integration/assets/star-wars-presentations.test.ts tests/integration/assets/gallery-render-evidence.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1440 node tools/provider-fixtures/asset-review.mjs /tmp/y-wing-review asset-packs/star-wars/spacecraft/ships/y-wing/review.json
```

[Camera plan](./review.json) includes the fixed exterior camera at every LOD, standard material quality, an opposite view, the actual pilot eye and swapped/empty berths. The [focused tests](../../../../../tests/integration/assets/y-wing.test.ts) probe the real mesh at the eye, pad, floor and feet; verify all anchor/slot coverage, deterministic rebuilds and resource rejection; and try R2–R9 with mixed scales and yaw limits across three LODs.

## Live flight deck
Select **Gold Leader - live flight deck** (or enable **Detailed cockpit** with **Pilot furniture**).
At Near or Mid detail, the **Pilot: instrument panel** camera takes the existing adjustable seat's eye point.
A central landscape display, repeater comb, raised round scopes, a flexible corrugated loom and a two-horn control yoke. Controls and instruments are separately named, measured geometry. SpaceSim supplies live signals; the standalone Models viewer does not invent contacts or damage. Far deliberately sheds the instrumentation.
Reference: [Squadrons gameplay still](https://www.pcgamesdatabase.de/titles/2020/starwarssquadrons/sshot43.jpg); [Squadrons developers discussing each cockpit (WIRED)](https://www.wired.com/video/watch/each-and-every-star-wars-squadrons).
All geometry and finishes are original and procedural; no source images are shipped.
