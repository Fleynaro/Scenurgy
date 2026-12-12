# Passenger decks and driver station

[Bus provider](../README.md) · [Vehicles](../../README.md) · [SDK](../../../../packages/asset-sdk/README.md) · [Construction and LOD requirements](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Visual reference goals](../../../../docs/images/README.md)

## Scope and call path

The bus worker calls [interior](index.ts) once per rigid section after
[layout](../layout.ts) resolves the floor planes, wheels and entrances.
It appends an assembly plan to [Bus](../mesh.ts). There is no second
provider, renderer, physics world or nested job here. The same construction
inventory drives the requested drawing, collision proxies and connection
points. All distances below are unscaled metres in a right-handed section
frame. +X is right, +Y up, Z runs from the front toward negative
stations at the rear. The pack applies scale and joint yaw once. No helper
keeps references after the worker returns its result.

[Controls](controls.ts) defines every minimum, maximum, default, step, wire
choice and visibility dependency for these four editor groups. Palette
overrides and the driver switch live in the [family schema](../parameters.ts).
The form stores hidden choices for later reuse. There is no dependence on
the name of the bus, route or preset. Only the luggage occupancy
decision hashes the seed, signed side and slot station. Visual cues come
from continuous transit grab rails, moulded shells, slatted timber seats,
opposing tour seats and baggage lockers. These are original stylized
constructions in the same local units as the
[truck cab](../../trucks/cab/README.md).

## Allocation and geometry

- [Planning](plan.ts) subtracts the left and right obstructions separately.
  Subtraction sorts the forbidden Z intervals in descending order, walks
  their union and returns positive gaps. This handles nested or overlapping
  cuts. Reversing the driver's side moves only the driving reservation.
  Each bank has an upper bound of zero to three seats per row. Width after
  lining, aisle and 52 mm pole allowances determines the realizable count.
  For 2+3 the aisle moves toward the pair, with its centre travel capped to
  keep the two banks on opposite sides. Row limit zero requests all complete
  cells. Other values cap each bank independently per deck and section.
  Standing space reserves additional room beside the specified entrance.
- [Slabs and stair flights](deck.ts) use the exact
  [entrance step depth](../sides/steps.ts), wheel casing and stair aperture
  as rectangular edge cuts. Between successive Z endpoints a single slab
  occupies the surviving width. Its box proxy leaves exactly the same gaps.
  The upper face is split laterally so an aisle hit gets its own semantic
  owner. The aisle narrows near a stair, cab or wheel casing. Non-slip
  standing mats occupy clear intervals only.
  Station differences below 0.1 mm are discarded as machining slivers.
  A sufficiently high slab can cross the tyres. Otherwise hollow cases
  cover them and displace the affected rows. One flight connects a two-deck
  train on its last section. Search minimizes distance from the selected
  position with a penalty for steepness. The platform guarantees a fallback
  behind the last axle. Missing levels or absence of a guaranteed bay are
  invariant violations and fail assembly.
- [Chairs](seats.ts) use a signed permutation of X and Z, so transverse and
  inward seats share one pan, inclined back and port construction. The
  recline shifts the back by height times the tangent of the requested
  angle. Seat pitch bounds that displacement before it can intrude into
  another row. The attachment is on the top plane of the pan. The slatted
  version uses an odd number of boards to support its centre. The driver
  chair shares the same geometry with a dedicated position and anchor.
- [Driver equipment](driver.ts) occupies a 1.25 m strip. The steering rim
  follows an orthonormal inclined plane. Dials, switches, pedals, validator,
  column, rim, spokes and partition glass have distinct addresses.
  [Overhead equipment](equipment.ts) allocates poles, handles and luggage
  bays independently per free interval. The ceiling lights share a lens
  material and do not introduce a dynamic light per fixture.
  [Camper fixtures](camper.ts) select the longest feasible left bay for a
  berth and the longest feasible right bay for a galley. A berth needs a
  1.86 m sleeping length. Either fixture is omitted if its minimum footprint
  cannot fit.

The deck root owns its floor pieces, wheel cases, staircase, driver
assembly and bank furniture. Each seat owns its pan, back and individual
fittings. A projection from the front window can hit its transmissive
glazing, a partition, and then an actual seat part with a separate opaque
surface slot. Shared finishes use indexed ranges, preserving these identities.
The assembly exposes **seat**, **driver** and **aisle** attachment datums. They do not
prove actor fit, load ratings, boarding, wheelchair access or usability of
the staircase. Proxies approximate the major solids. No passenger animation,
restraint mechanics or independent damage simulation is implemented.
Fracture and runtime readiness follow the parent provider.

## Detail, costs and validation

LOD0 includes handles, belts, pockets, stop buttons, grips, tapered backs and
instrument faces. LOD1 simplifies the chair outlines and rail sections,
retaining attachments, lights, racks and glazing. LOD2 retains deck
apertures, treads, major solids and the seat pans and backs. Ports and
collision evidence stay fixed throughout. Planning sorts the bounded
obstruction lists, sweeps slab breakpoints against those lists and emits
one inventory entry per component. With n cuts, slab preparation is
quadratic in n, independent of tessellation. Mesh work is linear in emitted
facets. Budget enforcement is shared with the exterior at the writer.

Interior only, seed 941, default controls, measured from the packed output
of the shared panel writer before adding the exterior. The 26 passenger
seats and driver use 249 semantic parts including equipment and deck groups.

| LOD | Vertices | Triangles | Buffer bytes | Surface ranges | Materials |
| --- | -------: | --------: | -----------: | -------------: | --------: |
| 0   |    12324 |      5994 |       331740 |            303 |        16 |
| 1   |     4540 |      2222 |       122292 |            204 |        14 |
| 2   |     1944 |       972 |        52488 |             86 |         6 |

Run `npm exec vitest run tests/unit/bus-interior.test.ts` from the repository
root. [Independent tests](../../../../tests/unit/bus-interior.test.ts)
cover 128 size and interference combinations, asymmetric counts and row
limits, a right-hand-drive inward-facing double deck with doors on both
sides, a three-section coach and a camper. The staircase test checks the
actual rendered slab spans and separate proxy footprints at every level.
A second geometry probe checks signed triangle edge functions at every
seat and aisle port, then displaces the same point by 20 mm and demands
a miss. The [parent](../README.md) owns full-bus validation and visual captures.

**What if?** The same interval calculation handles a narrow chassis, a
clear coach floor and a double deck. A standing driverless vehicle derives
no seats or seat ports. An out-of-range column count is rejected by the
shared decoder. Installing another vehicle provider changes its pack
registration, leaving this private construction helper and the semantic
kernel unchanged. These checks concern one vehicle and provide no evidence
of world-scale goal closure, actor traversal or mobile frame rates.
