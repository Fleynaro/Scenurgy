# Venator-class Star Destroyer · decks

## HD inspection

This view follows the connected passage into the relay hall. Open each deck guide for its standalone view, including both hangars and the upper bridge.

![Looking through aligned crew thresholds into the connected relay hall](hd/venator-layout.jpg)

**Venator · Connected Decks** · LOD 1 · 102,956 triangles · 86 draw calls in this view.

The [11-view capture plan](hd-review.json) selects **HD + context** in the Babylon Models viewer. Geometry LOD stays independent: the assembly uses LOD 1 and individual cards use LOD 0. The camera and the two local lights come from the shared inspection rig. These are 1536 × 864 Chromium captures, not light maps or mobile performance measurements.

From the repository root, choose a new output directory. Inspect the resulting images before replacing the reviewed files in `hd/`.

```sh
node tools/provider-fixtures/asset-review.mjs .review-venator asset-packs/star-wars/levels/venator/hd-review.json
```

<!-- End of HD inspection -->

[Star Wars Levels](../README.md) · [Ship builder](../../spacecraft/ships/venator/README.md) · [Hull installation](installation/README.md)

The [reference set](https://github.com/Fleynaro/WorldGen/tree/ec24fa26addc8b4c02138ca23afe01235c11b667/model_references/star_wars/Venator-class%20Star%20Destroyer)
shows a long dorsal hangar in the bow, a smaller lateral hangar beneath the
aft towers and a command deck high above the flight level. The geometry is
procedural, not copied from a game. Its explicit scale and room placements
are working dimensions for this model, not a canonical blueprint.

![The assembled interior in survey mode, with both hangars and the upper bridge](connected.jpg)

| Module                                                      | Use                                                     |
| ----------------------------------------------------------- | ------------------------------------------------------- |
| [Hangars](hangars/README.md)                                | Open dorsal flight deck and shorter starboard aft bay.  |
| [Command bridge](bridge/README.md)                          | Forward glazing, sunken stations and rear crew passage. |
| [Turbolift](lift/README.md)                                 | Stationary cabin with two protected landings.           |
| [Passages](passages/README.md) and [rooms](rooms/README.md) | Reusable bays, junctions, stairs and side compartments. |
| [Connected decks](layout/README.md)                         | Full route, 25 modules, 24 physically probed seams.     |

The complete interior links finished-floor ports in true metres. The
stationary lift has two separately walkable landings; the deck does not
claim an unbroken pedestrian route through the shaft. In the exterior card
the Generate interiors toggle installs the two hangar modules and the
bridge where the hull actually has openings. This inspection projection is
distinct from the walkable interior and does not install a World generation
recipe. Far detail omits the room meshes.

The red dorsal shutters are static hinged/track geometry controlled by
Hangar opening. There is no transport, door animation, weapon behaviour,
crew or new vehicle geometry. Neutral wall and deck pigments remain
independent of scene lighting. Lenses and status indicators may emit;
surface maps do not store their spill.
