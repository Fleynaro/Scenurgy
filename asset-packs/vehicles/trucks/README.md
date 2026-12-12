# Modular freight vehicles

[Vehicles](../README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Builder requirements](../AGENTS.md)

One assignment describes a powered platform with an interchangeable [cab](cab/README.md), [chassis](chassis/README.md) and [body](bodies/README.md), plus up to two independently articulated followers. The [schema](parameters.ts) combines their local controls without any preset dispatch. All ranges include their endpoints. The code is authoritative for labels, units, steps, defaults, option IDs and dependencies. Sparse requests inherit defaults. Unknown controls, fractional counts, off-grid lengths, invalid colours and foreign design pins fail before fabrication.

## Fitting and coordinates

[Layout](layout.ts) works in right-handed metres, Y up, +Z forward, x = 0 at vehicle centre. The origin is the road below the front face of the cab. Widths and lengths precede the common scale. Nominal dimensions grow to accommodate physical minima. A bonnet, two rows or a berth increase the cab length when necessary. A short bed stretches for the wheel envelope. Steering and powered axle counts are bounded by the available axles. For 4×2, 4×4, 6×4, 6×6, 8×4 or 8×8 set the axle count to half the first number and driven count to half the second. Dual tyres do not change this notation. A lift request only affects an available non-driven pusher. The radius and pitch determine the minimum wheelbase. An inboard tyre width limit reserves a clear central frame tunnel.

A semitrailer requires a clear tractor deck. A mounted body uses a drawbar even when the saved preference is semi. A second trailer always has a drawbar. The frame behind the cab reserves the swept radius of a kingpin corner. Drawbars allow for hopper tip and the trailer corner projected onto its parent's longitudinal axis. Each unit is placed by rotating its local pin and subtracting that vector from the previous socket. This permits opposite joint angles without moving the preceding unit. The assembly is a static pose for inspection and placement. Dynamic steering and load simulation are out of scope.

Run `npx vitest run tests/unit/truck-layout.test.ts` for the [layout matrix](../../../tests/unit/truck-layout.test.ts).

## Shared fabrication

The [mesh writer](mesh.ts) sizes only the requested representation before allocating typed buffers. Each swatch owns one triangle stream across all units. A material change on the same part creates a separate surface slot and each part change opens a new contiguous range within that draw. Triangles are counterclockwise from outside. An outward reference corrects mirrored faces before rotating and scaling the assembly. The writer charges 24 bytes per XYZ/normal pair plus 2 or 4 bytes per index. A job over its allocation returns a budget failure before allocation. [Finishes](materials.ts) separate underlying material from the selected paint, dust, panel wear, clear coat, lamp power and glass transmission. [Couplings](joints.ts) seat drawbars, fifth wheels and kingpins on the actual [rail sections](chassis/running-gear.ts).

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
