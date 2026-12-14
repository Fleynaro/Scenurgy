# Lambda-class T-4a Shuttle

[Ship builders](../README.md) · [Asset SDK](../../../../../packages/asset-sdk/README.md) · [Controls and defaults](parameters.ts) · [Camera recipes](hd-review.json)

**Models → Star Wars → Lambda-class T-4a Shuttle** (card `lambda`). Select **Receiving party** to board from the front. Walk **under the nose**, ascend to the landing, then either continue aft between the passenger rows or turn forward along either side deck for the cockpit. The crew do not have to cross an open hole. **T-4a · Flight** folds the stair back into the floor. Four more editable starting points are **Departure**, **Diplomatic service**, **Fleet logistics** and **Long-range silhouette**.

The [Imperial Shuttle entry in the Star Wars Databank](https://www.starwars.com/databank/imperial-shuttle) confirms the Lambda name and its fixed centre foil and folding side wings. The director's four exterior views and numbered interior plan informed this procedural model. The dimensions below are authoring choices, not an official engineering specification.

| Flight                                    | Receiving party                               |
| ----------------------------------------- | --------------------------------------------- |
| ![Open wings over a planet](flight.jpg)   | ![Landing supports with wings up](parked.jpg) |
| ![Rear outlets and stabilizers](rear.jpg) | ![Intermediate deployment](transition.jpg)    |

## Forward hull · matched views

Both columns use **Receiving party**, the same lighting, lens, deck and camera coordinates. On the right, the outer shell slopes down from the back of the cockpit, not just at the glass. The roof and the glazing share the same rounded section. The two wing fairings now have open rims and inset pods.

| Before · `f87f3342`                                | Refit                                                         |
| -------------------------------------------------- | ------------------------------------------------------------- |
| ![Old side profile](before-profile.jpg)            | ![Sloping cheek, roof and prow in profile](profile.jpg)       |
| ![Old angular cabin](before-oblique.jpg)           | ![Curved glass meeting the new shoulders](oblique.jpg)        |
| ![Old forward window and hubs](before-fore.jpg)    | ![Wraparound windscreen and recessed wing fairings](fore.jpg) |
| ![Old flight deck from below](before-approach.jpg) | ![New lip above the boarding route](approach.jpg)             |

The default upper contour drops **3.645 m** over 7.32 m (Y = 6.100 → 2.455), previously **2.490 m** (5.280 → 2.790). The side crease falls from 3.555 through 2.753 to 1.979 m. The **inside** deck, landing and seat anchors stay level. Glazing is still adjustable: raise `opacity` for a darker cabin or lower it to inspect the interior. To reproduce the left column, run the same fixed camera recipes below on the earlier checkout, retaining the refit's JSON and prefixing these four outputs with `before-`.

## One model, two routes

| Approach                                                       | Entering the shuttle                                                  |
| -------------------------------------------------------------- | --------------------------------------------------------------------- |
| ![Port bow, showing the stair under the cockpit](approach.jpg) | ![Starboard side of the stair and the open floor frame](boarding.jpg) |
| ![Looking up the treads](steps.jpg)                            | ![Top landing looking forward across the open stairwell](inside.jpg)  |

- The model uses metres, +Y up, +Z towards the nose. The apron is Y = 0. A 4.65 m long cutout in the neck extends from Z = 0.25 to 4.90. The step head stays at Y = 2.60. For deployment fraction `t = ramp / 100`, the toe drops by `2.6t` and the horizontal run interpolates from 4.65 to `run`. All treads stay level. A single pitched contact avoids snagging on each riser. At zero the opening becomes a solid, flush floor hatch with an outer cover. No staircase or hidden blocking box remains below the hatch.
- The dorsal fin and bearing centres at (±5.58, 3.68, −3.58) stay fixed. Each side's elbow, blade, edge, panel strips and contact slices roll together about its lengthwise axis. The blade's angle from upward interpolates from `180° − spread` to `cant`. The bend `kink` is local to the elbow. There is no linear vertex morph between unrelated shapes.
- `gear`, `fold` and `ramp` are **independent authored poses**. For departure, stow the stair, raise the feet, then unfold the wings clear of the ground. The Gallery uses a shared deck context only when the feet are down and the wings folded at least 60%; otherwise it uses orbit. No flight controller, automatic interlock, playback system, people or character boarding animations are included.

## Interior plan

| Forward (1–6)                                                   | Aft (9–16)                                                           |
| --------------------------------------------------------------- | -------------------------------------------------------------------- |
| ![Two pilots' stations and four support positions](cockpit.jpg) | ![Life-support lockers, passenger aisle and aft closures](salon.jpg) |

![View from the forward station behind the sloping windshield](pilot.jpg)

**1–6** are two forward stations under a wraparound windscreen with paired workstations behind them. **7–8** are the boarding stair and maintenance cover aft of the sill. **9–10** are emergency and equipment cabinets. **11–13** occupy the passenger bay: facing seats, restraint details, grab rails, overhead panels and a central aisle. **14–16** are the closed aft refresher and stowage fronts and paired lower cargo lids. These last enclosures and the maintenance hatch are represented closed; there are no simulated lower compartments. The cockpit, centre passage, seats and floor in these images all use the same intact hull, not a cutaway or a separate staged interior.

## Editable controls

All 46 controls are specified in [parameters.ts](parameters.ts), including display units, defaults and ranges. Preserve the recipe, not a preset index. Lengths are in metres, angles in degrees, tints in packed sRGB8. Use the separate `lod` selector for representation and the shared Gallery quality control for lighting and material fidelity.

| Group           | Fields                                                                                                                                                                                                           |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Deployment      | `fold`, `ramp` (0–100%), `gear` (landing feet), `interior` (crew/passenger fit-out, not the load-bearing shell or stair)                                                                                         |
| Wing geometry   | `wingLength`, `kink`, `spread`, `cant`, `tip` (outer chord), `sweep` (longitudinal setback)                                                                                                                      |
| Hull and dorsal | `finHeight`, `finSweep`, `finChord`, `nose` (extension), `beak` (front width)                                                                                                                                    |
| Fittings        | `ribs` (ring count), `panels`, `seams` (rows), `vents` (aft slots), `exhaust` (emission), `beacons`                                                                                                              |
| Stair           | `treadWidth` (1.30–1.62), `run` (5.10–5.45), `treads` (13–18), `rails` (guide lights)                                                                                                                            |
| Flight deck     | `auxiliary` (0–2 pairs), `opacity` (glazing), `seatSlide`, `instruments` (emission), `screens` (displays per station), `backrest` (recline)                                                                      |
| Cabin           | `passengers` (0–7 seats per side), `spacing` (aisle), `racks` (lids per side), `lockers` (cabinets per side), `lights` (fixture intensity)                                                                       |
| Surface         | `wear` (weathering), `polish` (roughness and clear finish), `ivory` (primary enamel), `grey` (panelling), `primer`, `sand` (inside trim), `gold` (safety strips), `seatColor`, `glassColor`, `glowColor` (drive) |

## Integration and cost

Use `@scenurgy/star-wars-pack/spacecraft/lambda`. The opt-in `lambdaInspectionManifest()` and `linkLambda(pin)` expose `star-wars:LambdaShuttle` with `lambdaProvider` for local SDK builds. This does not change the saved World manifest. `lambdaAnchors({gear: true, fold: 100, ramp: 100})` returns hinge centres, the threshold, deck datum and boarding foot, plus seat, eye, copilot, hold and service-hatch locations. The foot is absent unless fully deployed on a landing pose. Fit-out anchors are absent with `interior: false`.

[Construction](construction.ts) makes one parent-relative graph. Wings descend from the corresponding hub, seats from the bridge or salon, and steps from the apron. Each semantic instance has a named role, substance, attachment owner where applicable, and optical slot (transmissive glass, opaque trim). Draw ranges point back to these parts even when batched by finish. [Surface finishes](gallery.ts) use responsive enamel, metal, vinyl and tinted glass; only actual fixtures emit. No lighting, highlights or shadows are painted into the colour.

| HD, matching camera | Mid             | Far             |
| ------------------- | --------------- | --------------- |
| ![Near](flight.jpg) | ![Mid](mid.jpg) | ![Far](far.jpg) |

Near includes controls, hardware and detailed seating. Mid drops the small fixtures and surface trim. Far retains the hull, glass, wings, landing state and ramp outline but does not draw furniture. The semantic construction and contact graph remain independent of mesh LOD.

Measured during the 1536 × 864 Babylon/Chromium HD capture (2048² shadow map). Counts exclude the single context draw.

| Pose / LOD             | Vertices | Triangles | Geometry bytes | Material draws |
| ---------------------- | -------: | --------: | -------------: | -------------: |
| Flight / near          |   29,788 |    14,098 |        799,500 |             14 |
| Flight / mid           |   10,752 |     5,070 |        288,468 |             13 |
| Flight / far           |    2,484 |     1,154 |         66,540 |              7 |
| Receiving party / near |   32,496 |    15,276 |        871,560 |             14 |

The [focused suite](../../../../../tests/integration/assets/lambda.test.ts) checks 75 Gallery builds (six presets and two extreme recipes at all three LODs, plus 51 other combinations), rigid hinge radii, transparent forward rays, contact and optical clearance, deterministic materials-only edits, cancellation and malformed input. On fully lowered 13/15/18-step configurations it probes three lines across each tread, three stations per line and both sides of the nose lip for >1.86 m headroom. It samples a 1.78 × 0.56 m capsule against oriented box proxies along the approach, aisle and both cockpit routes, and checks actual render triangles in the passages. Stowing the stair blocks the approach again. Nine additional mesh probes (three nose dimensions at three LODs) check the raked profile, each forward eye ray, pod recesses and a clear 1.90 m high approach under the nose. This is geometry validation, not a live physics or mobile performance test.

From the repository root with dependencies and Playwright Chromium installed, use a **new** output directory:

```sh
npx vitest run tests/integration/assets/lambda.test.ts
SCENURGY_REVIEW_SCOPED=1 SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_WIDTH=1536 \
  node tools/provider-fixtures/asset-review.mjs /tmp/lambda-review \
  asset-packs/star-wars/spacecraft/ships/lambda/hd-review.json
```

## Near flight-deck geometry quality

The Models Geometry setting changes the front instrument banks and control grip
surfaces independently of the distance LOD and material tier. High gives the
shared fitted recess, edge profiles, sculpted grips and a low-frequency
readout. Ultra adds fastener heads, finer cosmetic readouts and grip rings.
Eco and Standard share the baseline; Mid, Far and interior-disabled geometries
are unchanged. The installed wing control, emitter owners and stock slots do
not change.

[Matched plan](geometry-review.json): pilot seat, Near and HD, identical camera
and exposure. Standard has 14,098 triangles and Ultra has 16,670; both have 14
geometry batches. These are per-preset native measurements, not a mobile
performance claim. The panel readouts are visual geometry, not telemetry.

![Lambda flight deck in Standard geometry](lambda-pilot-standard.jpg)
![Lambda flight deck in Ultra geometry](lambda-pilot-ultra.jpg)
