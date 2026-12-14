# Modular motorcycle

[Vehicles](../README.md) · [Builder requirements](../AGENTS.md) · [All 48 examples](thumbnails.jpg) · [Three detail levels](levels.jpg)

Open **Vehicles → Modular motorcycle** at `/models.html?model=vehicles%2Fmotorcycle`. Browse the contact sheet, then change any component. For example, start from **Pioneer**, change **Power unit** to electric and **Outrigger** to left. The exhaust controls disappear, actual cylinders and pipes disappear from the build and the pod changes sides. Switch back to a V engine to recover the previous exhaust choice. No changes to wheels or seating are required.

[![Motorcycle preset sheet](thumbnails.jpg)](thumbnails.jpg)

The visual starting points included a light orange competition single, an exposed black street bike, a vintage sprung front end with auxiliary lamps and whitewalls, silver/cyan and black/brass concepts and a comparison of road, touring and trail silhouettes. These are original procedural interpretations. No photos, logos, imported meshes or brand-specific dimensions enter the builder. The atlas uses near meshes and the [Gallery thumbnail rasterizer](../../../apps/client/gallery/rendering/thumbnail.ts), not the live lighting rig. It holds six columns of 300 × 180 cells in [preset order](presets.ts); changing a card requires regenerating its cell.

## Geometry quality at a fixed distance

Apex · Supersport, seed 201, **Near** distance and **HD** materials in the same Babylon.js studio, camera and viewport. The previous version assigned one normal per quad. Look at the reflection in the windscreen and the blue front mudguard.

| Before (faceted) | Ultra geometry (continuous highlights) |
| --- | --- |
| [![Before: blocky glints on clear plastic](apex-before.jpg)](apex-before.jpg) | [![Ultra: curved highlights on the blade and pane](apex-ultra.jpg)](apex-ultra.jpg) |

Select **Geometry** separately from the distance and material controls. The [sampling profiles](../fabrication/curves.ts) refine turned and swept surfaces, not the number of spokes or the physical mounting points. The [glass](cockpit.ts) uses the parametric surface derivatives at each corner; even Eco removes the discontinuity across neighbouring quads. High and Ultra at Near additionally roll the shoulders on the moulded nose and mirror surrounds. Folded side panels, flat end faces and lens edges keep their intentional creases.

| Apex · Near | Eco | Standard | High | Ultra |
| --- | ---: | ---: | ---: | ---: |
| Windscreen triangles | 96 | 320 | 768 | 1,920 |
| Whole motorcycle triangles | 24,916 | 30,692 | 37,516 | 45,532 |

At **Mid** the same controls select lower sampling budgets. At **Far** all four share one 5,352-triangle representation on this preset. In all twelve combinations this assembly keeps 413 parts, five attachments, two supports and five colliders. These counts describe this preset, not performance guarantees. The geometry control changes neither the saved construction recipe nor the material tier.

## One operation, independent choices

The [manifest](catalog.ts) provides type `motorcycles:Motorcycle`, design `motorcycles:road-and-trail-v1` and provider `motorcycles:modularMotorcycle`. The [worker](../worker-assets.ts) links it only for the exact pin. The [Gallery](gallery.ts) calls that provider; there is no separate preview geometry. A host can instead supply sparse pins to the normal registry prepare call:

```ts
const params = {
  frame: "stepThrough",
  fork: "springer",
  engine: "electric",
  drive: "belt",
  wheel: "wire",
  wirePairs: 27,
  sidecar: "left",
  pod: "passenger",
  luggage: "hardCases",
  scale: 1.35,
};
```

[Parameters](parameters.ts) defines 124 construction and finish fields with nine groups, plus the Gallery's seed and LOD in a tenth group. Forty-seven controls have conditional visibility. Hidden values are still validated and saved. Unknown keys, strings in place of numbers, out-of-range values, invalid choices and off-tick numbers are rejected. The 48 examples contain complete assignments; their names never enter the [builder](builder.ts).

- **Frame and stance:** wheelbase, clearance, five frame paths, tube diameter, rake, headstock, fork/boot style, swingarm, shocks, spring turns, foot controls, protection and stand.
- **Tyres and rims:** independent widths, radii and bead ratios; tread, course count, whitewalls, rim construction, spoke counts, lacing, sweep, stripe, brakes, rotor size and recess markings.
- **Engine and transmission:** single, inline two to six, V, flat twin or electric; case width, V angle, cooling, intake, final drive, silencer layout and dimensions.
- **Tank and body:** cover profiles, underseat depth, cap, knee pads, fairing coverage, vents, winglets, nose projection, graphics, mudguards and trim.
- **Seat and tail:** cushion size, height, shape, ribs, tail overhang and kick, pillion, backrest, grab rails and plate.
- **Cockpit and lighting:** bar shape, pullback, rise and span; guards, mirrors, instruments, screen curvature, height, slope and tint; main, auxiliary, running, indicator and rear lights, colour and emission.
- **Touring and sidecar:** bags, cases, lid height, carrier, trunk, left or right pod, occupancy, shell dimensions, glazing and spare.
- **Paint and trim:** independent lacquer, frame, accent, wheels, springs, callipers, fork, saddle, metal, engine and glass colours, coat and wear. Colours are integer RGB. The registration seed addresses a cosmetic plate draw, not an automatic restyle.

## Geometry and ownership

The right-handed metre frame has +Y up and +Z forward. X is negative on the left. Ground zero lies midway between the two main road contacts. Explicit width/diameter controls in mm are divided by 2,000 for half-width in metres. Ratios use percent; rake is in degrees from vertical. Apply uniform scale once to vertices, poses and dimensions.

[Layout](layout.ts) reserves both wheel discs, at least 400 mm for the drive and 40 mm at each end. Steering reach equals vertical travel times the tangent of rake. A wheelbase that would move the head behind its minimum setback expands; height and tail platform settings are also lower bounds. The outrigger moves outside the luggage and drive. The [frame](chassis.ts), [powertrain](power.ts), [body](body.ts), [wheels](wheels.ts), [cockpit](cockpit.ts) and [luggage](luggage.ts) share these datums. Transverse superellipses, annuli, tyre meridians, swept profiles and eye-to-eye springs are generated analytically; see [forms](forms.ts). Station fractions and visual stock sizes are artistic proportions, not engineering tolerances.

The [ledger](assembly.ts) assigns a stable owner path before geometry. [Construction](construction.ts) converts datums into parent-local poses, independent of paint and mesh order. Examples include `bike.front.rim.spoke47`, `bike.power.pack`, `bike.lighting.main.lens`, `bike.cockpit.screen` and `bike.pod.seat`. Each actual range binds a part, [substance and PBR appearance](materials.ts) and optical response. The screen transmits `1 - tint / 100`; other surfaces are opaque, including stylised rotor recesses. A shared range can represent a pattern such as chain pins. Individual spokes, tread blocks, fins, callipers, lenses, levers and plates remain separately addressable. An absent passenger or motor component supplies no phantom hit.

The [shared panel writer](../fabrication/panels.ts) counts only the requested level before allocating typed arrays and batches by finish. It emits exact semantic ranges, not an object per bolt. The pinned construction retains all three lists of hittable owners. The near level adds registration glyphs, fins, tread detail and switchgear; the middle reduces tessellation and omits microdetail; the far level simplifies springs to sleeves and removes tread, case fittings and the gauge cluster. Each preserves the main silhouette, screen, sockets, colliders and wheel contacts. The registry instruments preparation, replay, build and SDK validation. Cancellation, lease rejection and rechecking a detached construction precede publication.

[![Converted passenger outfit: near, medium, far](levels.jpg)](levels.jpg)

Rows are near, medium, far; columns are perspective, front, back, left, right, top and bottom. The 21 frames came from Chromium's real worker-backed **Save PNG** after changing the Pioneer to electric and increasing the battery rib count. Look for the same three road contacts and occupied space around the screen, seat, luggage, mirrors and pod. The plate loses its digit shapes after the near row; neither lower row invents a readable registration.

## Cost and checks

Representative public registry measurements on feature `street/parking/vehicle` at the indicated preset seeds. Each cell is **near / medium / far**. Plate strokes may change with the feature address.

| Assignment    | Triangles               | Vertices                 | Typed array bytes             | Finish batches | Exact owners    |
| ------------- | ----------------------- | ------------------------ | ----------------------------- | -------------- | --------------- |
| Apex, 201     | 30,692 / 12,840 / 5,352 | 68,988 / 28,416 / 11,904 | 1,839,864 / 759,024 / 317,808 | 22 / 21 / 21   | 401 / 213 / 152 |
| Pioneer, 206  | 39,836 / 16,132 / 6,112 | 88,484 / 35,832 / 13,842 | 2,362,632 / 956,760 / 368,880 | 20 / 18 / 17   | 519 / 279 / 244 |
| Obsidian, 237 | 25,916 / 11,092 / 4,176 | 57,628 / 24,232 / 9,228  | 1,538,568 / 648,120 / 246,528 | 20 / 19 / 18   | 176 / 146 / 92  |

Pioneer has 531 logical owners, 521 slots and 217,775 bytes of canonical construction JSON independent of resident mesh level. The builder caps near / medium / far at 125,000 / 67,000 / 33,000 triangles and 84 bytes per triangle worst-case, subject to tighter host limits. These are ceilings, not measurements of GPU residency. Work scales with requested parts, tessellation and emitted vertices; it does not depend on the number of presets. Preparation makes no triangle buffers.

Run from the repository root:

```sh
npm run test:builder -- --provider motorcycle
npx vitest run tests/unit/motorcycle-layout.test.ts tests/integration/assets/motorcycle*.test.ts
npx playwright test tests/browser/motorcycle.spec.ts --project=chromium-reference
```

- [Admission](../../../tests/unit/motorcycle-layout.test.ts): 256 generated assignments, clearance inequalities, parameter dependencies and invalid input.
- [Registry](../../../tests/integration/assets/motorcycle.test.ts): unrelated setting, cold replay, scaled tyre contacts, sockets, changed digest, resealed substitution, budgets, cancellation and indexed first-hit optics with optional parts removed.
- [Gallery](../../../tests/integration/assets/motorcycle-gallery.test.ts): 48 different colour-independent occupancy masks, 144 verified builds with decreasing bytes and triangles, 128 non-preset combinations plus a steep fastback regression.
- [Browser](../../../tests/browser/motorcycle.spec.ts): preset sheet, conditional controls, retained draft, worker-built LODs, seven views per level and provider inspection. On a headless host without peripheral services, set `SCENURGY_NO_GAMEPADS=1` to disable only gamepad discovery.

Scope: the signed asset has attachment targets, not an embedded game session. The separate Test drive host consumes the completed installation. Box proxies and conservative bounds are not exact collision or optical geometry. The demonstration does not spawn autonomous traffic. Highly unusual combinations can intersect visually; the checks are not a universal clearance proof. The browser evidence is desktop Chromium with software WebGL, not phone performance certification.

## What if the example names disappear?

The goal here is a stationary, independently placeable vehicle with a rider interface. A step-through utility bike with a left passenger pod and a single-seat full-fairing track bike use the same wheel, bearing, contact, material and socket contracts. Branches select actual equipment, not roles or examples. Removing a headlamp removes its indexed lens. A cargo box cannot supply a passenger port. Substituting a pod on an already sealed recipe is rejected even after recalculating its digest. The installed worker can list another compatible provider via its own exact manifest and link; this concrete editor continues to request the explicit motorcycle edition. Choosing that provider for abstract traffic roles and publishing a World placement remain the coordinator's responsibility, outside these direct-provider checks.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Modular motorcycle · Apex · Supersport**

![Modular motorcycle, Apex · Supersport, rendered in the asset inspector](../previews/hd/motorcycle.jpg)

## Live showroom fittings

Turn the front, rear and fitted sidecar wheels on their own spindles in Models.
Each slider covers 0–360°. [Vehicle drive](../fabrication/drive.ts) derives
their phases from one signed odometer using the actual scaled rolling radii.
Tyres, rims, spokes and brake rotors spin together; pins, guards and calipers follow the carriers without spinning.
Both equal-radius pulleys follow the rear wheel; the chain/belt path itself is static.
Fitted hand levers move independently at Near and Mid. Lift the fitted
side or centre stand partway to inspect its pivot, not to enter a riding
mode. These are retained presentation poses, not changes to signed World
physics. [Geometry checks](../../../tests/integration/assets/vehicle-fittings.test.ts)
exercise both stand designs and verify the shoe clears the ground.

## Test drive

[Running gear](running-gear.ts) uses the real inline tyre pair, plus the offset third contact only when a pod is installed. It keeps two-wheel balance separate from three-point support. The steering head turns the bars and fork; the front slider travels along the inclined stem. The rear arm swings around the frame pivot while the pin cancels its extra rotation. Chassis load, steering and signed road distance can all change in the same frame. A hardtail reserves just 9 mm of tyre compliance. This is a reduced handling model: no articulated chain tension or ragdoll dismount.

[Boarding](boarding.ts) reads the actual construction sockets. A solo saddle carries one rider, the extra pad carries a passenger, a passenger pod carries another, and a cargo pod never creates a seat. The sidecar adapter centres road stock and contact datums together, not the gallery card. The [animation layer](../../animations/kinematics/seated.ts) fits the forward lean once, keeps the head upright, places boots on the supplied footrests and tracks both grips through the full steering range. Only the disposable road build stows the stand and [adjusts reach](layout.ts) for stretched display frames (pullback, rake and, when needed, footboards). Extreme custom dimensions can still exceed anatomical reach; the sampler exposes hand residual in metres.

Wheel wear changes the affected carrier independently. Painted tank, fairing, tail and sidecar trim can deform and scuff; the installed lamps break locally without hiding unrelated surfaces sharing the same finish. [Mounted checks](../../../tests/integration/assets/drive-motorcycle.test.ts) exercise a sport bike, a pillion, passenger and freight outfits, a chopper, steering under simultaneous wheel travel, and lamp/paint repair.
