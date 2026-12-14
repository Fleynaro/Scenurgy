# Locomotive and overhead equipment

[Train provider](../README.md) · [Vehicle requirements](../../AGENTS.md) · [Construction](../../../../packages/asset-sdk/README.md) · [Semantic vision](../../../../docs/SEMANTIC_VISION_PLAN.md#3-builder-output-and-semantic-surface-attribution)

This is the train provider's worker-local fabrication stage. [Controls](controls.ts) owns the editable domains, applicability and component vocabulary. Distances are right-handed car-local metres above rail level. Positive Z points towards the driving end, positive Y up. Only the train layout and mesh writer apply reversal and translation. No presets, rendering state, worker resources or scene-specific dispatch belong here.

## Design checks

In a narrow-gauge steam unit with the minimum coupled axle count on a long frame, wheel bottoms must still coincide with rail contacts. A short tram with a pair of diamond collectors must reserve the nose and preserve the roof mounting coordinates even with folded collectors. These independent checks exercise two shared constraints. Equipment partitions a resolved envelope and none of its mounting or contact coordinates depends on tessellation. Each subsystem declares actual parts before the draw pass. Geometry simplification can remove optional fittings but cannot reassign a contact to another part.

## Proportion studies

The owner's photograph of a passenger electric unit informed the deep red front, dark header, paired low light wells and central high projector. Additional reference views include the [Kolomna EP2K](https://commons.wikimedia.org/wiki/File:EP2K-500.jpg), [TEP70BS](https://railgallery.ru/photo/152355/), [TEM2](https://railgallery.ru/photo/114545/), [wide-cab ES44C4](https://www.railpictures.net/photo/735512/) and [Flying Scotsman](https://blog.railwaymuseum.org.uk/many-guises-of-flying-scotsman/). The meshes are original procedural designs. No photographic texture, logo or third-party model is embedded.

## Ownership and construction

[Entry points](index.ts) append local part declarations to one [Car](../mesh.ts). The caller invokes `locomotive(car)` on a power unit or tender and independently installs `roofEquipment(car)` on suitable roofs. The latter also works on passenger bodies. [Formation](../formation.ts) resolves lengths, independent overrides, reversal and curved placement before fabrication. The [train construction pass](../construction.ts) owns world-relative poses, conservative kinematic collision proxies, rigid fracture policy and stable levels. These functions allocate no GPU objects and never start workers. [The shared writer](../../fabrication/panels.ts) checks cancellation and sizes the selected level before allocating typed buffers.

| Component                             | Construction and parameter effects                                                                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Cab](cab.ts)                         | Side bays stop behind the maximum setback of the rounded face. The upper corners retreat together across the windshield and roof. One, two or three forward panes are bounded by actual seals. Driving seats, cushions, handles, lamps, mirrors and gauges have separate owners. Steam keeps a split front and a firebox. The other units support desk, horn, visor, rake and mirror choices.                                                  |
| [Stock profiles](metal.ts)            | Ring sweeps use axial offset and radius in metres. A signed axis preserves the same meridional section on opposing ends. A zero radius closes the section with a triangle fan. A panel aperture uses concentric superellipses, a raised seal and a transmissive opening. No painted wall spans the glass. Stripe stations stay below the first cooling cell.                                                                                   |
| [Machine room](machinery.ts)          | Electric and diesel bodies share a central bay between two cabs. An American road unit has a low nose and long rear hood. A shunter reverses the hood proportions. Exposed engine compartments support 1–9 intake groups, 3–16 blades per group and a sealed alternative. Exhausts and 0–5 fans occupy separate roof intervals. Shorter bays contract individual fittings before changing counts.                                              |
| [Steam running gear](running-gear.ts) | A narrow backbone clears both wheel planes. The driver interval excludes the cab, leading truck and end beams. Radius cannot exceed half a pitch less 34 mm. The tread has a bottom vertex on both sides of its centreline at every level. Two to six axles share a crank displacement on each side. Opposing pins differ by 90°. A column and slider meet the connecting rod at the positive square root of the remaining squared rod length. |
| [Steam plant](steam.ts)               | The splash boards clear the driver crowns by 35 mm or more. They carry a circular boiler saddle, separate smokebox, front apron, dome bays, optional bell, pipes, deflectors and pilot. Each clamp, band and door dog has a stable occurrence address.                                                                                                                                                                                         |
| [Tender](tender.ts)                   | A water tank carries an open bin or an oil reservoir. The coal surface uses a bounded ridge and seeded perturbations. Its edges meet the bin walls. Zero load and an empty bunker have no coal surfaces.                                                                                                                                                                                                                                       |
| [Roof equipment](roof.ts)             | A short driving trailer reserves the forward 46% for the nose. Outer bays support one or two diamond frames, single arms or trolley poles. Four individual insulators per base meet the roof. A lifted contact rises 0.45–1.65 m above the base. Its position depends on the assigned state. A separate middle interval admits up to three ventilation packs.                                                                                  |

The [69 local controls](controls.ts) supply the exact initial values, numeric grids, option spellings and visibility rules to the [parent schema](../parameters.ts). An unlabelled percentage interpolates inside a feasible envelope. A nominal size may saturate at a short bay's clearance limit. Counts are integer controls. For example, the following partial request fits six coupled axles on a shortened frame and adds a separate oil tender.

```json
{
  "kind": "steam",
  "length": 12,
  "gauge": 1,
  "driverCount": 6,
  "driverSpokes": 16,
  "driverPhase": 90,
  "tender": true,
  "tenderLoad": "oil"
}
```

An off-grid crank angle or excess axle count fails parameter admission. The train host rejects exhausted budgets. It never substitutes another requested level. The linkage describes one static pose. This stage does not simulate steam pressure, dynamic suspension, moving doors, overhead-wire engagement, passenger traversal or rail adhesion. The explicit seat, door, roof and rail ports identify physical datums. A collider is a conservative envelope. Fine optical queries follow actual indexed ranges and [material roles](../materials.ts).

## Verification and cost

Run `npx vitest run tests/unit/train-power.test.ts` from the repository root for the integrated checks. They exercise both held-out arrangements above, real wheel contact edges and independent projected triangle hits through a panoramic and a triple windshield. Disabling the collector removes its insulators. Removing the fuel removes the coal. Other checks reject a fractional axle and excessive rise.

The local sweep exercised 120 assemblies across all three levels, including the shortest and longest frames, small and large gauges, seal and vent variants and rotated frames. The SDK geometry check read the emitted positions, normals, triangle winding, material ranges and declared visible owners. An additional one-control-at-a-time check changed each of the 69 active controls in a compatible family and compared material and position digests. This checks variation in the fabrication stage only. It establishes neither a mobile performance profile nor a scene-wide generation guarantee.

The following isolated default costs exclude the parent's chassis and coupling gear. The electric figure includes both collectors. The steam figure includes its own wheelsets. The drawing cost is linear in the number of declared surfaces and their bounded subdivisions. Near levels retain spokes, detailed instruments, pipe clamps and blade geometry. Medium drops fine attachments and reduces circular sampling. Far retains contact edges, major apertures and body silhouettes. Coarse solids replace small openings between wheel spokes. No coarse surface claims a hit on a missing spoke.

| Assembly             | Parts | Triangles near / medium / far | Buffer bytes near / medium / far |
| -------------------- | ----: | ----------------------------: | -------------------------------: |
| Electric             |   289 |        10,004 / 4,480 / 1,628 |       567,240 / 256,272 / 96,408 |
| Steam                |   330 |        13,041 / 6,939 / 1,647 |       729,966 / 388,122 / 96,498 |
| Tender               |    34 |               972 / 652 / 196 |         62,472 / 38,856 / 12,312 |
| Diesel               |   286 |         9,848 / 4,518 / 1,356 |       557,184 / 256,740 / 79,704 |
| Shunter or road unit |   264 |           7,623 / 3,581 / 881 |       429,282 / 202,326 / 52,206 |

## Visual review

[Review sheet](review.jpg) shows the complete LOD0 model, a cab or bunker detail and the forward elevation. The six rows follow the requests below. Each was generated separately with seed 171, daylight intensity 1, no grid, no auto-rotation, Babylon gallery rendering in headless Chromium and a 712 × 414 viewport before cropping. The whole-car perspective uses azimuth 0.775 and elevation 0.247 radians relative to the body. The close view uses 0.83 and 0.174 radians at 11.35 m from a point 23.1% of the length behind the front, capped at 3.65 m, and 28.2% of the body height above the deck.

```ts
const examples = [
  {
    kind: "electric",
    length: 19,
    gauge: 1.52,
    axles: 3,
    bodyPaint: 0xe62632,
    secondaryPaint: 0xcbccd1,
    accentPaint: 0xf2eee6,
    tint: 74,
  },
  {
    kind: "steam",
    length: 14.8,
    era: "classic",
    bodyPaint: 0x154b3f,
    roofPaint: 0x182829,
    accentPaint: 0xce992c,
    framePaint: 0x3f4241,
    boilerTrim: "brass",
    tint: 63,
  },
  {
    kind: "tender",
    tenderLength: 10,
    bodyPaint: 0x154b3f,
    roofPaint: 0x182829,
    accentPaint: 0xce992c,
    era: "classic",
    livery: "racing",
    coalLevel: 98,
    stripeHeight: 47,
  },
  {
    kind: "diesel",
    length: 17.5,
    axles: 3,
    bodyPaint: 0x236987,
    accentPaint: 0xffb92b,
    secondaryPaint: 0xd6e2cd,
    locoWindowShape: "round",
    livery: "band",
    locoVentStyle: "vertical",
    locoPanes: "triple",
    tint: 66,
    era: "classic",
  },
  {
    kind: "shunter",
    length: 14,
    bodyPaint: 0x48705f,
    roofPaint: 0x424948,
    accentPaint: 0xffd341,
    hoodHeight: 50,
    locoRadius: 14,
    hoodPosition: 66,
    locoFans: 2,
    locoStacks: 1,
    locoLights: "single",
    tint: 71,
  },
  {
    kind: "american",
    length: 19.8,
    axles: 3,
    bodyPaint: 0xf8821b,
    secondaryPaint: 0x203453,
    accentPaint: 0xf7d44e,
    livery: "band",
    hoodPosition: 14,
    hoodHeight: 74,
    locoRadius: 15,
    locoHorns: 5,
    hoodRailBars: 3,
    tint: 63,
  },
];
```

The initial inspection also covered all four sides, roof, underside, close and three matched perspective levels per family. It exposed an interrupted cab stripe, a gap behind the tender plate and visible gaps in the conventional truck bracing. The retained near views follow the corrections. The coarser levels and remaining orthographic views were reviewed before the final plate and truck changes. These are artist-scale proportions with static equipment. No comparison implies dimensional certification of a real prototype.
