# Interior shell compiler

[Levels](../README.md) · [Spatial witness](../plan/README.md) · [Structural checks](../../../tests/unit/assets/levels-shell.test.ts) · [Real Gallery test](../../../tests/browser/levels-gallery.spec.ts)

All inputs are metres in the same right-handed, +Y-up frame. No renderer, scene callback, named preset, furniture or external texture is consulted. A World or Gallery assembly calls [levelModel](assembly.ts); a provider inspecting a single element can use `buildModule`. The final boundary is typed arrays plus checked surface ranges.

## How it fits

- [Section](section.ts) stores **half-width fractions**, sampled at common normalized heights. A nominally 4 m round tube has a 2.16 m walkable sill, not an unusable bottom tangent. A 50% adapter between that and a 4 m square tube has a 3.08 m sill. Loft in the tangent frame of each sampled arc station. The floor is the remaining chord. Neither wall has to know the opposite room's style.
- [Passage](corridor.ts) shares each entire ring with its neighbour. Straight flights and signed arcs use the same sweep. A flight replaces the sloping floor by horizontal treads, vertical risers and two triangular closing cheeks. Its structural facets and geometry written to the contact buffer are the same ones. Separate guides, ventilation slots and technical paint are raised millimetres to avoid depth ties.
- [Chamber](room.ts) fans the convex ceiling and deck, computes inward clearance for lighting and subdivides free edges. Windows replace wall quads with glazing, not a tinted wall. At a socket the normal bay path is skipped: [openings](opening.ts) put the solid residual area around the aperture, never across its middle. An optional split partition, iris, shutter or hinged panel is owned only once, by the departing link, with a pad on both sides. Retracted leaves contribute no visual or contact hit; no opening motion or live actor interaction is simulated.
- [Services](services.ts) use each fitted wall's four corners. Shared UV-like fractions locate recesses, vents and racks on tapered segments. The shape of the opening is not changed by these nonstructural installations. Stable hashes decide damaged elements, wiring, glazing and where vines take root; overgrowth, reach and blade density are independent. Rails and racks are decorative, not player collision.
- [Skin](surface.ts) rounds corners to actual Float32 positions **before** deriving normals and rejecting collapsed triangles. Flat normals keep seams crisp unless the generator requests local rock smoothing. The batch key is the material channel inside one module, not the occurrence. A pixel hit on triangle `k` belongs to the slot whose interval contains index `3*k`. For example `link.passage.control.-1.button` is distinct from its housing and from the button on the other side. Every range resolves to a typed part, substance, appearance and optical response in the checked resident construction. Glazing is transmissive but still a solid boundary.
- [Assembly](assembly.ts) emits asset-aligned contact meshes and opposing attachment rotations. SHA-256 addresses the actual non-interleaved triangle coordinates; the physical proxy omits decorative surfaces. The resident lease is specific to detail; digest of the static contact stream and stable surviving part addresses must not depend on LOD. There is no fracture model. These outputs are not claims of live physics, pathfinding or actor perception.
- The [section cut](cutaway.ts) is **only** an inspection projection after normal build and validation. It clips each triangle in the selected storey, preserving range ownership. A bend on a gradient uses approximate chord height for this display only. No new cap or collider is invented. Set retained height to 1 to see the intact shape.

## Evidence and budgets

![Same service corridor at near, middle and distant detail](representations.jpg)

Top to bottom, same view, two box rooms joined by a straight chamfered passage, 18 m × 4.4 m, four wall pipes and three overhead ducts, seed 34. These Babylon captures are the real intact compiler output in local Chromium software rendering. Lit near, simplified and structural views have respectively **17,714 / 7,994 / 2,426** triangles, 1,558 / 655 / 176 resident parts, **556** structural triangles at all three levels. Near adds independent collars, vent blades, fasteners, leaves and deck grilles. Middle simplifies pipes and rack trim. Distant retains sockets, shell, partition state and gross lighting but drops most services. These are manual demand levels, not an automatic distance or streaming policy.

The resident cap is 100,000 triangles and 8 MiB of typed geometry per module and 390,000 triangles and 32 MiB for the assembly, plus SDK record checks. A larger or denser request can be refused; these are not mobile performance guarantees. A different detail or reduced density can be requested explicitly. The wire request, metadata and temporary compiler storage are separate from the typed geometry byte limit.

Run `npm run test:builder -- --provider levels` for the independent contact and camera-ray cases. `npx vitest run tests/unit/assets/levels-shell.test.ts` also exercises all 25 ordered profile pairs and measures all Gallery entries × 3 LODs via the real discovery contract. The Gallery cutaway of Meridian, for example, produced 22,867 / 14,598 / 2,980 triangles and 1,783,626 / 1,138,644 / 232,440 bytes in 58 / 50 / 28 batches. This is not the intact World count. The browser test changes pipe count and the graph, then checks the indexed render workload rather than only the displayed controls.

## Exterior sightlines

![The skywalk, circular observation belt, middle and distant skywalk](glazing.jpg)

These are the intact **Glazed skywalk** and **Panoramic orbit** Models presets, compiled by the Gallery and displayed from inside with the standard Levels Babylon view in headless Chromium / SwiftShader. Set the inspection cut to 1. The eye is 1.57 m above the deck at 2% of the arc looking toward 37%; the hall camera is at (0, 1.6, −7.2) looking at (1, 2.8, 0). Upper left, lower left and lower right show the same skywalk at 5,062 / 3,644 / 2,340 triangles, **792 contact faces** each. Upper right: the drum at 7,768 triangles, two connection ports and 616 contact faces. No exterior scene, fake sky panel or borrowed reference image is part of the build. Dark space here is the viewer clear colour.

[Window construction](window.ts) operates on the same height knots as the loft. A corner follows the actual changing section before interpolation toward the next station. Each opening takes the place of the wall, including in the contact buffer. There is no opaque back wall. Damage to a service panel does not silently change a window's physical state. Glazing bars inside an empty opening still have contact. Trim on top of glass is decorative. Window or solid-wall decisions are sampled once per addressed bay; a socket always keeps priority over glazing. Stair service panels spanning several treads move below the sill if any of those treads has a window. The building outline does not decide what object, terrain or other exterior is visible.

- `windows` and `passageWindows` are independent coverage fractions for unoccupied room and corridor bays. `windowBias` (−1 to 1; 0 symmetric) attenuates the opposite bank, with +1 selecting only the right bank in travel direction.
- `windowSill` (0.10–0.48) and `windowHead` (0.54–0.90) are fractions of local clear height; `windowSpan` (0.18–0.96) is the fraction of the bay at its widest end. Defaults 0.24 / 0.80 / 0.80 recover the original room aperture.
- `windowTaper` (−0.74 to 0.74) removes that fraction from the lower or upper width respectively; `alternateTaper` (0 or 1) reverses it on alternating bays. `mullions` (0–6) and `transoms` (0–4) split the pane into individually addressable lights. The frame uses the existing `trim` and `rib` channels.
- `glassTint` (packed RGB, default 0x88B6CE) and `glass` (opacity 0–1) affect the pane, not its structural presence. `unglazed` (0–1, default 0) removes the sampled pane and its contact. An optically clear pane at opacity 0 is **not** an empty aperture.

Run `npx vitest run tests/unit/assets/levels-window.test.ts` for [independent +Z rays, signed tapers, held-out curved stairs, old resident digests and exact historical settings migration](../../../tests/unit/assets/levels-window.test.ts).

## Stone and architectural finishes

![Near, middle and distant geometry of an eroded bend, a double arcade and a glazed ward](fabric-lods.jpg)

Intact standalone Gallery modules, near to far from left to right. Each row keeps the camera 1.57 m above the start deck at 2% of the arc, looking toward 37%. Captured in the local Levels Babylon view in headless Chromium / SwiftShader. Counts are **render triangles**, not collider budgets:

| Passage        |   Near | Middle |   Far | Contact faces at every LOD |
| -------------- | -----: | -----: | ----: | -------------------------: |
| Limestone bend |  6,112 |  4,162 | 3,076 |                      3,076 |
| Catacombs      | 10,362 |  4,086 | 2,296 |                        308 |
| Hospital ward  |  5,060 |  2,880 |   784 |                        472 |

The far bend retains the rock and ground silhouette. The arcade loses individual stones before it loses the niche, and the ward retains its openings when floor joints and rails disappear.

[The inspection controls](../plan/README.md#material-and-construction-channels) apply to a room, an individual link or the entire graph. A skinned port keeps the same outward frame whether the adjacent wall has a rail, stone deposits, panelling or glazing. Each mapped wall uses its own longitudinal fraction and the local soffit fraction. Wall and grille decisions never depend on a venue label or preset name.

- [Relief](relief.ts) replaces a structural sheet with bounded inward facets, pinning the outer ring to each original edge. A hall roof is a second fan with coincident radial samples; each outer wall surrounding a portal is subdivided into bays that stop at the reveal. The planner's clear slab remains a conservative envelope, not an assertion that every point in an eroded module is free.
- Ground relief raises a structural lattice by at most 0.12 m, less on short spans. Its straight passage ends stay flat. Each step still owns an exact horizontal tread. The contact and visible floor use the same triangulation. Edge deposits and ceiling growth each retain a five-sided solid core across detail levels; loose chips and secondary flutes are cosmetic. The optional [normal blend](surface.ts) averages only the addressed rock-family vertices at identical packed positions across mineral boundaries; the optical slot and physical triangle stream are untouched.
- [Lining](lining.ts) fits running bonds and arch tiers to the measured chart. Alternating half courses are clipped at both ends. A blind arch has its own back, jambs, ledge, crown and returns, not a door or a hole to an exterior scene. Loose facing, rails, drop-ceiling trim, joint lines and vents remain decorative. The wall itself is solid. Repeating components are batched by paint with distinct surface ranges. Mounting a deep finish over a shallow one may hide the latter. No furnishings, automatic exterior, dynamic damage or fluid simulation are generated.
- Paving fits integral counts to avoid half a tile hanging off a bend. Longitudinal subdivisions cap at 12 per passage bay with at most 18 across it; an unclipped box fits at most 24 in either direction. Chamber sectors use radial divisions instead of leaking beyond a clipped corner. These are pitch targets, not count guarantees. A continuous low service band can run below a changing sequence of clerestories; placing the same pipe inputs on a different profile requires no new geometry code.

The [Gallery matrix](../../../tests/unit/assets/levels-shell.test.ts) exercises 49 entries at each of three detail levels, including 10 complete graphs, with strict decreasing triangle counts and full range partitions. [Independent geometry probes](../../../tests/unit/assets/levels-fabric.test.ts) inspect actual contact coordinates for a held-out curved, tapering flight with one glazed wall, one eroded wall and a rock chamber. They check both historical settings schemas, confirm that changing erosion but not pigment changes the physical witness, and verify bounded floor displacement independently of normal smoothing.

## Inspection, not construction

[Inspection](inspection.ts) evaluates the Gallery stage **after** cutting the
projection. Its eye follows the entrance or signed sweep in model metres; a
closed door is viewed from the approach. An intact room can show daylight
through actual glazing. The ungrounded section view avoids a second plane over
the shallow deck. Only surviving lit diffuser index ranges can supply the two
live preview lights. See [native review](../README.md#native-models-review).

## Local-metre surface finishes

[Stock](stock.ts) resolves the **exposed** surface once per draw from the
local room or passage finish, not the Gallery card, scene name, camera or
seed. [Skin](surface.ts) attaches that key when writing the native mesh.
This covers standalone shapes, linked and sectioned layouts, and the
[generated interior shell](../../generation/interiors/shell.ts). A parent
may still apply an explicit map or an exposed fracture section over the
finish. Neither a coating nor an inspector cutaway changes which substance
lies behind it, who owns an index range, or where a socket mates.

- A bonded, sculpted or eroded envelope has a mineral skin. Flat unpanelled
  nonmetal walls and dados use plaster; technical wall and soffit paint and
  service lines use enamel. The same batch may wrap into a ceiling.
- Floors can expose continuous bedrock, glazed tiles, a jointed concrete
  service slab or brushed deck stock. Steel, coated pipes, worn oxide,
  markings and returns react differently to moving lights. Opacity belongs
  to the pane. Lamps, controls and vegetation never receive a cladding pass.
- Mortar gaps, bevels, grooves, drains and coffer joints are already
  positioned by the actual wall, ceiling or floor chart. Use continuous
  stock to avoid a second grid crossing those features. Material treatment
  remains stable even when a coarser mesh omits small joints.
- Dry roughness uses `r + k r (1 - r)` with a per-channel bias, preserving
  both slider endpoints. Age adds scatter, a water film reduces it. Painted
  metal favours a dielectric response rather than inheriting the exposed
  alloy's specular response. Changing light tint or power cannot recolour
  another draw.
- The [shared sampler](../../../apps/client/gallery/rendering/physical-surface.ts)
  applies Eco, Standard, HD or Ultra HD independently from geometry LOD.
  Eco uses base PBR; Standard adds pigment and roughness variation; HD adds
  filtered relief under live light, Ultra HD an additional fine band when
  resolved. No per-surface textures, UV streams or extra batches are emitted.

The [three-LOD matrix](../../../tests/unit/assets/levels-shell.test.ts)
checks stock continuity and powers down a fixture in a mixed assembly.
[Context tests](../../../tests/integration/assets/gallery-contexts.test.ts)
catch a competing grain pass. [Vector tests](../../../tests/integration/vector-interiors.test.ts)
also check native room and passage batches without a Gallery stage.
