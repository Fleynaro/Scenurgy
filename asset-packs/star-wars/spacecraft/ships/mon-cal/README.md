# MC80 · Liberty

Mon Cala supplied the Rebel Alliance with [capital cruisers](https://www.starwars.com/databank/Mon-Calamari-Star-Cruiser).
This winged drawing is the [MC80 Liberty type](https://images-cdn.fantasyflightgames.com/ffg_content/StarWarsRPG/age-of-rebellion/beta/Week%204_Low%20Res.pdf#page=6), not Home One.
In [SpaceSim](../../battle/README.md#rebel-alliance), `mc80` fills the Alliance carrier slot.
The 1,200 m standard drawing supplies all three detail tiers, nine drive outlets
and a starboard hangar. The chamber is reserved when cutting the hull;
its optical film is not the fleet shield. No docking or pilot station is implied.

The winged Mon Calamari cruiser is a parameterized Models asset. In the source images, the broad shoulders run into thin swept tips; this is different from the smoothly tapered, finless family shown in the first view. The **winged** Liberty view governs the silhouette and arrangement of the aft recess. The first view informs panel rhythm and scattered windows. The other two views inform the elongated keel sections, nested rear mantle and rolled trailing edges. The four supplied images are visual references only. No source geometry, raster textures, frames from a prior implementation or pre-lit shading feed this builder.

![Generated MC80, fore quarter](previews/mc80-reference-0.png)

![Generated MC80, aft quarter](previews/mc80-reference-1.png)

## Recipe and scale

Use **Models → Star Wars → MC80 · Liberty** or import `mc80Gallery` through `@scenurgy/star-wars-pack/spacecraft/mc80`. Four editable presets share the same generator: **Fleet standard**, **Hangar inspection** (identical to stock except for the film), **Pearl** and **Slate**.

| Control             | Range               | Effect                                                                              |
| ------------------- | ------------------- | ----------------------------------------------------------------------------------- |
| Length              | 800–1,800 m         | Scales the ship and all attached details. Stock length: 1,200 m.                    |
| Beam                | 80–130%             | Stretches local X; normals account for the change.                                  |
| Dome profile        | 70–130%             | Raises or lowers hull and fin fairings without moving the hangar.                   |
| Tip sweep           | −2 to +4% of length | Retains the wing root and shifts tips and attached trim aft for positive values.    |
| Drive exposure      | 0–100%              | Changes the projection of the nine luminous assemblies inside the folded stern.     |
| Drive luminance     | 0–140%              | Adjusts luminous discs and rings independently of the hangar and viewport lights.   |
| Lit windows         | 0–100%              | Changes the occupancy of the promenade and fairing galleries.                       |
| Hull enamel         | RGB                 | Multiplies the oxide and neutral panel pigments on the opaque shells.               |
| Paint wear          | 0–100%              | Varies oxidation and fine pigment, not scene lighting.                              |
| Surface seed        | 0–65,535            | Stable panel, cover and window variation.                                           |
| Visual hangar field | on / off            | Removes only the field and its light frame.                                         |
| Geometry detail     | Near / Medium / Far | Selects the distance tier separately from the global geometry and texture controls. |

## Construction

- **Profiles and surface.** +X is starboard, +Y dorsal and +Z forward. A drawing unit represents 1% of the selected length. A longitudinal spline specifies beam and separate upper/lower radii. A second drawing chart specifies leading edge, trailing edge and half thickness as functions of span. They are artistic estimates, not surveyed dimensions.
- **Shell and loft.** Indexed, smooth rings wrap independent pressure lobes, tip runners and the wing webs. Supporting charts carry the local taper, inclination and sweep to all attachments. Distinct owner-and-finish slots are batched by material, not by individual pane. Vertex partitions stay below the 16-bit addressing limit. These are overlapping visual shells, not a watertight boolean union.
- **Stern.** The long upper visor and a narrower lower lip wrap the nine concentric apertures. A dark annular reveal frames the smaller raised insert beneath the upper mantle. Separate cheek webs must stay outboard of the largest lateral radius. A regression test checks this at every LOD.
- **Starboard bay.** The shell contains an actual interruption: aperture boundaries are inserted as stations and angular knots at every LOD. The cheeks, back wall, ceiling, deck and transparent film use those same coordinates. The medium and close versions add framing and recessed lights. The gallery separately exposes the physical width and minimum height of the opening. Tests cast lateral rays through the _fully assembled_ body at nine sample points per tier, not only through the underlying hull.
- **Material.** The repeated linear projection is shared across enamel patches; offsets and multi-scale procedural masks vary the finish. The single atlas carries sRGB pigment only. Lighting remains dynamic. Near uses no map on Eco, then 512² / 1,024² / 2,048² on Standard / HD / Ultra. Mid and Far use 256² and 128² for non-Eco materials. Far retains all nine drive discs, primary crown and keel shapes, the aperture and the tip runners while dropping small service covers, viewport clusters and fine ribs.

![Stern recess and nine visible drive discs](previews/mc80-bank.png)

![Side bay with luminous field](previews/mc80-bay.png)

![Same camera and entrance, field off](previews/mc80-open.png)

## Reproduction and scope

The preview plan captures real Babylon output at 1,536 × 864 in the orbital context. To reproduce from the repository root in a prepared workspace, choose a fresh output directory:

```sh
npx vitest run tests/unit/mon-cal-gallery.test.ts tests/unit/mon-cal-surface.test.ts
SCENURGY_REVIEW_WIDTH=1536 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs mc80-review-out asset-packs/star-wars/spacecraft/ships/mon-cal/review.json
```

Fleet standard at **High geometry + HD material**, field on:

| Tier   | Triangles | Geometry draws | Largest pigment tile |
| ------ | --------: | -------------: | -------------------: |
| Near   |   144,678 |             11 |               1,024² |
| Medium |    35,830 |              — |                 256² |
| Far    |     7,108 |              9 |                 128² |

Near and Far counts use the same saved camera. Medium is a CPU-generated mesh count, not a browser capture. The preview images document the visible Models builder, not runtime SpaceSim integration, docking, damage, physics, or performance on a mobile device. The panel field can look regular at some angles; the close view is intentionally available for checking this and the optical rings.

![Fleet standard at Near](previews/mc80-bow.png)

![Same camera and materials at Far](previews/mc80-far.png)
