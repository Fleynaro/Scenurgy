# Republic Gunship LAAT/i

![Republic Gunship LAAT/i · Republic transport · Babylon HD, orbit](hd.jpg)

The open side reveals the deck behind the curved white shell. Check the canopy highlights against the dark cabin, then rotate under the wing to inspect the joins.

[Reproduce this view and compare LOD costs](../../README.md#native-gallery-review).

[Star Wars pack](../../../README.md) · [Asset SDK](../../../../../packages/asset-sdk/README.md) · [Model library](../../../../../apps/client/gallery/README.md) · [Generation contract](../../../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

![Crimson Republic transport seen from the forward quarter, with its troop bay open](gunship.jpg)

The [worker manifest](../../../worker-assets.ts) publishes the repeatable `star-wars:laat-v1` design for `star-wars:Gunship` in `star-wars:galaxy`. An installed worker opens `star-wars:laatGunship` through [linkLaat](../../../index.ts). [LaatBuilder](builder.ts) owns a bounded exterior and the visible part of the cabin. The registry owns version selection. The caller owns placement, scenario roles and activation.

Run `npm run dev` and open `/models.html?model=star-wars%2Flaat-gunship`. [Gallery presets](gallery.ts) pass the same parameters through the provider. **Republic transport** is the reference. **Cobalt patrol** closes the doors. **Field medevac** combines a 16.8 m hull, 94% span, no side pods, 65% door travel, ochre paint and unlit lamps. Preset names do not drive geometry or grant gameplay capabilities.

## Controls

[Parameter decoder](parameters.ts) · [Finish bindings](materials.ts)

| Key             | Default             | Contract                                                                                        |
| --------------- | ------------------- | ----------------------------------------------------------------------------------------------- |
| `design`        | `star-wars:laat-v1` | Optional exact design pin                                                                       |
| `length`        | 17.69               | Overall length in metres, 14–22                                                                 |
| `wingspan`      | 100                 | 85–115 percent of the scaled 17 m span                                                          |
| `doorOpening`   | 100                 | 0–100 percent exposed on each side, from closed to fully stacked                                |
| `sidePods`      | true                | Include the two flank spheres, their frames, seats and contact shapes. Both wing windows remain |
| `livery`        | crimson             | Crimson, cobalt, ochre or graphite in lowercase                                                 |
| `weathering`    | 55                  | 0–100 percent finish wear on opaque plating                                                     |
| `runningLights` | true                | Bind illuminated lenses or dark inserts                                                         |

The gallery exposes integer seeds from 1 to 99999, initially 1729. The worker derives a variation key from the request seed. Indexed samples vary hatches and wear independently of assembly traversal. Continuous controls accept finite in-range values between slider steps. Unknown keys, incompatible designs, wrong types and out-of-range values fail admission. A cold load checks the sealed recipe against the installed edition.

## Construction and cost

[Shared preparation](../../shared/exterior.ts) records the complete assignment, stable part IDs, slots, contacts and LOD declarations before any mesh is allocated. [Construction](construction.ts) uses metres with +Z forward, +X starboard and +Y up. The origin is midway along the length at the lowest plane. The scale is `s = length / 17.69`. Overall width is `17 × s × wingspan / 100` and height is `6.94 × s`. The independent span adjustment moves the tips and their windows without distorting round glazing.

- [Shell](shell.ts) lofts half-sections between longitudinal stations. [Fuselage](fuselage.ts) closes the sloped crown and builds two window arcs and the intervening frame. [Round sections](round.ts) provide shared rings and rails. Curved glazing uses analytic normals.
- [Wings](wings.ts) mirror one tapered surface about the centreline. The two [dorsal housings](nacelles.ts) have stepped rings and recessed ends. [Blisters](blisters.ts) retain separate clear shells and opaque frames. Wing windows belong to their corresponding wing, even when the optional pods are absent.
- [Cabin and hatches](bay.ts) use the same [raked jambs and tracks](layout.ts) as the collision builder. Each of three leaves per side keeps one third of the 5.18 m reference opening as its width. The leaves travel by one, two and three widths at full extension. This leaves a genuine opening and avoids zero-width faces at both endpoints.
- The `boarding` attachment at `[0, 0.4 × s, 0]` has a 1 mm tolerance. The kinematic body uses boxes and spheres, including six height slices per moving panel. These approximate the exterior. The deck is an attachment reference. No additional support surfaces, fracture simulation, animated doors, crew, boarding logic or flight controls are supplied.
- Local alloy, enamel, lens and lamp slots belong to the corresponding semantic part. Only fitted frames interrupt the glass. Highlights on the canopy come from the curved normals and the scene lighting, not strips over the glass. The clear and smoked surfaces have optical transmittances of 0.83 and 0.23. Gallery opacity and the 1.19 m weathering pitch are display properties. Removing the pods removes their part and slots.

[Skin](skin.ts) uses the shared [two-pass mesh writer](../cruiser/mesh.ts). Work and storage scale linearly with emitted geometry. Only the requested LOD is built. The worker checks cancellation between assemblies, reserves two work units per owner (16 with pods, 14 without) and uses a conservative ceiling of 78 bytes per triangle. Insufficient capacity returns `BudgetExceeded` and an unknown level returns `Unsupported`.

| Republic transport, seed 1729 | Triangles | Triangle ceiling | Vertex and index bytes | Batches |
| ----------------------------- | --------: | ---------------: | ---------------------: | ------: |
| Near                          |    35,275 |           50,000 |              2,004,648 |      75 |
| Mid                           |    16,344 |           22,000 |                934,896 |      49 |
| Far                           |     5,258 |            6,500 |                300,252 |      32 |

Lower levels reduce radial samples, merge similar finishes and drop small fittings. Bounds, ownership, open space, contacts and the boarding attachment remain stable. Buffer counts exclude the renderer, shadow passes and GPU overhead. Frame rate requires a separate device measurement.

## Visual verification

[Six elevations](views.jpg) · [Opposite quarter and profile](angles.jpg) · [Stern, open bay and cockpit](details.jpg) · [Patrol and medevac](variants.jpg)

The images are Babylon.js renders of the gallery provider. Three supplied views informed the nose profile, glazing, wing slope, paired housings, cabin aperture and markings. The aft service panel, underside and concealed fittings are reconstructions. Use the six elevations for alignment and the oblique views for occlusion and seams. The custom angles use a longer lens than the default viewer. The source images are not embedded in the asset.

Run these commands from the repository root with Node 22 and the project's Playwright Chromium installed.

```sh
npm run test:builder -- --provider laat
npm run test:browser -- laat.spec.ts
```

[Geometry probes](../../../../../tests/integration/assets/laat.test.ts) check the reference envelope within 0.1 mm, sample the canopy, paired tips and wing slope, and cast independent rays against the rendered triangles and the compound body. They exercise 100 assignments across the four liveries plus negative cases, replay, cancellation, budget limits and signed placement. [Browser checks](../../../../../tests/browser/laat.spec.ts) export the seven standard views in development and production and rebuild the other two presets. [Catalog checks](../../../../../tests/integration/assets/arclight-catalog.test.ts) cover type admission and older pack editions.

## What if the assignment changes?

The common problem is to preserve physical interfaces when a worker rebuilds an authored asset at another scale or level. The closed patrol and a 14.371 m podless ochre transport at 88.75% span share the same placement and replay contracts. A cruiser pin cannot select the gunship. A new compatible provider can enter registry discovery under its own operation without changing this mesh generator or overriding an exact design pin. The three-track layout and tandem windows are local to this design. No model-specific branch is added to the planner, renderer or SDK. These tests cover a concrete provider and its admission path. The broader GD01–GD06 scene-planning gates remain separate.
