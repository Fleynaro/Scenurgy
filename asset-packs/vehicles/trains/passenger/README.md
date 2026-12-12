# Passenger rolling stock

[Rail vehicles](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Builder architecture](../../../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [Optical surfaces](../../../../docs/SEMANTIC_VISION_PLAN.md)

This branch of the rail provider defines car body styles, multiple-unit driving ends and passenger accommodation. The parent owns the formation, wheelsets, track, body transforms, material palette, metadata writer and all SDK calls. Body recipes use right-handed car-local metres, with X across the track, Y up from rail level and Z towards the driving end. A reversal rotates the whole local frame.

## Inspector contract

[Controls and role vocabulary](controls.ts) define the 73 fields, initial values, inclusive limits, steps, units, select alternatives and conditional visibility for a single formation. Applicability is the union of its vehicles. Hiding a control keeps its assignment available when a matching car returns. All measurements precede uniform scale. Percentages describe the usable styling interval within the current body. Widths and pitches marked nominal allow for a whole number of openings between doors. Door count zero selects the service default. Demands larger than the available space are bounded by the clear body run.

| Group                   | Purpose                                                                                             |
| ----------------------- | --------------------------------------------------------------------------------------------------- |
| Passenger shell         | Shoulder ellipse, gutter, roof, skirt, fluting, pinstripe, gangway closure and end markers          |
| Passenger glazing       | Bay pitch, aperture proportions, corner radius, frame, ribbon, bars, curtains and shades            |
| Boarding                | Vestibule count, distribution and dimensions, leaves, finish, glazing, rails and passenger controls |
| Driving trailer         | Profile, nose proportions, mask, windshield divisions, wipers, lamps, hatch, route and driving desk |
| Passenger accommodation | Floor and ceiling treatments, row pattern, furniture dimensions, luggage storage and straps         |
| Special accommodation   | Upper floor and stair, compartments, berths, restaurant fittings and baggage shelves                |

A single layout must supply both the physical openings and access or seat datums before any tessellation choice. A short express body with many wide doors and a long bi-level car with sparse individual seats exercise the same partition. The baggage configuration has no passenger seat claim. A visibility rule grants neither a gameplay interaction nor proof of a navigable route.

## Visual study

The three supplied photographs suggest a straight fluted sleeper waist, a white swept cab with a dark curved screen and a low urban tram with a continuous side ribbon. Additional proportion references include the [Velaro front and side transition](https://kolejowyportal.pl/siemens-mobility-pokazal-na-innotrans-pierwszy-szybki-pociag-velaro-dla-egiptu/), [T9 panoramic windshield](https://saguez-and-partners.com/en/projets/tramway-t9) and [MÁV KISS staircase and handrails](https://www.mavcsoport.hu/mav-szemelyszallitas/kepgaleria/utazas-csaladdal-kiss). No reference artwork or manufacturer insignia is loaded at runtime.

[![Six near-level elevations of four passenger vehicles](review-exterior.jpg)](review-exterior.jpg)

[![Three detail levels, perspective, detail and interior views](review-levels.jpg)](review-levels.jpg)

The [showroom adapter](../showroom.ts) built each complete vehicle from one sparse request with seed 171. The [gallery viewer](../../../../apps/client/gallery/rendering/index.ts) captured 480 × 280 images in headless Chromium with software WebGL, daylight at intensity 1 and no grid. The first sheet uses its six named axial views. The second compares the three levels at azimuth 0.775 and elevation 0.247 radians with automatic framing. Its last three columns use LOD 0. The detail camera looks at the leading quarter and the interior camera looks down the aisle, offset into the sleeper's right corridor.

The first review showed an overly deep express windscreen, a gap under the bonnet and dark end lamp backs flickering through the saloon wall. The revised sweep raises the sill on slender profiles, returns the chin to the side skirts and closes the marker bezels against the existing wall. The new views preserve the broad livery and principal glass at distance. Expect a clearer view through the far vehicle when the seats drop out. At very close range the upholstery and small signs are deliberately simple.

<details>
<summary>Reproduce the four requests in sheet order</summary>

Pass each object separately to `buildTrain(request, level, 171)`. All colours are packed sRGB integers. For the close views, use azimuth 0.83, elevation 0.174, radius 11.35 m and a target 28.2% of the body height above the floor, inset from the leading end by the lesser of 3.65 m and 23.1% of length. Interior views use azimuth π/2, elevation 0.018 and radius 3.2 m. Target 1.37 m above the floor and 19% of length aft of centre. The sleeper targets world point `[1, 2.6, -12.4]`.

```json
[
  {
    "kind": "express",
    "length": 24,
    "bodyPaint": 15001836,
    "secondaryPaint": 2635579,
    "accentPaint": 2650030,
    "livery": "swoop",
    "coachSkirt": "secondary",
    "coachRoof": "body",
    "doorFinish": "body",
    "windowPitch": 1.4,
    "windowRound": 86,
    "windowRibbon": "black",
    "coachDoors": 1,
    "buffers": false,
    "tint": 69,
    "unitTip": 56,
    "unitGlassWidth": 74,
    "unitGlassHeight": 63,
    "coachPinstripe": false,
    "seatHeadrests": false,
    "skirtColour": "secondary",
    "skirts": "partial",
    "windowWidth": 82,
    "doorLeaves": "single"
  },
  {
    "kind": "tram",
    "length": 14,
    "bodyPaint": 14903076,
    "secondaryPaint": 1468079,
    "accentPaint": 1665979,
    "livery": "band",
    "unitGlassHeight": 100,
    "unitGlassWidth": 95,
    "unitBow": 30,
    "windowWidth": 95,
    "windowHeight": 95,
    "windowSill": 22,
    "doorGlazing": "full",
    "coachStraps": true,
    "buffers": false,
    "coachRoof": "secondary",
    "unitApron": "body",
    "coachRacks": false,
    "skirts": "full",
    "skirtColour": "body",
    "tint": 68,
    "unitLamps": "blade",
    "unitSeam": false
  },
  {
    "kind": "sleeper",
    "bodyPaint": 12830407,
    "secondaryPaint": 8751500,
    "accentPaint": 13050661,
    "coachFlutes": 4,
    "windowFrame": "chrome",
    "windowDividers": "transom",
    "windowCurtains": "gathered",
    "doorLeaves": "single",
    "coachRoof": "steel",
    "windowWidth": 42,
    "windowHeight": 46,
    "doorGlazing": "short",
    "coachDoorWidth": 0.97,
    "coachSeats": "single",
    "coachFloor": "wood"
  },
  {
    "kind": "doubleDeck",
    "bodyPaint": 16379607,
    "secondaryPaint": 2245493,
    "accentPaint": 14044721,
    "windowRibbon": "secondary",
    "doorFinish": "accent",
    "coachSeats": "twoPlusOne",
    "seatDirection": "centre",
    "seatPaint": 4091001,
    "stairSide": "left",
    "coachFloor": "wood",
    "windowHeight": 74
  }
]
```

</details>

## Fabrication

The [entry point](index.ts) appends declarations to a single, already resolved rail member. Only the requested level is drawn. The [shared writer](../../fabrication/panels.ts) batches by finish while retaining each primitive's part and surface binding. A part such as `coach.right.wall1.w0` has its own glazing slot and a distinct child `.bead`. The parent [material palette](../materials.ts) controls optical response. Cab and body proxies give broad occupancy estimates. Use the triangles and their slots for optical probes.

1. [Layout](layout.ts) gives the cab and chassis the same plane of intersection. Driving ends occupy 1.58–10.5 m and at most 46% of the length. The remaining stock reserves two 210 mm end posts and one usable interval for the service. Additional doors require their width plus a nominal 430 mm post. When a uniform division would consume the stair or berth bay, redistribute the excess from the other intervals.
2. [Shell](shell.ts) and [boarding](boarding.ts) share the resulting cuts. The roof rolls from an elliptical shoulder to a flat centre at least half the body width. Wall strips, doors, end plates and window openings meet at the same stations. [Glazing](glazing.ts) reuses each sampled aperture boundary for the bead and a glass insert 16 mm inboard. The surrounding sheet stops at the aperture. A blank gangway removes its leaf, access port and end markers.
3. [Cab](nose.ts) sweeps a half ellipse from one side to the other. Its lower quadratic undercut meets a cubic Hermite curve at the tip. Lateral taper varies with the longitudinal reach, preserving the straight seams. The upper return uses the same roof ellipse as the saloon. [Driving equipment](driving.ts) samples those coordinates again for lamp bezels, blades, graphics and the hatch. A car without a driving assignment keeps the whole run for passengers or baggage.
4. [Saloon](interior.ts) fits rows or longitudinal seating into the usable intervals. [Special accommodation](accommodation.ts) supplies restaurant tables, transverse berths beside a corridor, luggage shelves and the upper stair opening. The stair reserves 3.25 m for a 2.6 m flight with equal rises of at most 197 mm. Its last tread top meets the upper floor. Entry and seat ports remain at the same local positions across all visual levels.

## Measurements and checks

For the following measurements, resolve one default member of each kind, call `passenger` on an empty car, then render that car with `Pen(level)`. The [SDK checker](../../../../packages/asset-sdk/check-geometry.ts) measures geometry. Each cell lists levels 0 / 1 / 2. These isolated measurements exclude chassis, trucks, power equipment and couplers. Range bytes count the UTF-8 JSON encoding of all batch surface arrays, excluding part and port inventories.

| Body     | Triangles          | Vertices             | Geometry bytes          | Batches      | Ranges          | Range bytes           |
| -------- | ------------------ | -------------------- | ----------------------- | ------------ | --------------- | --------------------- |
| Coach    | 5706 / 3474 / 578  | 12760 / 7472 / 1156  | 340476 / 200172 / 31212 | 17 / 15 / 8  | 311 / 227 / 94  | 27015 / 19280 / 7833  |
| Express  | 8844 / 4588 / 1060 | 19194 / 9844 / 2236  | 513720 / 263784 / 60024 | 20 / 18 / 12 | 274 / 214 / 101 | 23458 / 17983 / 8296  |
| Tram     | 9452 / 5516 / 1152 | 20894 / 11944 / 2472 | 558168 / 319752 / 66240 | 19 / 18 / 13 | 296 / 290 / 129 | 25213 / 24605 / 10678 |
| Bi-level | 9290 / 5738 / 910  | 20748 / 12292 / 1820 | 553692 / 329436 / 49140 | 17 / 15 / 8  | 514 / 364 / 141 | 45001 / 31198 / 11782 |

Window corners use 4 / 1 / 0 arc segments, shoulder rolls 9 / 5 / 3 and cab lamp rings 20 / 12 / 6. Seats remain at the middle level. Distant geometry retains the apertures and principal exterior finishes, with finer furniture and equipment omitted. Complete vehicles in the review sheets respectively used 16136 / 7552 / 2020, 14698 / 6506 / 1868, 11646 / 4842 / 1082 and 14786 / 7426 / 1470 triangles. These counts describe these examples only.

Run `npx vitest run tests/unit/train-passenger.test.ts` for the [public API regressions](../../../../tests/unit/train-passenger.test.ts). One test intersects actual triangles at each level to distinguish panes from solid backing, seat pins from empty space and red lenses from the wall behind them. Others check stair contacts and vestibule clearance, mixed roles, reversal, repeated members and rejected demand. Run `npm run typecheck` and `npx eslint asset-packs/vehicles/trains/passenger tests/unit/train-passenger.test.ts` for static checks.

A local development sweep checked unique hierarchical part IDs, registered types, required part coverage, SDK geometry validity and decreasing triangle counts for all 14 default bodies and 140 combinations of style choices and dimension endpoints. All 462 levels passed. The largest observed body counts were 26930 / 13954 / 2158 triangles. The sweep used alternating 10 m and 30 m lengths, widths 2.3 m and 3.5 m, and selector or endpoint samples from a 32-bit linear congruential generator seeded at 100371. This sample gives neither a worst-case bound nor a mobile performance estimate.

## What if? review

The task is to partition one resolved envelope among a cab, entrances, apertures and service fittings. A short reversed needle cab with a triple screen and maximum-width doors shares the same placement rules as a 30 m bi-level car with six doors. The 10 m bi-level test fits only two such doors while preserving its stair. Seven requested doors fail schema validation. The mixed test removes a driving assignment, rack count, second berth tier and counter independently and checks that their fittings disappear. Only geometric profiles and service-specific fittings need distinct algorithms. Neither view names nor preset identities affect the construction.

An additional compatible rail provider enters through the parent registry. Explicit provider pins and the upstream choice of required vehicles remain outside this fabrication step. These tests establish bounded local composition and measured surface coverage. They leave goal discovery, supplier retries, World publication, moving doors, walkability and observer recognition to their respective systems.
