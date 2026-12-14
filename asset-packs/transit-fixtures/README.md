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

## Entry points

The [public package](package.json) exports [transitFixtures](index.ts) and the [Models cards](gallery.ts). Each card calls its versioned Asset SDK provider with the editor values. The manifest describes available operations; an application still decides whether to install them. The public Base bevel primitive is reused without importing other packs' private helpers. No network, worker creation or mutable global state belongs to a fixture.

Use `npm run dev` and open **Asset Browser → Transit Fixtures**, for example `/models.html?model=transit-fixtures%2Fplatform-screen`. Start with **Open platform** and vary leaf retraction independently of the glass, warning stripes or outer frame. To reproduce the tests, run `npx vitest run tests/integration/assets/transit-fixtures.test.ts`. The local matrix exercises each preset and independent domain edges over three real LODs, sparse input, cancellation, geometry budgets, deterministic replay, corrupt receipts and surface probes for openings and controls. Per-builder pages include measured resident geometry costs, presets, parameter domains and native Models camera captures.

In **Models → Interact**, slide both platform leaves, reverse the fare-gate
paddles or switch fixed circuits on the platform, gate, stair hood and kiosk.
The [retained pose checks](../../tests/integration/assets/transit-interactions.test.ts)
compare moving and fixed triangles to independent builds. The poses are
local to this inspection; signed Site geometry and contacts stay static.

Not verified on phones; geometry does not certify passenger safety, structural support, watertightness, payment processing or marine performance. Compare [Routes](../routes/README.md) for network alignments and [Streetscape](../streetscape/README.md) for public seating, shelters and fences.

## World Composer stock

The [Standard Site link](site-stock.ts) installs only the genuinely freestanding ticket machine, wheel stop and fare gate on verified dry ground. It grants no train, station, pier, payment, animated gate or route. Platform edges/screens, stair hoods and berth fittings retain their independent builders but require a measured host edge, aperture or marine bearing to participate in World construction.

See the [native Site placement matrix](../../tests/integration/assets/site-native-fixtures.test.ts) for scoped keyed builds, cold readback and negative contact checks.
