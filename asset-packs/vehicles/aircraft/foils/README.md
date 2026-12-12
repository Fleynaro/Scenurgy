# Lifting surfaces

[Aircraft](../README.md) · [Vehicle authoring requirements](../../AGENTS.md) · [Builder contracts](../../../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [Regression tests](../../../../tests/unit/aircraft-foils.test.ts)

The aircraft builder calls [assemble](index.ts) once per job. It appends a plan for the wings, empennage and foreplanes. The requested render level controls tessellation when the parent writes that plan. Propulsion and gear authors can read [the same neutral section](profile.ts) before any triangles exist.

## Drawing the airframe

Lengths are in metres. Positive X points right, Y up and Z forward. The longitudinal fraction runs from the nose to the tail. The unsigned span fraction `s` runs from the centreline to the tip of the lower plane. Reflect X to sample the other side. A chord fraction `u` runs aft from the leading edge. For example, `wingPoint(p, cy, 0.5, 0.3, -1)` returns the lower skin at half the right semispan, 30% back from the leading edge. The neutral station excludes attached winglets.

The [control declarations](controls.ts) give the unit, default, legal interval, resolution and visibility of every field. Each dimensionless choice scales with the indicated aircraft dimension.

| Group                   | Reading the controls                                                                                                                                                                                                                                                               |
| ----------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wing planform           | `rootChord` uses body length. `tipChord` uses root chord. Positive `sweep` moves the leading edge aft, negative moves it forward. `wingIncidence` and `wingTwist` set chord pitch at the root and its change to the tip. `tierGap` uses body height and `stagger` uses root chord. |
| Tips and wing equipment | `wingletHeight` is developed extension length relative to semispan. `wingletCant` is measured from vertical. A fence stands vertically. A raked extension continues horizontally. `wingPanels` and `flapTracks` count details on each lower half.                                  |
| Flight controls         | Chord percentages measure back towards the hinge from the trailing edge. Positive flap and elevator angles lower the trailing edge. Ailerons take opposite signs on opposite sides. Spoiler angles raise the upper panels. Slats are shown stowed, with slide axes.                |
| Stabilisers and booms   | `tailSpan` is a percentage of main span, projected for a horizontal tail and developed for a V tail. `finSpacing` is relative to tail span. `outriggerRadius` uses half body width. The V tail combines elevator with signed rudder.                                               |
| Foreplanes              | `canardSpan` uses main span. `canardStation` and `canardChord` use body length. Incidence changes around a fixed quarter-chord spar. Foreplanes can remain on a tailless configuration.                                                                                            |

[The profile](profile.ts) integrates the tangents of sweep and dihedral on each side of a crank. A delta derives sweep from a shared trailing station. An ellipse retains a finite end rib and a blended centre section uses a quadratic chord transition. A NACA four-digit thickness distribution supplies a round nose and a narrow trailing lip. The mean line adds parabolic camber and incidence. These proportions are visual design choices. The supplied aircraft references informed the separation of leading lips, control panels, slim tips and tail silhouettes.

[The loft](loft.ts) samples the nose with a squared chord coordinate to resolve the square-root curvature. Each moving panel occupies its own cut in the fixed skin. Both skins meet across a narrow seal and exposed ribs close the sides. The mean line turns around the hinge while local thickness offsets remain parallel. This keeps the hinge seated through the authored poses. [Wing equipment](wings.ts) follows the same profile, including the displaced ends of lowered flap fairings. A winglet integrates a circular bend into a straight extension while rotating its thickness direction. [The tail](tail.ts) seats high and T tails in the supporting fin. Twin booms run from the wing spar to the two outboard fin seats.

## Ownership and cost

Part addresses follow the structure. For example, `rightwing.tier1.flapouter.seal` identifies the outer flap gasket across a crank on the second plane. Its parent owns a hinge, a distinct end rib and both flap skins. Lamps sit on the uppermost plane. Each painted region has a slot on its owning part. An omitted range has no visible hit at that level. The spar boxes are approximate contact proxies. They do not resolve control travel, curved tips or occlusion.

The following measurements isolate `assemble(new Aircraft(parameters({})))` and count only emitted parts and typed position, normal and index buffers. They exclude the rest of the aircraft, semantic metadata and renderer allocations.

| Level | Parts | Triangles |   Bytes | Geometry                                                                                                                         |
| ----- | ----: | --------: | ------: | -------------------------------------------------------------------------------------------------------------------------------- |
| 0     |    63 |    13,282 | 365,340 | Dense nose and span samples, inspection joints and optional rigging                                                              |
| 1     |    47 |     4,596 | 152,424 | Reduced strip and lens grids, no inspection joints or wires                                                                      |
| 2     |    33 |     1,104 |  47,232 | Coarse closed sections, silhouette, seals, deflected panels and structural braces. Lenses, fairings and flush spoilers drop out. |

A crossed triplane stress case with twin booms, split tips and deployed controls reached 37,000, 12,400 and 4,056 triangles respectively in a local 104-case probe. Those observations are sample costs, not global bounds or mobile timing measurements. The parent builder owns the published budgets.

## Verification

Run from the repository root.

```sh
npx vitest run tests/unit/aircraft-foils.test.ts
npx eslint asset-packs/vehicles/aircraft/foils tests/unit/aircraft-foils.test.ts
```

The test samples 121 delta sections, checks real indexed trailing edges and fairing travel, exercises a forward-swept triplane with reversed outer sweep, and tests wingless and mixed V-tail configurations. The mesh checks include the declared slot set, hinge directions and decreasing bytes and triangles. The triplane case deliberately combines features from different layouts to expose assumptions about the number of planes, the sign of sweep and the ownership of split flaps.

For the visual review, open the parent aircraft with default parameters. Compare top and perspective views across levels and the six orthographic directions at level 0. Check for continuous wing roots and paired tips. Set `wingShape=cranked`, `tailType=tee`, `wingtip=split`, `flaps=33`, `ailerons=20`, `spoilers=48`. Inspect the trailing edge from behind and above. This review exposed a fairing crossing a lowered flap. The fairing now follows the displaced panel, and the indexed regression checks its aft point. The review also covered the test triplane and an unswept elliptical wing with a V tail and canards.

The clearance guards limit downward travel locally. Extreme independent combinations can still intersect the fuselage, propulsion or other surfaces. The generated assembly is a static posed model. Flight dynamics, structural feasibility and observer recognition are outside this module.

## Fitting an edited tail

Before drawing the stabilisers, the builder checks the exposed neutral wing at 33 span stations, the exact crank and 13 samples along each shared chord. It compares both skin ordinates on every tier. An overlap in plan with sufficient vertical clearance leaves the authored seat unchanged. A section wholly buried in a larger wing can retain a shared boom socket. A crossing at an exposed edge moves the stabiliser aft within its parent seat. Where there is no aft travel, it raises both halves together and adds a streamlined upright if the root would leave the supporting structure. This bounded check covers the neutral loft. It does not simulate the swept volumes of moving mechanisms or eliminate every possible narrow intersection between samples.

On a rotorcraft with a fenestron, the fin checker reads the same duct centre and radius as the drive. A fin crossing the outer lip is moved forward, with the centre fin reseated in the local afterbody. The focused tests cover a crossing, a vertically clear overlap, a raised support, a contained twin-boom socket and a fin over the rotor bore. Comparing position, normal and index buffers before and after this change left all 48 showroom assignments unchanged across the three detail levels.

## Seating the wing around a cabin

[The root sampler](wings.ts) evaluates each upper and lower chord point against the [fuselage cross-section](../fuselage/skin.ts). It follows the connected interior from the centreline to the first exit at 94% of the local Lamé radius. The remaining 6% seats the root beneath the faceted outer skin. The [loft](loft.ts) maps the first fixed bay between this boundary and its original outboard rib. End caps use both skin curves. A point already exposed above the roof or beyond the body keeps the centreline. The slat addresses, flap cuts, mount positions, spar boxes, triangle counts and byte counts are unchanged.

The regression casts vertical rays at 6.5%, 37% and 79% chord through the actual indexed triangles. On each side of both the default and mid-wing body, at all three levels, the rays at 3%, 31% and 58% of body radius pass through the cabin without striking a wing. At 101% of radius they meet both skins. The raised biplane and extended delta checks verify the exposed centre section. The local matrix also built all 48 assignments and 104 trial cases across all levels.

This is a sampled socket on the first fixed bay. If a very broad body encloses that entire bay, the builder retains the last 3% to keep the end rib distinct. Wing hardware and struts retain their own attachment rules. Steep changes in a tapered body between sampled chord points and openings cut into the wing seat can still expose the root.
