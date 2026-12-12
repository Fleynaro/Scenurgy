# Railway · local trackwork

[Routes](../README.md) · [Metric route frames](../core/README.md) · [Builder rules](../../AGENTS.md) · [SDK](../../../packages/asset-sdk/README.md)

This module owns **static** track alignments and their local cross sections, not terrain, traffic, rolling stock, a timetable or a World publisher. Construction proceeds from the [public exports](index.ts) to [checked controls](parameters.ts), the [shared path sampler](../core/index.ts) and the [alignment planner](plan.ts). No preset name, renderer, world state or train implementation participates. A successful plan alone is not evidence that any physical surface exists.

## Parameters and placement

The authoritative **full parameter reference** is [railDomains](parameters.ts): each row lists inclusive minimum, maximum, editor increment, default, human-readable label including physical units, and inspector group. Packed colours are numeric sRGB8. Sparse edits use the same defaults and grid checks as complete preset values. The two categorical controls are connectivity (`layout`: line, turnout, crossover, diamond; default line) and bearer substance (`sleeper`: timber, concrete, steel; default timber). Examples are independently editable combinations, including light industrial tracks, a worn tramway, modern concrete bearers and illuminated steel on a slab. They do not constitute a style selector.

`railPorts({ length: 18, gauge: 0.97, rise: 0.63, bank: 2.1 }, { origin: [-8, 1, 3], heading: 36 })` returns outward frames at both ends. Axes are right-handed Y up; the origin is midway between the running heads. Heading zero follows +Z and positive angles turn toward +X. Use local metres (each origin coordinate within ±256), never a kilometre-scale GPU translation. Length is horizontal arc length; a grade is constant at easing 0, cubic with level landings at 1. A roofline-style crossfall is not used: bank rotates the section about the true spatial tangent.

- **Line:** independent curve, climb and cant. Level-crossing boards require a straight, level line with clear ends.
- **Turnout:** one curved branch tangent at the toe. The through distance and signed angle set the radius by `R = length / sin(angle)`, so the projected exit reaches the through end station. Only the branch exit is external.
- **Crossover:** a signed centre spacing defines a second through road and a pair of opposing circular half-sweeps. Their shared tangent follows a rotation twice the angle of the full chord. Both leads are internal; there are four external interfaces.
- **Diamond:** a second through road rotates about the midpoint. The four exterior ends must clear the other bed.

Junctions need straight, level approach planes. Place curved and graded runs **between** these modules. Short turns which invert the inner shoulder, overlap sleepers or crowd the landing, pitches below tie width, unsupported grades and incompatible combinations are explicit refusals, never silent repairs. This bounded section planner does not check vehicle kinematics or the full corridor outside the local module.

Use `railSection` for the total base width and the positive depth from tread to footing. A rail port matches width, gauge (inside faces), head width, rail height, sleeper exposure, bed depth and batter. A deck port at the same station is lowered by that total depth along the section normal. Its width is measured across the toes. Supply ends in one frame to `checkJoin` from the common route core; it checks pose, physical edge positions and profile. Never treat the support port as a running connection.

## Evidence

Run `npm exec vitest run tests/unit/assets/routes-rail.test.ts` for the [independent checks](../../../tests/unit/assets/routes-rail.test.ts). Invariant: changing finish or handedness must not break geometry; a same-width substitution with changed gauge must fail. The non-preset 970 mm elevated canted line and mirrored, rotated crossover exercise the same path and profile contracts. No global generator branch is needed to add another editable bundle. Neither an accepted socket nor a local test certifies traversal or a mobile performance target.
