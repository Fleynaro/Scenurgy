# Venator · Crew Passage & Deck Junction

## HD inspection

### Crew Passage

![Continuous pressure passage with rib lamps and overhead rings](../hd/venator-passage.jpg)

**Venator · Crew Passage** · LOD 0 · 5,920 triangles · 15 draw calls in this view.

### Deck Junction

![Multiple crew openings meeting under one junction diffuser](../hd/venator-junction.jpg)

**Venator · Deck Junction** · LOD 0 · 2,098 triangles · 15 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Connected Decks](../layout/README.md) · [Rooms](../rooms/README.md) · [Builder](index.ts) · [Typed controls](controls.ts)

![A clear pressure run with rib lights and ceiling rings](passage.jpg)

**Models → Star Wars → Levels** exposes two independent cards. **Crew Passage** is a straight route; **Deck Junction** turns, branches or crosses by opening two to four _independent_ sides. Set `aft` and `starboard` and close the others for a quarter turn. An unused side has a solid wall and paired relief leaves, not a dormant through-hole. Standalone portals intentionally look out of their test module; every crew portal is paired in Connected Decks.

| Observation route                                   | Four-way junction                                                                  |
| --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| ![Observation gallery with real panes](windows.jpg) | ![Three of four independent passages meeting under an overhead ring](junction.jpg) |

## Measurements and construction

Use `buildVenatorPassage(lod, edits)` or `buildVenatorJunction(lod, edits)` from `@scenurgy/star-wars-pack/levels/venator/passages`. Coordinates are metres: floor centre at zero, +Y up, +Z forward. All `outlets` are outward-facing square-profile Levels sockets. They mate at the **outer** edge of the 160 mm wall, not at the ornamental reveal. A pair of piers and a separate lintel preserve the aperture in both the optical and collision streams. Every pane has its own transmissive slot and a solid contact face.

The writer sizes one tightly allocated mesh per finish and inspection group, preserving pick ranges down to the pressure trim, individual aperture surfaces, vents and panel telltales. Painted enamel, elastomer seams, bare metal, lenses and glazing get independent PBR responses. A shared procedural grain tile uses a reflected local projection; it depends on wear and LOD, not lighting. LOD 1 simplifies webs, indicator keys and lenses. LOD 2 drops maps and small trim; closed walls, window cuts, socket positions, deck planes and physical contact remain. The deck uses a fixed structural collision mesh, not animated doors, runtime light transport, an installed World recipe or a damage model.

These proportions adapt the supplied corridor studies (20:09, 20:20 and 20:21), not a surveyed or canon floor plan. Grey paint is the default. The amber **Service spine** preset edits visible parameters, not an internal style selector.

## Fields

[controls.ts](controls.ts) is the canonical range table: each tuple gives minimum, maximum, increment, default, caption and group. The cards and direct entry points share a validator. Shared room fields use the same names; fields only affect their associated features.

| Input                                                    | Meaning                                                                                                         |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `width`, `length`, `height`                              | Outer beam and run; inside headroom. Straight default 6 × 18 × 4 m, junction 6 × 7 × 4 m.                       |
| `doorWidth`, `doorHeight`                                | Finished pressure opening, 2.4 × 2.8 m stock.                                                                   |
| `pitch`, `chamfer`, `rail`                               | Target plating spacing, fillet size and frame section. Divide into whole bays before sizing groups of fixtures. |
| `enamel`, `floor`, `edge`, `wear`, `roughness`           | Wall, deck and structural RGB, grain strength and paint microfacet roughness.                                   |
| `lamp`, `signal`, `gain`, `iris`                         | Diffuser and panel RGB, emitter gain and reference overhead radius. Apertures constrain maximum lens size.      |
| `portGlass`, `starboardGlass`, `opacity`, `sill`, `tint` | Enable either observation wall; change optical opacity, lower rim height and glazing RGB.                       |
| `frequency`, `tracks`, `vaults`                          | Cabinet spacing in bays (zero disables), pairs of deck guide tracks and circular rather than strip overheads.   |
| `fore`, `aft`, `port`, `starboard`                       | Exposed junction passages. At least two must remain open.                                                       |
| `lod`, `cutaway`                                         | One representation, 0–2. Optionally remove the overhead draw group from preview only.                           |

## Inspection

Native Models renderer, studio intensity 1.35, no grid or rotation. See [render instructions](../layout/README.md#inspection) for the camera format. The three pictures use `venator-passage 0 .45 1.54 -8.55 0 2 2 1.12`, `venator-passage 1 1.7 1.44 -8.92 -.63 1.72 .29 1.17` and `venator-junction 0 -1.7 1.64 -2.5 .9 2 1 1.35`.

Representative intact triangle / material batch / resident geometry+map byte counts:

| Model    | LOD 0                | LOD 1                | LOD 2               |
| -------- | -------------------- | -------------------- | ------------------- |
| Passage  | 5,920 / 15 / 502,176 | 3,064 / 15 / 238,576 | 1,378 / 13 / 77,868 |
| Junction | 2,098 / 15 / 216,236 | 1,406 / 14 / 116,244 | 844 / 12 / 46,920   |
