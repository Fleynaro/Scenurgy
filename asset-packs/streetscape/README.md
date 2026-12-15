# Streetscape

[Asset packs](../README.md) · [Builder contract](../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [Verification](../../tests/integration/assets/streetscape.test.ts)

Outdoor, surveyable fixtures; not a road planner, traffic simulator or substitute for the coordinator. Install the versioned [streetscape](index.ts) through the SDK, or use the Cards in [Models](gallery.ts). The same sealed providers serve both. Only the host can commit a placement. The pack has no dependency on a particular route or building generator.

## Inventory

- [Tram workshops](tram-depot/README.md) — double-track portals and optional maintenance sidings.

- [Tower cranes](tower-crane/README.md)
- [Park café tables](park-table/README.md)
- [Outdoor advertising](advertising-board/README.md)
- [Filling stations](filling-station/README.md)
- [Fences, walls and gates](fence/README.md) — posts shared by sloping bays, editable courses, rails, metalwork, gaps and an optional pivoting leaf.
- [Street lights](street-light/README.md) — tapered masts, bowed arms, radial and pendant luminaires.
- [Planters](planter/README.md) — low raised edging, lined troughs and seeded flowers.
- [Bollards](bollard/README.md) — single markers, illuminated rings and suspended links.
- [Shelters](shelter/README.md) — modular open-front roofs with independent glazing, screens and leaning rails.
- [Waiting seats](waiting-seats/README.md) — rail-mounted shells, back profiles, shared armrests and missing sockets.
- [Cycle racks](cycle-rack/README.md) — individual bent hoops, staggered mounts, lower rails and locks’ attachment datums.
- [Litter bins](litter-bin/README.md) — open mouths, lined polygonal baskets and optional rain hoods.
- [Route posts](direction-post/README.md) — clocked pointers carrying two-sided route digits.
- [Traffic signs](traffic-sign/README.md) — shaped panels, road markings and configurable posts.
- [Traffic signals](traffic-signal/README.md) — three lensed aspects with live brightness, a phase mapping and selectable lane indications.
- [Construction](construction/README.md) — validated inputs, static physics, supports, damage policy, material batching and LOD.

- [Fence gate](fence/README.md) — an independently addressed gate preview with signed bidirectional swing.

## Placement

The public `curbMount(frame, lateral, lift = 0, flip = false)` accepts four structural XYZ vectors: centre (`center`) and orthonormal axes (`right`, `up`, `forward`). Feed a sampled route frame or any equivalent right-handed survey. Distances in metres start at the centre, not at either curb. Lateral follows the bank; lift follows the surface normal. The fixture stays vertical under gravity: local X follows the horizontal tangent, local Z points left unless flipped. Host placement must check clearance, load and ground contact under the entire base; this helper neither samples terrain nor grants reservations.

Reproduce locally with `npm run dev` then the builder routes below. In Chromium open Models, use Day, hide Grid and retain Perspective. Save PNG after the triangle count settles; reset presets before changing the level. The contact sheets are real Gallery captures, not reference art. Browser review includes the four side views and comparison of near, mid and far where stated. Run `npx vitest run tests/integration/assets/streetscape.test.ts` and `npm run test:docs`. SwiftShader captures do not establish mobile performance, ride safety, traffic behaviour, gameplay interactions or legal engineering compliance.

## Use in a generated world

The [Vector World asset catalog](../generation/resolver/README.md) adapts independent
native fixtures by class. Builders own real geometry, fit controls and LOD. The caller
supplies available space and verifies the placement; a Models preset does not select a
world layout or grant physical support.
