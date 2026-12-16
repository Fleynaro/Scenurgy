# AAT · Trade Federation

[Ground vehicles](../README.md) · [Models card](index.ts) · [Survey](../../../../../tools/aat-survey/README.md) · [Tests](../../../../../tests/unit/aat.test.ts)

![Naboo ochre, deck view](hd.jpg)

**Artwork:** [–Star Wars– AAT](https://sketchfab.com/3d-models/star-wars-aat-9ed126f4616a482fabee52b0e0d46e52) by ARKON MAREK (ARKON-83), adapted under [CC BY 4.0](LICENSE.mesh.md). This includes the exterior in the screenshots. No GLB image, material, UV chart or screenshot texture is used.

## Inspect

Open Models → Star Wars → Vehicles → **AAT · Trade Federation**. Choose **Naboo ochre**, select the round lid or its handle, then set **Roof hatch** to Open. Move it back to Closed to check the seal. **Cabin section** cuts the +X shell away for a side view of the connecting stair and ladder. It does not move the landing, the cap or the seats.

The exterior retains the supplied mesh; the interior interprets the two levels of the supplied section drawing. An upper observation chair sits below the cover. Six steps and five ladder rungs connect the landing with the forward pilot area and its pair of offset crew stations. A second cut pierces three original surface layers below the upper seat. The instruments are visual details, not active gameplay panels. The seat geometry is unoccupied, without actor attachment, boarding or walking logic.

## Edit

The four presets are starting values, not hard-coded shapes. **Blue slate** stretches the shell and changes the instrument light, trim and wall frames. **Dust and oxide** varies weathering, proportions, armrests and lid travel independently. The authoritative [24-field control table](parameters.ts) uses:

- Uniform display scale 0.2–2 and breadth, height and length multipliers 0.87–1.18, 0.92–1.16 and 0.90–1.14. The closed reference envelope is 7.800 × 4.634 × 9.769 m (X, Y, Z). +Y is up, +Z forward. The support plane is Y=0, centred under the visual bounds.
- End angle 93–117° and travel time 0.35–2.5 s. These configure the live hinge, not the current pose. A single motion carries the original dome, skirt seal, link, grip, liner and studs. The sleeve and pivot cheeks remain fixed. The nominal throat is about 0.9 m across.
- Pilot/observer cushion frame 0.36–0.53 m, armrests on/off, 3–9 wall frames and 2–9 columns of indicators. The two crew seats use 85% of that width.
- Five independent tints, clear finish, scuffing, tonal variation, streaks, panel pitch (1.8–4.6 m), weathering seed and lamp brightness. [Enamel](enamel.ts) uses coherent seeded pigment, curved abrasion on the front lip and scattered exposed-metal flecks. It does not draw rectangular courses. Actual joins and trim geometry mark panel boundaries. The hatch, seats and cabin stay on their original shapes and interior finishes. Canopy and observation instrument emitters supply the two local practical lights. The stepped passage has separate inset liners and small low-level lenses. Lighting is never drawn into the pigment.
- LOD 0/1/2 and sectional view off/on. The distances retain the deck mount, roof aperture, room arrangement and receiving floor. The static contact includes the fixed envelope and stepped deck, **not** the moving lid: closing it seals the visible geometry, not a dynamic physics barrier. There is no flight or driving integration.

## Geometry and verification

The [shell](shell.ts) decodes only the needed visibility layers. Near restores small exterior relief, hatch studs and rolled upholstery. Each cushion is rounded against its inset core, including headrests and separate armrest pads, so the padded shape does not expand into the stair or hatch. Mid omits trim; Far preserves major silhouettes. The separate Eco device setting caps Near to Mid. At Near, Standard/High/Ultra use 32/48/64 segments for the new hatch surround. Material quality selects a 128/256/1024/2048 px square RGBA atlas shared by exterior painted draws (64 KiB / 256 KiB / 4 MiB / 16 MiB before mips). The extra high-tier resolution is deliberately charged only to the exterior. The separate legacy cabin swatch is held only when at least one of its painted fittings is resident; exterior panels never sample it. Source normals are transformed with the inverse transpose. Back-facing corner normals use the actual polygon normal rather than crossing a sharp edge.

Six blind decorative oval insets replace the darker donor inserts. [Fascia](fascia.ts) preserves the stock boundary loops and fits a thin dark oval lip and flat closed backing, with continuous normals instead of a faceted fan. The leading face now changes from bronze to dark stock at one continuous height, rather than by triangle centroid. The side-matched exterior surface and lower skirt paint are the only geometry edits in this revision. The three paired positions retain their real stock coordinates at all LODs; the rims are never articulated or physically activated. The fixed proxy still comes from the unchanged donor and excludes the moving top lid as before.

The roof, left and right fairings, body, skirt and cabin have separate ownership. Its surface partition maps every face to the construction owner, part type and stock, including after Models separates the moving lid. The field of view and cutaway do not change the physical contact digest. This is a static display asset without a dedicated fracture simulation.

## Native review

![Curved front lip, exterior enamel at HD](lip.jpg)

| Distance | Triangles | Raw geometry bytes | Parts | Paint batches |
| --- | ---: | ---: | ---: | ---: |
| Near | 25,891 | 1,781,610 | 239 | 11 |
| Mid | 16,211 | 1,163,370 | 181 | 10 |
| Far | 9,863 | 735,330 | 131 | 9 |

Fixed recipe: Naboo ochre, seed 1103, Standard geometry. Raw counts come from the geometry test, exclude UV, material storage and the separate 8,145-triangle fixed proxy. On the featured HD frame (Ultra geometry), the same hull is 7.7999 × 4.6339 × 9.7679 m with 33,451 triangles, 83,673 vertices and 2,208,858 raw geometry bytes. Models measures 7,949,042 bytes for the inspected arrays and both shared pixel buffers. Deck presentation uses two local lights and one 1024 px exterior map and one 512 px cabin map (6,990,504 bytes total with mips). The lead frame recorded 19 draw calls including presentation. This is Chromium WebGL2 with software rasterization, not a hardware or mobile FPS measurement.

| Closed | Open |
| --- | --- |
| ![Stock cover and grip](closed.jpg) | ![Exposed opening and upper station](open.jpg) |

![Two levels and the connecting ladder with the roof open](section.jpg)

![Lower crew cabin with padded seats, controls and canopy lights](pilot.jpg)

The screenshots are actual Models provider output through the shared Babylon viewer, 1536 × 864, studio lighting on the deck. The current exterior lead and lip views use the revised paint, Ultra geometry and HD material. The retained hatch/section and cabin shots are from the previous paint review and document their unchanged shapes and movement. Source contours remain faceted on the outer rim; changing the new liner resolution will not smooth the source. The sectional view exposes the inside of a single-sided exterior, not a complete architectural lining.

Run these from the repository root:

```sh
npx vitest run tests/unit/aat.test.ts
node tools/provider-fixtures/asset-review.mjs review-aat asset-packs/star-wars/vehicles/ground/aat/frames.json
```

Use a fresh output directory. The [review plan](frames.json) reproduces the static presets and comparison views. The live open state is **not** an input field: for the open frame use the closed camera and move Roof hatch to its endpoint. For the section frame, use the Cabin section preset, its default camera and Open. The tests also exercise the real interaction partition and player: a 5 × 5 grid of vertical probes checks closure, clearance and closure again; three more rays reach the stair landing through the upper floor. Both ends of each picking range retain the physical part and substance at each distance. A separate test checks that equivalent positions retain the same enamel coordinates across a part's seams.

The before/after paint gate rebuilt original and revised providers using the same camera and lighting. Ordered position/normal streams per surface slot outside the skirt matched exactly, as did the entire fixed contact mesh. The final wear samples the measured leading edge as a nonuniform reference band, so elongated deposits follow the skirt instead of a regular stamped course. A finite set of distance-filtered chips and narrow scratches adds clean marks, not repeated winding bands. The sharpened pigment layer adds no lighting data.
