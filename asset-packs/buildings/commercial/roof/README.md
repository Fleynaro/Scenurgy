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

[The fitter](frame.ts) aligns to a long wall and takes the area centroid as the contraction centre. An atrium anchors the fitting to the fixed circulation frame instead. For a face with unit normal n at distance d, a rectangle of half spans w, b must satisfy `|nx|w + |nz|b ≤ d`. Its corresponding ellipse uses `hypot(nx w, nz b) ≤ d`. Taking the smallest admissible uniform scale over all edges seats both circular and rectangular bases on oblique, clipped and lens-shaped plates. A zero spread retains 45% of the available width. The fitter also reserves the service and terrace clearances. At this checkpoint summit fittings and service equipment have yet to be installed.

[The polygon sweep](shell.ts) joins parallel sides of similar rings, reverses the visible side on the underside of eaves, and emits one triangle at a tip. [Arc sweeps](curved.ts) revolve or extrude a truncated ellipse. Azimuth sampling doubles at Near without changing the physical gore addresses. Arc stations per half vault fall from 10 to 6 to 3. Dome stations fall from 8 to 5 to 3. Near adds framing and seams, Mid retains the primary ribs and caps, and Far keeps the envelope and primary glass boundaries. Work is linear in perimeter facets times at most five tiers, or bounded by twenty gores and ten arc segments per half profile. The [shared compiler](../../houses/mesh.ts) batches by finish with stable per-occurrence index ranges.

The slab and parapet provide physical contact. When a court is supplied the opening takes up to 24 distinct contact panes in a grid. Each is 60 mm thick and flush with the roof. The metal bars continue through the pane joints. Upper shell sheets provide optical surfaces only. Opaque shells can shade the court. Use an open flat profile above a glazed court for the clearest view. Roof access, editable damage, structural stress simulation and simulated machinery are outside this operation.

## Verification

Run `npx vitest run tests/unit/commercial-roof.test.ts` from the repository root. [The fixture](../../../../tests/unit/commercial-roof.test.ts) checks actual Float32 triangle winding, slot coverage, per-level costs and every panel against each slab half-space in 108 combinations. An independent vertical ray through a displaced court must hit the pane alone. A collapsed opening and reversed roof polygon are negative controls.

The local WebGL review used the [Babylon viewer](../../../../apps/client/gallery/rendering/README.md) on the roof plus supporting slab with seed 9023, daylight at unit intensity, no grid and 480 × 330 frames. For each explicit profile inspect perspective, front, right, back, left and top at all three levels. A chamfered baroque dome (weight 0.86, atrium on) measured 4,360 / 1,976 / 664 triangles. A 22 × 36 m industrial vault (weight 0.87, atrium on) measured 3,028 / 1,652 / 356. Primary butt joints and silhouette remain continuous. The review harness disabled gamepad listeners to accommodate the headless environment. Neither the isolated roof measurements nor a software WebGL capture establishes mobile performance.

**What if the building changes?** A shifted narrow tower and a broad covered arcade use the same terminal half-space tests. A change of owner ID or occupancy label cannot choose a profile or change a bearing. A missing court removes the pane grid. A compatible separate supplier needs its own registered operation and geometry evidence. The roof pass adds no solver or scene dispatch.
