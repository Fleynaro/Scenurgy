# Death Star interior

## HD inspection

The first view is inside the assembled sector, above the flight deck. The overlook glass and deck below are part of the same model. The [station guide](station/README.md) shows all nine pedestrian modules.

![View from the connected upper overlook through glass into the flight bay below](hd/death-star-deck.jpg)

**Death Star · Hangar sector** · LOD 1 · 110,824 triangles · 27 draw calls in this view.

The [13-view capture plan](hd-review.json) selects **HD + context** in the Babylon Models viewer. Geometry LOD stays independent: the assembly uses LOD 1 and individual cards use LOD 0. The camera and the two local lights come from the shared inspection rig. These are 1536 × 864 Chromium captures, not light maps or mobile performance measurements.

From the repository root, choose a new output directory. Inspect the resulting images before replacing the reviewed files in `hd/`.

```sh
node tools/provider-fixtures/asset-review.mjs .review-death-star asset-packs/star-wars/levels/death-star/hd-review.json
```

<!-- End of HD inspection -->

[Star Wars Levels](../README.md)

The [complete hangar sector](assembly/README.md) is a modular interpretation of
the Movie Battles II `mb2_deathstar` references. It connects two hangars,
their glazed overlooks, operations rooms and the lower light gallery.
Most rooms and corridors are also available as editable Models cards.

| Components                                                    | Reuse                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| [Station](station/README.md)                                  | Passages, junctions, stairs and independent rooms, including Hall 1.                      |
| [Hangar](hangar/README.md) and [overlook](overlook/README.md) | One true vertical sightline; glass is optically transmissive but blocks physical passage. |
| [Light gallery](channel/README.md)                            | Separate architectural light installation and pedestrian passage.                         |
| [Assembly](assembly/README.md)                                | Worked example, port checks, three LODs and Babylon captures.                             |

These previews do not install World generation rules, simulate a weapon, or
claim to reproduce the original map's surveyed dimensions.

![Upper gallery looking into its lower hangar](assembly/window.jpg)

In Models, open `/models.html?model=star-wars%2Fdeath-star-deck`.
