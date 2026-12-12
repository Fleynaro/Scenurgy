# Modular freight vehicles

[Vehicles](../README.md) · [SDK](../../../packages/asset-sdk/README.md) · [Builder requirements](../AGENTS.md)

One assignment describes a powered platform with an interchangeable [cab](cab/README.md), [chassis](chassis/README.md) and [body](bodies/README.md), plus up to two independently articulated followers. The [schema](parameters.ts) combines their local controls without any preset dispatch. All ranges include their endpoints. The code is authoritative for labels, units, steps, defaults, option IDs and dependencies. Sparse requests inherit defaults. Unknown controls, fractional counts, off-grid lengths, invalid colours and foreign design pins fail before fabrication.

## Fitting and coordinates

[Layout](layout.ts) works in right-handed metres, Y up, +Z forward, x = 0 at vehicle centre. The origin is the road below the front face of the cab. Widths and lengths precede the common scale. Nominal dimensions grow to accommodate physical minima. A bonnet, two rows or a berth increase the cab length when necessary. A short bed stretches for the wheel envelope. Steering and powered axle counts are bounded by the available axles. For 4×2, 4×4, 6×4, 6×6, 8×4 or 8×8 set the axle count to half the first number and driven count to half the second. Dual tyres do not change this notation. A lift request only affects an available non-driven pusher. The radius and pitch determine the minimum wheelbase. An inboard tyre width limit reserves a clear central frame tunnel.

A semitrailer requires a clear tractor deck. A mounted body uses a drawbar even when the saved preference is semi. A second trailer always has a drawbar. The frame behind the cab reserves the swept radius of a kingpin corner. Drawbars allow for hopper tip and the trailer corner projected onto its parent's longitudinal axis. Each unit is placed by rotating its local pin and subtracting that vector from the previous socket. This permits opposite joint angles without moving the preceding unit. The assembly is a static pose for inspection and placement. Dynamic steering and load simulation are out of scope.

Run `npx vitest run tests/unit/truck-layout.test.ts` for the [layout matrix](../../../tests/unit/truck-layout.test.ts).

## Shared fabrication

The [mesh writer](mesh.ts) sizes only the requested representation before allocating typed buffers. Each swatch owns one triangle stream across all units. A material change on the same part creates a separate surface slot and each part change opens a new contiguous range within that draw. Triangles are counterclockwise from outside. An outward reference corrects mirrored faces before rotating and scaling the assembly. The writer charges 24 bytes per XYZ/normal pair plus 2 or 4 bytes per index. A job over its allocation returns a budget failure before allocation. [Finishes](materials.ts) separate underlying material from the selected paint, dust, panel wear, clear coat, lamp power and glass transmission. [Couplings](joints.ts) seat drawbars, fifth wheels and kingpins on the actual [rail sections](chassis/running-gear.ts).
