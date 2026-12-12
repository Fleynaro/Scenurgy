# Roof controls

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

Run `npm run typecheck` to check the declarations against the shared field helpers. Validate parameter domains and generated mesh evidence when the roof geometry is integrated.
