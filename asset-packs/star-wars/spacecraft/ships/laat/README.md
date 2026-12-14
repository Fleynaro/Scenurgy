# Republic Gunship LAAT/i

![Republic Gunship LAAT/i · Republic transport · Babylon HD, orbit](hd.jpg)

Two empty tandem seats are visible through the stepped canopies. The open troop bay sits between two optional spherical observation cabins, each with its own chair and curved instrument panel.

[Reproduce the cabin views](cabins.json) · [Native Gallery review](../../README.md#native-gallery-review)

[Star Wars pack](../../../README.md) · [Asset SDK](../../../../../packages/asset-sdk/README.md) · [Model library](../../../../../apps/client/gallery/README.md) · [Vector World design](../../../../../docs/VECTOR_WORLD_GENERATION_PLAN.md)

## Near geometry: from Eco to Ultra

On **Near**, [the inspection provider](inspection.ts) uses the independent device geometry budget across both tandem seats and the optional pair of observation pods. Eco thins the binnacle, Standard retains the original drawing. High and Ultra subdivide the tandem arches without shifting the seal boundaries. [The folded console](console-trim.ts) follows the same curved shelf as the stock panel. The tangent of its adjustable arc and the rise of the panel determine the local dial axis. Real recesses, a stepped ferrule, tilted key caps, opaque return faces and engraved marks surround two luminous traces. Ultra also resolves finer calibration marks and individual key legends. This is artwork, not a live flight simulation.

The cost of the first Models preset is **38,544 / 39,172 / 42,824 / 45,832** triangles in Eco / Standard / High / Ultra, always 83 batches, below 50,000 triangles. Removing the pods removes their trim. All readouts stay on their own panel-light circuit, separate from the aft emitters and sliding troop doors. The pinned transport used by World and hangars does not select this inspection drawing.

| Standard geometry · HD material                      | Ultra geometry · HD material                                |
| ---------------------------------------------------- | ----------------------------------------------------------- |
| ![Standard forward panel](laat-forward-standard.jpg) | ![Ultra forward panel, same camera](laat-forward-ultra.jpg) |

![Ultra starboard observation globe](laat-globe-ultra.jpg)

The [fixed comparison](flight-deck-review.json) changes only geometry between paired frames. Mid and Far keep their original mesh buffers. [Regression tests](../../../../../tests/integration/assets/republic-large-cockpit-quality.test.ts) check actual registered Models paths, resolved surface ownership, active controls, distance cuts and budget limits. Counts exclude renderer passes; they are not a device FPS measurement.

```sh
node_modules/.bin/vitest run tests/integration/assets/republic-large-cockpit-quality.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/laat-crew-review asset-packs/star-wars/spacecraft/ships/laat/flight-deck-review.json
```

## Four empty stations in Models

Open `/models.html?model=star-wars%2Flaat-gunship`. Choose **Padded tandem** to inspect the two seats, then **Observation blister** for the side cabin. Use **Representation → Inspection camera** to look out from either seat or either globe. The camera starts at the actual eye attachment, not at a separate miniature or a mock cockpit. None of the views adds crew.

| Original transport                                                    | Same view in Models                                                                                |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| ![Dark glazing over the original continuous spine](before-tandem.jpg) | ![Two separate vacant chairs, stepped aft and upward under the clear arches](tandem.jpg)           |
| ![Original flank globe, front quarter](before-pod.jpg)                | ![New starboard globe with a single chair, foot plates, curved panel and overhead return](pod.jpg) |

The [flight-deck drawing](fuselage.ts) turns the two upper hull strips down into the tub. A solid roof no longer separates the glass and the chairs. At 17.69 m the aft seat is 0.645 m higher and 2.197 m farther aft than the forward one. Each [blister](blisters.ts) keeps its circular mounts but replaces the crossing straps with an equator and a single overhead hoop. The [shared chair and console](cabin-fittings.ts) fit the narrower globe without mirroring its instrument faces. These are static visual instruments, not a flight or boarding simulation.

| Forward chair                                                                           | Inside the starboard globe                                              |
| --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| ![Cushions, belts, console and empty footwell seen through the forward pane](front.jpg) | ![Handrests and circular gauge seen from beside the chair](oblique.jpg) |
| ![View from the front eye point](pilot.jpg)                                             | ![View from the starboard eye point](interior.jpg)                      |

[Elevated eye](upper.jpg) · [Port globe](port.jpg) · [Inside the port globe](port-interior.jpg)

### Live boarding panels and power

| Boarding panels closed                            | Both sides open                                                 |
| ------------------------------------------------- | --------------------------------------------------------------- |
| ![Three leaves covering the bay](live-closed.jpg) | ![Open deck with fixed rails and overhead grips](live-open.jpg) |

Babylon, **Republic transport**, **Near**, **HD**, same camera below
the wing. These are post-build control endpoints, not separate presets.
The view through the far side is intentional: both tracks are open.

Each side has its own three-leaf train in **Interactions**. The slider
moves the leaves by one, two and three widths in parallel, stacking them
behind the rear jamb without moving the exposed rails. Changing
`doorOpening` chooses the initial pose. Gear, boarding anchor and hull
remain fixed. This is a Models animation, not moving World colliders.

Only the two **aft** discs share the engine brightness control. The
forward intakes remain dark, even at full power. The readout circuit is
independent and omitted at Far when the panel lamps are not drawn.
[Endpoint checks](../../../../../tests/integration/assets/laat-systems.test.ts)
compare all six moving panels with newly built open and closed positions.

### Inspection controls

All controls in the base transport below remain available. [Station controls](stations.ts) use reference dimensions before uniform ship scaling. A seat slide moves its harness, cushion and frame of reference together, not the panel or glass.

| Control                       | Default | Range and effect                                                                                                                                          |
| ----------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forwardSlide`, `upperSlide`  | 0       | Independently move a tandem chair −5 to +5 cm along +Z.                                                                                                   |
| `podSlide`                    | 0       | Move both observer chairs −4 to +4 cm on their rails.                                                                                                     |
| `bolsterWidth`                | 52      | Pad width, 46–56 cm. Side rolls and strap spacing follow it.                                                                                              |
| `panelArc`                    | 34      | 16–48° sweep from centre to edge. Readouts follow the same curved surface.                                                                                |
| `canopyOpacity`, `podOpacity` | 19, 17  | Independent coverage of 5–66% and 5–55%. Optical transmission is the complement. The separate smoked wing lenses are unchanged.                           |
| `displayPower`                | 68      | 0–100% self-emission of the instrument faces, independent of running lights.                                                                              |
| `view`                        | `ship`  | Camera only: `ship`, `tandem`, `forward`, `upper`, `port`, `starboard`, `portObserver`, `observer` (starboard). Absent side cabins fall back to the ship. |

The [inspection installation](inspection.ts) uses the existing card and operation with a separate pack digest. It does **not** replace the pinned World, old saves or Jedi Temple hangar. Each of `forward`, `upper`, `port` and `starboard` has `.seat` and `.eye` attachments in the seat's local frame, facing +Z with +Y up. Set `sidePods=false` to omit both flank subtrees, including contacts and ports. The existing `boarding` port remains. Contact boxes bound the pads and sample the curved shells; these are not full continuous collision shells.

The Gallery renderer supplies the orbit environment and two live cabin lights. The cockpit control affects only panel marks; engine power affects only the aft lenses. No ambient shadows, glints or light spill are stored in the paint. The [native review plan](cabins.json) uses Babylon in Chromium at 1536 × 864. HD and Standard use the same mesh; the shadow map changes from 2048² to 1024². Near adds webbing, contours, ribs and panel markings. Mid retains simplified displays and supports. Far keeps the physical window, chair silhouette and instrument housing, not switches or harnesses.

| Models, Republic transport, seed 1729 | Triangles | Geometry bytes | Material batches |
| ------------------------------------- | --------: | -------------: | ---------------: |
| Near                                  |    39,172 |      2,236,632 |               81 |
| Mid                                   |    17,948 |      1,032,936 |               54 |
| Far                                   |     5,570 |        317,484 |               35 |

The [station tests](../../../../../tests/integration/assets/laat-cabin.test.ts) intersect indexed triangles from each eye to its cushion and window, check the seat transforms and camera, exercise every preset at all LODs, and compare the untouched transport geometry with its v1 fingerprint. These are mesh costs, not mobile frame-rate claims.

```sh
npx vitest run tests/integration/assets/laat-cabin.test.ts tests/integration/assets/laat.test.ts
SCENURGY_REVIEW_WIDTH=1536 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs /tmp/laat-review asset-packs/star-wars/spacecraft/ships/laat/cabins.json
```

## Historical v1 transport and shared dimensions

The following drawings, archived examples and cost table refer to the installed World provider. They retain the original exterior, deck, doors and window treatment.

![Crimson Republic transport seen from the forward quarter, with its troop bay open](gunship.jpg)

The [worker manifest](../../../worker-assets.ts) publishes the repeatable `star-wars:laat-v1` design for `star-wars:Gunship` in `star-wars:galaxy`. An installed worker opens `star-wars:laatGunship` through [linkLaat](../../../index.ts). [LaatBuilder](builder.ts) owns a bounded exterior and the visible part of the cabin. The registry owns version selection. The caller owns placement, scenario roles and activation.

The first three [Gallery presets](gallery.ts) retain the same underlying airframe assignments. **Republic transport** is the reference. **Cobalt patrol** closes the doors. **Field medevac** combines a 16.8 m hull, 94% span, no side pods, 65% door travel, ochre paint and unlit lamps. Preset names do not drive geometry or grant gameplay capabilities.

### Base controls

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

### Historical construction and cost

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

### Original visual verification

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
