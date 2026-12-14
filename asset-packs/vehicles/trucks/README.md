# Modular freight vehicles

[Vehicles](../README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Builder requirements](../AGENTS.md)

One assignment describes a powered platform with an interchangeable [cab](cab/README.md), [chassis](chassis/README.md) and [body](bodies/README.md), plus up to two independently articulated followers. The [schema](parameters.ts) combines their local controls without any preset dispatch. All ranges include their endpoints. The code is authoritative for labels, units, steps, defaults, option IDs and dependencies. Sparse requests inherit defaults. Unknown controls, fractional counts, off-grid lengths, invalid colours and foreign design pins fail before fabrication.

## Fitting and coordinates

[Layout](layout.ts) works in right-handed metres, Y up, +Z forward, x = 0 at vehicle centre. The origin is the road below the front face of the cab. Widths and lengths precede the common scale. Nominal dimensions grow to accommodate physical minima. A bonnet, two rows or a berth increase the cab length when necessary. A short bed stretches for the wheel envelope. Steering and powered axle counts are bounded by the available axles. For 4×2, 4×4, 6×4, 6×6, 8×4 or 8×8 set the axle count to half the first number and driven count to half the second. Dual tyres do not change this notation. A lift request only affects an available non-driven pusher. The radius and pitch determine the minimum wheelbase. An inboard tyre width limit reserves a clear central frame tunnel.

A semitrailer requires a clear tractor deck. A mounted body uses a drawbar even when the saved preference is semi. A second trailer always has a drawbar. The frame behind the cab reserves the swept radius of a kingpin corner. Drawbars allow for hopper tip and the trailer corner projected onto its parent's longitudinal axis. Each unit is placed by rotating its local pin and subtracting that vector from the previous socket. This permits opposite joint angles without moving the preceding unit. The assembly is the bind pose for placement. Live trailer, mirror and road-wheel controls do not simulate steering or cargo loads.

Run `npx vitest run tests/unit/truck-layout.test.ts` for the [layout matrix](../../../tests/unit/truck-layout.test.ts).

## Shared fabrication

The [mesh writer](../fabrication/panels.ts) sizes only the requested representation before allocating typed buffers. Each swatch owns one triangle stream across all units. A material change on the same part creates a separate surface slot and each part change opens a new contiguous range within that draw. Triangles are counterclockwise from outside. An outward reference corrects mirrored faces before rotating and scaling the assembly. The writer charges 24 bytes per XYZ/normal pair plus 2 or 4 bytes per index. A job over its allocation returns a budget failure before allocation. [Finishes](materials.ts) separate underlying material from the selected paint, dust, panel wear, clear coat, lamp power and glass transmission. [Couplings](joints.ts) seat drawbars, fifth wheels and kingpins on the actual [rail sections](chassis/running-gear.ts).

[Construction](construction.ts) emits a stable part tree for the entire train. Plate and load details use the deterministic cosmetic seed. Material ranges map to named semantic surfaces even when only a handful of vertex buffers carry hundreds of identities. Only the cab glazing transmits light. Paired seats on the chassis and modules describe cab and body attachments. The kingpin and towing socket share a world-space centre even when the child frame turns. Wheel contacts are required only for grounded tyres. Independent spheres approximate tyre contact, boxes approximate the frame, house and lifted body envelope. Dynamic suspension, hinges, fracture simulation and component breakage are outside this kinematic recipe.

## Provider and replay

The [entry point](index.ts) links `trucks:modularTruck` in the [trucks 1.0.0 catalog](catalog.ts) for `trucks:Truck`, design `trucks:freight-v1`. Install the trucks namespace from the Vehicles family list. Loading the car pin alone retains the historical car provider. The [builder](builder.ts) uses the installation digest supplied at construction and keeps no state across jobs. A worker first validates the assigned controls, hashes the full seed address and seals the metadata. Build replays the same fabrication plan, checks construction equality, recipe digest and cancellation, then counts and emits only the requested LOD. A sparse request for a harvest truck can be as small as the following.

```json
{
  "cabStyle": "vintage",
  "bodyKind": "dropside",
  "timberBoards": true,
  "cargo": "crates",
  "axles": 2,
  "drivenAxles": 1
}
```

The [registry tests](../../../tests/integration/assets/truck.test.ts) run via `npm run test:builder -- --provider modular-truck`. They inspect actual wheel contacts, ports and slots, including a non-default scale and counter-rotated trailer, a crew cab with high windscreen rake, a five-aperture spoke regression and transverse first hits on the tank and doors. The renderer uses the gallery session's job spans and completion statistics. Geometry does no I/O, creates no secondary worker and retains no buffers after transfer. The host must explicitly install the catalog to instantiate a truck in a World. This pack does not add road traffic, a driving simulator or a special scene generation path.

## Workbench and gallery

Run `npm run dev`, open `/models.html?model=vehicles%2Fmodular-truck` and choose **Browse 48 presets**. The [workbench entry](gallery.ts) exposes 239 design inputs plus a registration seed and geometry detail. [Showroom assignments](presets.ts) contain the complete state of the same controls, including dormant values. Group filtering changes only their presentation. Switching from tanker to flatbed hides the tank controls. Restoring a tanker restores its stored section. A second tanker can keep those controls relevant while the first unit carries boxes.

![48 freight configurations in showroom order](thumbnails.jpg)

Choose a cab architecture and select **Truck body**. Choose **None** for an uncovered chassis or tractor. A van, curtainsider, refrigerator, container, tank, mixer, dropside, flatbed, dump box, timber rack, car carrier, recovery deck, compactor, fire equipment, expedition body or crane uses the same mounting path on any eligible unit. **Truck cargo** appears on open platforms. The 11 nonempty load choices include coils, hollow pipes, crates, logs, bulk and vehicles. **Trailer count** adds up to two followers. Each unit selects its own body, load, length, height and paint. The two trailers share width, tyre size and twin-wheel preference. Specialist details of like equipment, including compartment count, use train-wide controls. Each coupling angle is relative to the preceding frame and ranges from −32° to 32°.

For a swap test, open **Creamery**, choose the oval tank and change the body to **Carrier**. Turn off **Upper transport deck**. The car ramps remain and the trusses disappear. Change back to **Tanker** to confirm the oval choice. **Jetty** uses two containers on opposing pivots. Changing the second body to **Logging** and the second cargo to **Pipes** leaves the first container intact. Selecting **None** on a solo truck removes body surfaces and their optical targets.

## Measured representations

[Level comparison](levels.jpg) shows Copperline, Atlas, Creamery and Jetty from top to bottom. Each set of three rows follows near, medium and far. The columns are perspective, front, back, left, right, top and underside. The same native camera actions, studio lighting at 1.25 intensity and disabled grid produced the 730 × 456 source frames. The contact sheet scales these down. The [cab detail study](cab/inspection.jpg) and [running gear study](chassis/articulation.jpg) isolate the interior and underside.

| Configuration | Triangles near / mid / far | Geometry bytes near / mid / far | Batches near / mid / far | Parts | Slots | Construction JSON bytes |
| ------------- | -------------------------: | ------------------------------: | -----------------------: | ----: | ----: | ----------------------: |
| Copperline    |    43,922 / 14,260 / 5,186 |   2,534,124 / 829,848 / 302,508 |             25 / 22 / 22 |   398 |   639 |                 212,553 |
| Atlas         |    35,224 / 11,700 / 4,196 |   2,068,560 / 689,016 / 249,528 |             26 / 25 / 23 |   364 |   564 |                 187,012 |
| Creamery      |    36,600 / 11,764 / 4,028 |   2,115,600 / 689,400 / 235,656 |             25 / 23 / 23 |   362 |   540 |                 182,327 |
| Jetty         |   79,060 / 29,172 / 10,650 | 4,518,168 / 1,667,160 / 610,716 |             27 / 24 / 24 |   949 | 1,405 |                 510,046 |
| Outback       |  100,040 / 35,056 / 13,136 | 5,724,816 / 2,017,344 / 760,128 |             27 / 24 / 24 | 1,031 | 1,535 |                 549,204 |

Geometry counts the byte lengths of positions, normals and indices. Construction overhead is UTF-8 byte length of uncompressed `JSON.stringify(recipe.construction)`, independent of level. Batches count finish streams before lighting, shadow passes or selection overlays. Among the 48 presets the largest batch counts were 30, 29 and 26. Overpass had the largest construction at 1,130 parts and 555,713 bytes. The provider caps triangles at 240,000, 108,000 and 48,000 and storage at the smaller of 16 MiB or 84 bytes per allowed triangle. The byte lease covers geometry. These are desktop measurements. Physical mobile frame time and GPU residency remain unmeasured.

Run `npx vitest run tests/integration/assets/truck-gallery.test.ts` for the [144-build sweep](../../../tests/integration/assets/truck-gallery.test.ts). It projects indexed geometry with opaque glazing at 192 × 112, discards colour and the translucent contact shadow, and rejects identical masks. It also checks decreasing buffer size, stable part, port and collider counts, slot coverage and a long low mixer coupled to a short open transporter. The [registry fixtures](../../../tests/integration/assets/truck.test.ts) independently probe physical contacts and surface identity.

## Camera review and reproduction

Run `npm run test:browser -- truck.spec.ts` to build and open the real [browser test](../../../tests/browser/truck.spec.ts) in Chromium against dev and production workers. It loads the atlas, switches the body, toggles upper-deck visibility and checks the second-trailer controls. It saves 21 PNGs per profile for Jetty. The test requires different frames, decreasing triangle counts and the installed provider name. Inspect the exported images before accepting any new baseline. The initial desktop review used SwiftShader with the host gamepad probe disabled after a headless Chromium crash. This does not measure device input, physical mobile performance or dynamic road handling.

For a full inspection follow [showroom order](presets.ts) from the first tile. Each row in the following sheets uses the same near-level assignment in the [Babylon viewer](../../../apps/client/gallery/rendering/index.ts). Use the camera menu to select front, back, left, right, top and bottom. The grid was disabled. The original elevations used a 520 × 330 canvas and the same studio light as the perspective thumbnails. To reproduce the atlas, capture the near perspective at 730 × 456, trim each background, fit into 278 × 163 without stretching, centre on a 300 × 180 tile and concatenate in six columns. Background borders and shadows can vary by graphics backend.

| Preset rows, one-based       | Inspection focus                                                                                |
| ---------------------------- | ----------------------------------------------------------------------------------------------- |
| [1–12](orthographic-0.jpg)   | Bare chassis, cab proportions, box closures, tipping deck, axle setbacks and refrigerated nose  |
| [13–24](orthographic-12.jpg) | Coils, container, timber, open tubes, lifting rams, dump lip and mixer bearings                 |
| [25–36](orthographic-24.jpg) | Tank hoops, service lockers, packers, transporter trusses, recovery ramps and crane pivots      |
| [37–48](orthographic-36.jpg) | Expedition vents, long side skirts, turn clearance, adjacent unit envelopes and drawbar seating |

### Visual references

These external photographs informed proportions and equipment placement. The rendered sheets, geometry and materials in this directory are procedural outputs. No external artwork is fetched by the runtime.

| Study             | Photographic references                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cab and frame     | [European cab-over and American long-bonnet tractors](https://blogdocaminhoneiro.com/2024/04/por-que-os-caminhoes-americanos-e-europeus-sao-tao-diferentes/) · [ZIL-130](https://amozil.su/istoriya-zil130/) · [Electric tractor](https://www.autoblog.com/news/tesla-electric-semi-truck-elon-musk) · [Streamlined concept](https://www.ntv.com.tr/galeri/otomobil/mercedes-benzin-hidrojenle-calisan-tiri%2CUYEj1PyU1EWY-n70qZ9crQ)                                                                                                                                                                                                                                    |
| Local delivery    | [Isuzu Elf refrigeration units](https://www.isuzu.co.jp/product/elf/model/fr_van/) · [Medium-duty open deck](https://www.rushtruckcenters.com/truck-inventory/622896-isuzu-npr-hd) · [Short urban box van](https://www.getruck.net/detail/?car_no=QB-5740)                                                                                                                                                                                                                                                                                                                                                                                                               |
| Heavy haulage     | [Open-pit dump truck](https://www.stern.de/auto/news/autonome-grosslader-von-caterpillar-giganten-im-einsatz-30367140.html) · [Logging train](https://se.readly.com/magazines/trailer/2026-04-15/69de102bb9bc04a74739c52d) · [Tank semitrailer](https://chenglispecialautomobile.com/web/index.php?classid=201&id=1189&lanstr=fa&topclassid=19&wap=1) · [Multiple trailers](https://www.marstransportequipment.com.au/combinations) · [Curtainsider](https://hire.maunmotors.co.uk/hire-vehicle-midlands-nottingham-derby-sheffield/18t-curtain-side-truck-no-tail-lift-sleeper-cab/) · [Container haulage](https://schneiderjobs.com/truck-driving-jobs)                |
| Special equipment | [Rear-loading refuse truck](https://allegiancetrucks.com/mcneilus-rear-loader) · [Recovery deck](https://sevan-janssens.be/nl/over-ons) · [Fire service truck](https://www.smarttrucks.kz/catalog/avtomobili-dlya-mchs-i-silovyh-struktur/avtomobili-pozharno-spasatelnye) · [Mixer drum](https://www.tradewheel.com/p/concrete-truck-mixer-2890411/) · [Expedition body](https://www.autoweek.com/photos/g63098012/krug-expedition-bedrock-xt2-photos/) · [Vehicle transporter](https://www.allstatetostateautotransport.com/vehicle-shipping/) · [Truck-mounted crane](https://www.palfinger.com/kr/ko/your-business/transport-and-logistics/transport-logistics.html) |

### What if the assignment changes?

The gallery submits a flat assignment through the same provider entry as the registry. A vintage crew cab over a dropside and a low electric cab towing two different bodies reuse the wheel envelope, attachment solve, surface grouping and part addressing. A mounted mixer has no spare saddle space. The free choice of coupling then resolves to a drawbar. A third trailer or a fractional axle count fails schema admission. Installing the additional trucks catalog makes the provider discoverable to callers that pin it. An existing car-only catalog keeps its digest. An unrelated provider can be registered independently without editing the frame solver.

This verification covers the asset and gallery boundary. The generator does not infer a transport network, a driver or a navigation task from a request for cargo. The manual camera review and independent geometric probes cover the listed assignments. They cannot prove all possible intersections absent over the full continuous envelope.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Modular truck · Copperline · Highway 6×4**

![Modular truck, Copperline · Highway 6×4, rendered in the asset inspector](../previews/hd/modular-truck.jpg)

## Live showroom fittings

In Models, fold the left and right mirrors separately. The housing and
glass follow their mounting line together. On articulated builds the
first hitch swings the whole downstream train; the next hitch preserves
its relative angle. A semi uses the reserved fifth-wheel envelope. A
drawbar stops at the largest yaw that fits its built length, or has no
slider if it cannot swing. These poses do not drive the truck or change
its signed World colliders.

| Jetty · Containers, +20°                               | Same cab, first pin at −32°                                       |
| ------------------------------------------------------ | ----------------------------------------------------------------- |
| ![Cab and two trailers at rest](articulation-rest.jpg) | ![Same cab with the trailers swept right](articulation-swing.jpg) |

[Native HD check](../../../tests/browser/gallery-vehicle-fittings.spec.ts):
same camera, with the rear trailer continuing beyond the right edge at
maximum travel. Reset restores the original pixels without another
model build. [Geometry checks](../../../tests/integration/assets/vehicle-fittings.test.ts)
compare both trailers against an independently built pose at all three LODs.

### Rolling axles

Each tractor or follower has its own `drive/roll` stroke (0–360°). [Vehicle drive](../fabrication/drive.ts) samples all of them from a signed odometer in metres and each unit’s scaled radius. A raised pusher is not road-driven. Brake calipers, mudguards and suspension do not spin. On a swinging trailer each wheel inherits its actual beam’s live hitch transform. [Assembly checks](../../../tests/integration/assets/heavy-wheelsets.test.ts) combine reverse travel, different tyre sizes and both follower frames at all three LODs. No collision or force model is implied.

### Test drive

[Cab and running-gear installation](drive.ts) admits rigid trucks with a built
driving position. The wheel is calibrated to its visible rim; even the quarry
hauler retains a human-sized steering wheel. A real second cushion, the second
side of a bench or a rear crew row provides passenger places; a bunk is not a
seat. An elevated pusher bears no weight. Additional steer axles receive less
lock as their distance from the rear bogie decreases. Body and load dimensions
give a game estimate of mass and acceleration, not certified payload data.

Cab doors and an installed bonnet have individual collision leaves; axles,
steering and interior furniture are not folded as painted sheet. Trailers keep
their [Gallery coupling and wheel controls](showroom.ts) but do not claim a
rigid drive calibration. A hitch would need another simulated body.
