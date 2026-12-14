# Streetscape

[Asset packs](../README.md) · [Builder contract](../../docs/BUILDER_ARCHITECTURE_PLAN.md) · [Verification](../../tests/integration/assets/streetscape.test.ts)

Outdoor, surveyable fixtures; not a road planner, traffic simulator or substitute for the coordinator. Install the versioned [streetscape](index.ts) through the SDK, or use the Cards in [Models](gallery.ts). The same sealed providers serve both. Only the host can commit a placement. The pack has no dependency on a particular route or building generator.

## Inventory

- [Fences, walls and gates](fence/README.md) — posts shared by sloping bays, editable courses, rails, metalwork, gaps and an optional pivoting leaf.
- [Street lights](street-light/README.md) — tapered masts, bowed arms, radial and pendant luminaires.
- [Planters](planter/README.md) — low raised edging, lined troughs and seeded flowers.
- [Bollards](bollard/README.md) — single markers, illuminated rings and suspended links.
- [Shelters](shelter/README.md) — modular open-front roofs with independent glazing, screens and leaning rails.
- [Waiting seats](waiting-seats/README.md) — rail-mounted shells, back profiles, shared armrests and missing sockets.
- [Cycle racks](cycle-rack/README.md) — individual bent hoops, staggered mounts, lower rails and locks’ attachment datums.
- [Litter bins](litter-bin/README.md) — open mouths, lined polygonal baskets and optional rain hoods.
- [Route posts](direction-post/README.md) — clocked pointers carrying two-sided route digits.
- [Construction](construction/README.md) — validated inputs, static physics, supports, damage policy, material batching and LOD.

- [Standalone World gate](world/README.md) — a separate interactive installation with signed bidirectional swing and moving contacts.

## Placement

The public `curbMount(frame, lateral, lift = 0, flip = false)` accepts four structural XYZ vectors: centre (`center`) and orthonormal axes (`right`, `up`, `forward`). Feed a sampled route frame or any equivalent right-handed survey. Distances in metres start at the centre, not at either curb. Lateral follows the bank; lift follows the surface normal. The fixture stays vertical under gravity: local X follows the horizontal tangent, local Z points left unless flipped. Host placement must check clearance, load and ground contact under the entire base; this helper neither samples terrain nor grants reservations.

Reproduce locally with `npm run dev` then the builder routes below. In Chromium open Models, use Day, hide Grid and retain Perspective. Save PNG after the triangle count settles; reset presets before changing the level. The contact sheets are real Gallery captures, not reference art. Browser review includes the four side views and comparison of near, mid and far where stated. Run `npx vitest run tests/integration/assets/streetscape.test.ts` and `npm run test:docs`. SwiftShader captures do not establish mobile performance, ride safety, traffic behaviour, gameplay interactions or legal engineering compliance.

## World Composer stock

The [Standard Site link](site-stock.ts) independently installs these nine stock families for World Composer. Use a precise type such as `street-fixtures:Fence`, or ask for an abstract `street-fixtures:Barrier` and let parcel constraints and context choose a fence or a bollard. Site panel widths and grades are measured; a fence is a bounded segment, not a computed property boundary. The installation can vary material stock, geometry and finish in the same native kernel without choosing a whole named style. Road routing, gate actuation and runtime lighting still require their own hosts.

See the [native Site placement matrix](../../tests/integration/assets/site-native-fixtures.test.ts) for scoped keyed builds, cold readback and negative contact checks.

The Standard Site 1.1 edition fits a single bollard into a 1 × 1 m dry
reservation. A constrained abstract `street-fixtures:Barrier` can therefore
substitute it for a fence without weakening an explicit fence requirement.
This is a Site linkage change, not a change to the independently configured
gallery builder (which can still emit a row of posts). Already released Site
1.0 worlds retain the original three-post appearance through their exact
compatibility reader.
