# Commercial roof construction

[Commercial buildings](../README.md) · [Builder rules](../../AGENTS.md) · [Asset SDK](../../../../packages/asset-sdk/README.md)

[The control declarations](controls.ts) supply the commercial parameter decoder and gallery with a single set of defaults and domains. This module has no worker, registry entry, scene selection or renderer of its own. The host building owns the structural slab, its physical contacts and the roof assembly identity.

The controls describe the profile above the last slab of one wing. Dimensions are in local metres, with +Y up and +Z toward the street. A rotated, displaced or tapered upper floor needs its own support polygon. Ground-floor dimensions cannot establish roof support.

| Selection                                                | Default    | Scope                                                                                                           |
| -------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------- |
| `roof`                                                   | `auto`     | An explicit choice pins flat, pediment, pavilion, mansard, dome, vault, pyramid, stepped or spire construction. |
| `pitch`, `crownSpan`                                     | 0.45, 0.77 | Relative rise and plan coverage of a raised crown.                                                              |
| `roofGlazing`, `roofRibs`                                | 0.78, 0.5  | Relative amount of glazing on suitable structures and spacing of their framing.                                 |
| `roofTiers`                                              | 3          | Integer in 1–5 for pavilion and stepped profiles.                                                               |
| `overhang`, `parapet`                                    | 0.25, 0.38 | Cornice projection and perimeter height.                                                                        |
| `lantern`, `rooftopTerrace`, `plant`, `solar`, `antenna` | 0          | Optional upper fittings and service equipment. Zero omits a fitting.                                            |

Every continuous control takes a value from zero through one. The editor increment is 0.01. The commercial decoder owns input rejection. These are architectural controls, with no implied rooftop route, mechanical simulation or guarantee of an inhabited space under a glazed roof.

## Construction and limits

[The entry point](index.ts) receives a [Draft](../../houses/draft.ts), checked tower parameters, a roof assembly ID, the clockwise inner wall ring in tower axes, and an optional rectangular court. It appends stock and convex faces for the requested level. The caller owns the slab and applies the same transform to the completed wing. Automatic profile selection compares style weights with the neutral flat roof. Explicit shapes take precedence even at maximum weight in an unrelated style. Shape and framing are deterministic without consuming the seed stream.

[The fitter](frame.ts) aligns to a long wall and takes the area centroid as the contraction centre. An atrium anchors the fitting to the fixed circulation frame instead. For a face with unit normal n at distance d, a rectangle of half spans w, b must satisfy `|nx|w + |nz|b ≤ d`. Its corresponding ellipse uses `hypot(nx w, nz b) ≤ d`. Taking the smallest admissible uniform scale over all edges seats both circular and rectangular bases on oblique, clipped and lens-shaped plates. A zero spread retains 45% of the available width. The fitter also reserves the service and terrace clearances. The fitting itself allocates no mesh buffers or persistent simulation state.

[The polygon sweep](shell.ts) joins parallel sides of similar rings, reverses the visible side on the underside of eaves, and emits one triangle at a tip. [Arc sweeps](curved.ts) revolve or extrude a truncated ellipse. Azimuth sampling doubles at Near without changing the physical gore addresses. Arc stations per half vault fall from 10 to 6 to 3. Dome stations fall from 8 to 5 to 3. Near adds framing and seams, Mid retains the primary ribs and caps, and Far keeps the envelope and primary glass boundaries. Work is linear in perimeter facets times at most five tiers, or bounded by twenty gores and ten arc segments per half profile. The [shared compiler](../../houses/mesh.ts) batches by finish with stable per-occurrence index ranges.

[Pitched roof details](relief.ts) use local wall lengths and actual slope stations. A boss attaches each roundel to its pediment. Rising diamond bars intersect the retained top width of a pyramid, including the case of a truncated summit. Hoods on a mansard are louvred fittings with opaque backing. A short edge cannot acquire a grille wider than its bearing. One perimeter admits at most 14 hoods or 32 pairs of diagonal bars. Setting ornament to zero releases decorative vents and pediment relief while retaining structural glazing bars.

[The fittings](fittings.ts) reserve an apex disk before the shell is swept. A missing summit fitting releases that disk. With both options selected the aerial stands on the lantern's own octagonal cap. The base diameter bound uses the octagon's apothem even at Far. Up to three ventilator units and eight tilted solar modules sit on disjoint portions of the service strip. Racks reach from the slab to the underside of each collector. A terrace widens the reserved perimeter and adds a glazed guard. Applied paving contracts to the nearest supporting line of any atrium with an extra allowance for its frame.

The slab, parapet, terrace rail and equipment cases provide physical contact. When a court is supplied the opening takes up to 24 distinct contact panes in a grid. Each is 60 mm thick and flush with the roof. The metal bars continue through the pane joints. Upper shell sheets, solar installations, aerials and trim provide optical surfaces only. Opaque shells can shade the court. Use an open flat profile above a glazed court for the clearest view. Roof access, editable damage, structural stress simulation and simulated machinery are outside this operation.

## Verification

Run `npx vitest run tests/unit/commercial-roof.test.ts` from the repository root. [The fixture](../../../../tests/unit/commercial-roof.test.ts) checks actual Float32 triangle winding, slot coverage, per-level costs and every panel against each slab half-space in 108 combinations. An independent vertical ray through a displaced court must hit the pane alone. A second displacement test checks that every lantern sill lands on a real deck and that its mast remains seated on a narrow rotated lens. A collapsed opening and reversed roof polygon are negative controls.

The [Babylon viewer](../../../../apps/client/gallery/rendering/README.md) rendered the isolated roof plus the unexpanded terminal slab for nine profiles, using seed 9023, daylight at unit intensity, no grid and 480 × 330 frames. Each group in [the review sheet](inspection.jpg) shows Near, Mid and Far in row order. Columns show perspective, front, right, back, left and top.

![Glazed cupola, shopping arcade, aerial and services in six views at each detail level](inspection.jpg)

Use the following changes to [the defaults](../parameters.ts) to reproduce the four retained crops. Measurements include the slab. Byte counts sum actual position, normal and index buffers and exclude metadata and GPU memory.

| Profile and changes                                            | Near triangles |   Mid | Far | Near bytes | Draws |
| -------------------------------------------------------------- | -------------: | ----: | --: | ---------: | ----: |
| Dome, chamfer, baroque 0.86, lantern 0.8, atrium on            |          4,764 | 2,252 | 844 |    256,296 |     7 |
| Vault, industrial 0.87, 22 × 36 m, atrium on                   |          3,028 | 1,652 | 356 |    164,472 |     7 |
| Spire, polygon, scifi 1, antenna 1                             |          1,424 |   716 | 548 |     76,176 |     8 |
| Flat, atrium on, plant, solar, antenna and rooftopTerrace at 1 |          1,180 |   820 | 644 |     63,720 |     9 |

The lantern meets its shoulder in side view. The overhead flat study separates solar and intake rows from the court. The distant vault has visible faceting, with no claim of pixel equivalence. The review harness disabled gamepad listeners to accommodate headless Chromium. Neither the isolated roof measurements nor software WebGL captures establish mobile performance.

[The second sheet](relief.jpg) shows the same camera sequence for the relief review. Use a neoclassical pediment (`neoclassical=1`), a glazed pyramid (`highTech=1`, `roofGlazing=1`) and a mansard (`artNouveau=1`). The original unbroken fields read poorly from the street. Now the roundels and hoods remain identifiable at Mid, and the hips support the ends of the thinner lattice. At Far the projecting details disappear.

**What if the building changes?** A shifted narrow tower and a broad covered arcade use the same terminal half-space tests. A change of owner ID or occupancy label cannot choose a profile or change a bearing. A missing court removes the pane grid. A compatible separate supplier needs its own registered operation and geometry evidence. The roof pass adds no solver or scene dispatch.
