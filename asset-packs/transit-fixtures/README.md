# Transit fixtures

[Asset packs](../README.md) · [Rules](AGENTS.md) · [SDK contract](../../packages/asset-sdk/README.md) · [Controls and drawing](construction/README.md) · [Integration matrix](../../tests/integration/assets/transit-fixtures.test.ts)

Eight independent builders, 32 editable examples. No facility graph, station, pier, route, terrain, floor cut, vehicle, automation or internal placement solver. The stair hood surrounds an empty aperture. The platform is a single piece; the screen and access gate are separate fixtures with measured initial poses. The mooring cleat and rubber fender each stand alone. Placement uses an independently installed host contract.

## Objects

| Family    | Builder                                            | Controls excluding LOD | Default triangles near / mid / far |
| --------- | -------------------------------------------------- | ---------------------- | ---------------------------------- |
| Passenger | [Stair entrance hood](stair-hood/README.md)        | 26                     | 6984 / 2832 / 860                  |
| Passenger | [Platform edge unit](platform-edge/README.md)      | 23                     | 4060 / 2016 / 240                  |
| Passenger | [Swing fare gate](fare-gate/README.md)             | 24                     | 5616 / 2448 / 304                  |
| Passenger | [Ticket dispenser](ticket-machine/README.md)       | 25                     | 3404 / 1332 / 168                  |
| Passenger | [Platform screen doors](platform-screen/README.md) | 23                     | 3020 / 1164 / 408                  |
| Parking   | [Parking wheel stop](wheel-stop/README.md)         | 20                     | 584 / 328 / 168                    |
| Harbour   | [Quay fender](dock-fender/README.md)               | 17                     | 2904 / 1176 / 536                  |
| Harbour   | [Mooring cleat](mooring-cleat/README.md)           | 17                     | 2124 / 924 / 300                   |

## Close-up geometry in Models

Use **LOD → Near**, then switch **Geometry** independently of the material
setting. Standard is unchanged; Eco retains the same moving and lit parts.
High and Ultra add real sections and hardware. Mid and Far keep the original
buffers regardless of the requested profile.

The figures below are for the first preset of each builder at Near. Bytes
include positions, normals and indices only. Batches count provider material
draws at Ultra, before runtime partitioning for motions and lights.

| Builder | Triangles Eco / Standard / High / Ultra | Bytes Eco / Ultra | Batches | Close-up features |
| --- | ---: | ---: | ---: | --- |
| Fare gate | 4016 / 5616 / 11520 / 21392 | 137376 / 739680 | 7 | Reader seals, cast tap marks, indicator surrounds, paddle clamps |
| Ticket machine | 2412 / 3404 / 8088 / 12480 | 77256 / 324288 | 6 | Key wells, raised home key, slot lips, drawer, vent blades |
| Platform screen | 1740 / 3020 / 6924 / 11132 | 72072 / 359592 | 6 | Motor hatches, glazing stops, pull ferrules, fixed and moving shoes |
| Stair hood | 4168 / 6984 / 14324 / 24268 | 147504 / 729096 | 6 | Rolled arch edges, glazing caps, beam saddles |
| Platform edge | 3420 / 4060 / 6948 / 9492 | 144360 / 438840 | 4 | Jointed nosing facings, drain collars, tactile caps |
| Wheel stop | 360 / 584 / 2464 / 3408 | 17712 / 114528 | 4 | Backed reflectors conforming to the ramp, bolt seats |
| Dock fender | 1768 / 2904 / 6360 / 10536 | 96048 / 483696 | 4 | Raised rubber cheek rings around an unobstructed bore |
| Mooring cleat | 1468 / 2124 / 4476 / 6716 | 89640 / 358248 | 3 | Turned shoulders, end plugs and slotted bolt heads |

The two transit suites cover the 32 presets and 32 parameter-boundary
combinations across all four Near profiles. Largest measured totals across
the matrix: 33,952 triangles and 1,079,016 bytes (different fixtures). The
retained-pose comparison checks the entire moving and fixed mesh, including
the Ultra trims, at five headings. This tests display motion, not collision
or fare logic. See [construction](construction/README.md) for deployment scope.

## Entry points

The [public package](package.json) exports [transitFixtures](index.ts) and the [Models cards](gallery.ts). Each card calls its versioned Asset SDK provider with the editor values. The manifest describes available operations; an application still decides whether to install them. The public Base bevel primitive is reused without importing other packs' private helpers. No network, worker creation or mutable global state belongs to a fixture.

Use `npm run dev` and open **Asset Browser → Transit Fixtures**, for example `/models.html?model=transit-fixtures%2Fplatform-screen`. Start with **Open platform** and vary leaf retraction independently of the glass, warning stripes or outer frame. To reproduce the tests, run `npx vitest run tests/integration/assets/transit-fixtures.test.ts`. The local matrix exercises each preset and independent domain edges over three real LODs, sparse input, cancellation, geometry budgets, deterministic replay, corrupt receipts and surface probes for openings and controls. Per-builder pages include measured resident geometry costs, presets, parameter domains and native Models camera captures.

In **Models → Interact**, slide both platform leaves, reverse the fare-gate
paddles or switch fixed circuits on the platform, gate, stair hood and kiosk.
The [retained pose checks](../../tests/integration/assets/transit-interactions.test.ts)
compare moving and fixed triangles to independent builds. The poses are
local to this inspection; signed Site geometry and contacts stay static.

Not verified on phones; geometry does not certify passenger safety, structural support, watertightness, payment processing or marine performance. Compare [Routes](../routes/README.md) for network alignments and [Streetscape](../streetscape/README.md) for public seating, shelters and fences.

## Use in a generated world

The [Vector World asset catalog](../generation/resolver/README.md) adapts independent
native fixtures by class. Builders own real geometry, fit controls and LOD. The caller
supplies available space and verifies the placement; a Models preset does not select a
world layout or grant physical support.

![Transit fare gate reader in Standard and Ultra geometry, same Babylon camera](geometry-quality.jpg)
