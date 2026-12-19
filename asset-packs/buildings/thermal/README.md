# Thermal station / ТЭЦ and industrial chimneys

[Buildings](../README.md) · [Industrial halls](../industrial/README.md) · [Site controls](parameters.ts) · [Stack controls](../industrial/chimneys/parameters.ts) · [Plans](plan.ts) · [Checks](../../../tests/integration/assets/thermal.test.ts)

The reference is a winter urban skyline supplied by the project owner: a low workshop frontage, several uneven striped chimneys, overlapping banks of grey cooling towers, and grey-white plumes. These are fictional architectural assemblies, not layouts of real facilities. No people, vehicles, operation simulation or embedded lighting are included.

**Models → Buildings → Thermal station** has six independent, editable starting points: river-bank station, district heat, outer belt, glassworks, mill district and silent yard. **Industrial chimney** has five; turn off Service building for just the flue. The site calls the same chimney leaf directly. No renderer names or preset checks participate in placement.

## Coordinates, primer and editable controls

A plan at (0,0) faces +Z in metres. +Y is up; positive yaw turns +Z towards +X. `thermalPins(seed, region, cost)` is a cold, seeded design prior for either `american` or `russia`. Cost biases wear and stock; either region can override every pin. `decodeThermal` accepts partial scalars; explicit zeros survive. `thermalPlan` returns bounds, gate, rack line and stable rectangular child cells. Reserve this footprint and an external gate approach before drawing. The internal planner expands the yard to fit the larger of the workshop group, stack row and cooling bank. Two-bank layouts offset alternate rows; local hall pitches and yaw rotate independently.

| Group      | Pins and meaning                                                                                                                                                                                                                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Parcel     | `hallSpan`, `hallDepth` (metres), `floors`, `pitch` (metres/storey), `roof` for the main hall, `wings`, `firstWing` for inward-facing side halls; `lane` determines the gate and clearance, `fence` installs the live entrance, `gateOpen` chooses the initial pose of its native leaves, `racks` selects overhead service runs.    |
| Skyline    | `stacks`, `variation` (height scatter), `towers`, `doubleRow`, `diameter`, `height`, `waist`, `neck` and `flare` compose the cooling bank. The two arcs share a tangent at the throat. `steam` selects pale vapour independently of chimney smoke.                        |
| Stack      | `stackHeight`, `stackRadius`, `stackTaper`, `stackPattern`, `stackBands`, `stackStart`, `stackColour`, `stackPale`, `stackRim`, `platforms`, `ladder` and `beacons` specify individual forms. `annex` installs an adjacent service building on the standalone asset only. |
| Appearance | `soviet`, `modern` and `victorian` mix details; `cladding`, `abandonment`, `glazing`, `glassOpacity` describe service buildings. `interior` enables actual rooms at Near, `cutaway` lifts hall roofs for inspection, `seed` selects deterministic variation.              |
| Emission   | `smoke`, `shade` (white to grey) and `drift` are unit visual controls. A zero rate omits the outlet. Geometry, contact and the worker have no clock dependency.                                                                                                           |

## Receiving court

Where a hall frontage leaves a free rectangle next to the inner road, city-generated stations can add a covered deliveries court. The opening faces the road; the interior line holds strapped stacks on pallets and cable reels on chocks. The open unloading strip meets the road slab at its actual elevation. The planner tests the hall, wings and pipe-rack band before admitting the court. No shed is fitted by shrinking a working lane or moving a hall. The local stock seed, available frontage and editable `receiving` coverage (0-1) determine the covered area and stored objects. Zero keeps historical standalone models unchanged. This is native visual stock, not a logistics simulation.

World Editor on Windows, Mid/HD: [whole district with the clear loading approach](receiving-district.jpg), [inside the fully stocked west court, seed 1](receiving-west.jpg) and [the opposite side of the works, seed 6](receiving-east.jpg). Both are generated, not manually placed sample assets. The [regression](../../../tests/integration/vector/thermal-receiving.test.ts) checks rendered stock against actual compound dimensions, a completely occupied lot, the working lane, and the original circulation across two different generated plants.

## Apron and pipework

The apron joins the inner service loop to the entrance; separate `services`
and `pipework` (0–1) controls govern louvred cabinet coverage and low pipe
clusters. These do not resize the footprint, reroll halls or enable emissions.
Clusters occupy gaps between stack pads, strips behind cabinets, or a short
verge beside the lone stack. No ground stock crosses asphalt or tower pads.
The lines have varying diameters, support shoes, rounded rises and separate
couplings; metal finishes reuse the shared batches. Far retains the largest
line per station but drops the couplings and the thin branch lines. These
are exterior visual details, not engineered service routing.

## Ownership and projection

`buildThermal` and `buildChimney` return transferable gallery models. Each positive-rate source carries `{part, origin, radius, seed, rate, shade, drift}`; the leaf places it inside its actual upper rim after taper, stagger and height variation. Transform the local origin with the same rigid placement as the geometry. Consumers must stop a source when its owner is no longer mounted. A descriptor is not a renderer. Simulation and authoring remain separate.

The original Industrial survey supplies halls, windows, doors, service rooms and material families. [Compound mounting](../industrial/compound.ts) namespaces every part, rotates stock and mechanism pivots together, and preserves surface ranges. The gate control belongs to `yard/gate`. Destructible previews use the same mounted stock: anchored footings; steel and mineral cuts; actual open bore and cooling-tower lining. This is a gallery and placement projection, not a new signed industrial construction ABI or a drive collision guarantee.

Near adds bracing, ladders, rails and a two-sided tower skin. Mid keeps the volume and aperture, reducing tower sections and fit-out. Far drops the projecting walkways, most trim and individual legs, preserving active mouth centres, silhouette and access. High/Ultra refine the close-range angular sampling and stock joinery. The existing renderer supplies Eco, Standard, HD and Ultra HD stock responses independently; red and white stack bands both cut as concrete. Components share a material batch rather than allocating a draw per panel.

Reproduce with `npx vitest run tests/integration/assets/thermal.test.ts --minWorkers=1 --maxWorkers=1`. Tests cover all presets at three distances, co-located lip geometry, placement extents, cold plan overlap, activity, damage and controls.

[World generation](../../generation/urban/production-works.md#thermal-stations-and-refinery-compounds)
opens the native gate leaves only for positively admitted compounds with an exact
public curb connection. The Models default remains a closed gate that can be opened.
