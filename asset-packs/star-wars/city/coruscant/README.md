# Coruscant · Senate District

[City kit](../README.md) · [Composition](index.ts) · [Address book](plots.ts) · [Survey](plan.ts)

Open `/models.html?model=star-wars%2Fcoruscant`. This is an original, bounded,
static skyline study, not a canonical street map or a navigable planetary
simulation. The viewing direction is north (+Z). The raised Senate chamber
is on the far plaza and the lower terraced forum occupies the near plaza.
These are the only two projecting civic roofs. The five-spired Temple
sits on a separate 1,290 m square reservation, with a 225 m border per side.

## Keep the civic skyline open

Rather than adjusting the camera, the address book moves tall envelopes to
the skyline beyond each precinct. The near-field stock is low-rise. The
[survey](plan.ts) checks the shortest horizontal distance to the **edge of
a rotated tower reservation** with a roof above Y = 150 m. The other two
landmarks do not count as ordinary towers. These are the results at 125%
rise (the most demanding setting), measured from each site's centre:

| Site   | Core width | Pad width | Protected radius | Nearest tall bearing |
| ------ | ---------: | --------: | ---------------: | -------------------: |
| Senate |    1,120 m |   1,580 m |          1,450 m |              1,477 m |
| Forum  |      646 m |     908 m |            880 m |                904 m |
| Temple |      840 m |   1,290 m |          1,510 m |              1,521 m |

[Approaches](approaches.ts) supply the perimeter galleries, rings of paving,
paired lamp standards and two sloping architectural links: forum to Senate
and Temple to Senate. Their contacts come from actual pad edges. The elements
reuse the skyline batches. A bridge here is a visible structure, not proof
of pathfinding, collision or a playable route.

## What changes

- **Skyline:** rise scales ordinary tower heights from 65% to 125%,
  subject to each tower's 40–1,750 m buildable height range.
  It leaves both civic silhouettes, the Temple and every address fixed.
  To change an individual building, edit its tuple in the address book or
  mount a new [workshop](../buildings/README.md) section at that address.
  Each tuple records ID, X, Z, width, depth, height, recipe, yaw, deck Y and
  minimum LOD. The minimum lets the far skyline use cheaper sections even
  at maximum foreground detail.
- **Landscape:** seed and coverage subdivide _unreserved_ land. Seam is the
  service gap in metres, slope the retaining taper in percent, baseY the
  trench floor. Equipment controls rooftop plant density; panelPitch and
  spanInterval are the repeat length and crossing interval in metres.
  [Terrain details](../terrain/README.md)
- **Glazing:** occupancy and circuits choose occupied offices; windowWidth and
  windowHeight vary sash area. Network limits available power and trim controls
  brushed-metal finish. Window RGB is pigment; an independent scalar mask
  gates emission. No night shading, light pools or halos are painted into walls.
- **Inspection:** geometry LOD 0/1/2, phase 0–100 (day through sunset to
  moonlight), visibility in metres. Renderer HD is separate from geometry LOD.
  The horizon, key, ambient source, haze and powered emitters follow one
  continuous phase. Context is required to see the authored sky.
- **Scope:** 309 workshop occurrences and one Temple exterior. No vehicles,
  interiors, physics, traffic or World installation. Triangles are grouped by
  surface stock rather than by building or window. The
  [tests](../../../../tests/integration/assets/coruscant.test.ts) check the
  rotated envelopes against the actual indexed vertices, measure all three
  detail budgets and compare geometry, surface IDs, UVs and material pixels
  byte-for-byte between time presets.

## One viewpoint, three skies

| Daylight                                                 | Golden hour                                                 | Night shift                                                |
| -------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------- |
| [![Daylight over the two civic roofs](day.jpg)](day.jpg) | [![Sun setting behind the five spires](dusk.jpg)](dusk.jpg) | [![Occupied windows and roof lamps](night.jpg)](night.jpg) |

### From the approaches

| Senate causeway                                                                       | Forum terrace                                                                 |
| ------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [![Paired support pylons, rolled overhang and service gallery](upper.jpg)](upper.jpg) | [![Stepped metal drum and recessed thermal bands](lower.jpg)](lower.jpg)      |
| [![Open Temple precinct](sanctuary.jpg)](sanctuary.jpg)                               | [![Mineral facade, graphite glazing and arch relief](facade.jpg)](facade.jpg) |

These captures are from the Babylon Models viewer in Chromium, 1536 × 864,
HD, context on, geometry LOD 0. The 10.8 km square model reported 280,192
triangles in 36 draws plus the sky. The medium and far projections use
221,936 / 115,758 triangles and 34 / 30 model draws respectively. At HD near the renderer uses 8×
anisotropy, seven uploaded textures and a 2048² shadow map. These figures are
not mobile timings. Each close shot uses the same geometry and a different
camera. Render the [shot list](hd-review.json) into an unused directory:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1536 node tools/provider-fixtures/asset-review.mjs NEW_DIR asset-packs/star-wars/city/coruscant/hd-review.json
npx vitest run tests/integration/assets/coruscant.test.ts tests/unit/gallery-quality.test.ts
```
