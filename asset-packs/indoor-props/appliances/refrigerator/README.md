# Refrigerator

Insulated cold-storage cabinet with independently divided doors, cooling slots, pull rails and configurable instrumentation.

![Refrigerator, direct near-level geometry](preview.jpg)

The CPU studio render above uses **French door**, not a concept illustration. Open `/models.html?model=indoor-props/refrigerator` in the local gallery after `npm run dev`. [Recipe](index.ts) · [Category](../README.md) · [Construction and testing](../../technical/README.md).

## Editable examples

![Four edited refrigeration layouts](variants.jpg)

- **French door**: Contemporary twin doors, two freezer drawers and a small control panel.
- **Compact apartment**: Single enamel door, short chrome pull and a plain compressor grille.
- **Orbital galley**: Three independently sealed columns, four drawers, glowing status lines and external radiator ribs.
- **Clinical cold store**: Tall two-bay cabinet with a continuous lower drawer and simple serviceable handles.

## Parameters

Right-handed millimetres before uniform scaling; +Y up, +Z front. Choose a preset, then override any cells independently. Colour values are packed sRGB8.

| Key            | Range         | Step |   Default | Meaning                                                                              |
| -------------- | ------------- | ---: | --------: | ------------------------------------------------------------------------------------ |
| `width`        | 490 … 1350 mm |    1 |       890 | Overall width before side ribs.                                                      |
| `height`       | 860 … 2430 mm |    1 |      1870 | Cabinet height including the compressor plinth.                                      |
| `depth`        | 450 … 990 mm  |    1 |       710 | Depth before the seal and insulated door.                                            |
| `doors`        | 1 … 3         |    1 |         2 | Upper door count across the cabinet.                                                 |
| `drawers`      | 0 … 4         |    1 |         2 | Full-width lower freezer drawers. Zero makes the upper doors full height.            |
| `freezerShare` | 0.2 … 0.58    | 0.01 |      0.34 | Height reserved for the lower drawers, when present.                                 |
| `doorDepth`    | 22 … 85 mm    |    1 |        53 | Thickness of the insulated fascia.                                                   |
| `edge`         | 2 … 38 mm     |    1 |        18 | Edge break before clamping to narrow panels.                                         |
| `vents`        | 4 … 29        |    1 |        17 | Front cooling louvres.                                                               |
| `plinth`       | 40 … 156 mm   |    1 |        84 | Compressor compartment cover height.                                                 |
| `pullLength`   | 0 … 0.91      | 0.01 |      0.57 | Handle length as a fraction of panel height. Zero leaves handleless fronts.          |
| `pullGap`      | 12 … 64 mm    |    1 |        33 | Stand-off of the door pull above its panel.                                          |
| `display`      | 0 … 0.76      | 0.01 |       0.4 | Instrument width relative to a door. Zero removes instrumentation.                   |
| `lightRails`   | 0 … 3         |    1 |         0 | Number of thin lit status rails per door.                                            |
| `sideRibs`     | 0 … 9         |    1 |         0 | Number of lateral heat-exchanger ribs per side.                                      |
| `trimWidth`    | 0 … 19 mm     |    1 |         3 | Edge insert thickness. Zero leaves flush fronts.                                     |
| `size`         | 0.5 … 2 ×     | 0.01 |         1 | Uniform scale around the support plane. Local dimensions are in nominal millimetres. |
| `paint`        | 0 … 16777215  |    1 | `#b5bfc6` | Main coating, packed sRGB8.                                                          |
| `trim`         | 0 … 16777215  |    1 | `#146575` | Independent insert or control colour, packed sRGB8.                                  |
| `metallic`     | 0 … 1         | 0.01 |      0.69 | Metal exposure of the main coating; zero is a dielectric.                            |
| `polish`       | 0 … 1         | 0.01 |      0.78 | Polish main coating and trim from satin to glossy.                                   |
| `wear`         | 0 … 1         | 0.01 |      0.06 | Surface abrasion on the coatings, without altering the silhouette.                   |
| `lod`          | 0 … 2         |    1 |         0 | 0 inspection, 1 room scale, 2 distant silhouette.                                    |

## Construction evidence

Default envelope (X × Y × Z): 890.0 × 1870.0 × 808.0 mm. Pick families: `cabinet`, `cooling`, `doors`, `drawers`. The same static occupancy box is retained at every level; only actual emitted surfaces are pickable.

| LOD | Triangles | Buffer bytes | Draws | Visible slots |
| --- | --------: | -----------: | ----: | ------------: |
| 0   |      2224 |       114720 |     6 |            44 |
| 1   |       720 |        33120 |     6 |            44 |
| 2   |       300 |        12744 |     4 |            17 |

## Placing refrigeration in a generated World

The [optional powered kitchen request](../../../../apps/client/player/examples/powered-kitchen.json)
is editable through **Custom presets → Import**. It asks for the capability
`props:Refrigeration`, a fitted home that serves it, and an explicit
`technology:availableIn` declaration for `props:PoweredCooling` within a
surveyed polygon. Installations can opt into other pack-owned technologies
through the same operation without adding appliance-specific branches to the planner.

Every cell occupied by the placed cabinet must be fully authorized. A denial
can cut into the interior of a cell even if it misses the centre; a missing
declaration is not evidence of power. Keeping the same support and increasing
richness, changing coatings or choosing a recent period cannot override this.
The fitted room separately verifies the real cabinet base and actual room
floor, and **Continue** checks the original entered policy again. This is
static availability for an exact imported edition, not a live power-grid or
temperature simulation. Standard, old fitted houses, and the gallery builder
keep their existing behavior.

## Native Models review

![Refrigerator · French door · native Babylon HD](context.jpg)

**Refrigerator · French door** · 2,224 triangles.

[HD settings and reproduction](../../README.md#native-models-review)
