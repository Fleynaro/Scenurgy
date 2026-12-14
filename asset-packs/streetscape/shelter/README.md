# Waiting shelters and canopies

[Streetscape](../README.md) · [Frame, canopy and screens](index.ts)

A connected outdoor canopy, not a closed building or route generator. The front opens toward +Z. The entrance is at (0,0,depth / 2), with a separate fascia mount. Rear posts follow each bay boundary; front posts exist only at the two ends, leaving a clear opening. Each foot requests its share of the nominal 460 kg estimate. The optional leaning rail has its own attachment and brackets rather than an unrelated bench placed by this builder.

The roof rises by 4 × crown × u × (1−u) + lean × u above eave height, where u goes from the rear to the front. A pitched roof needs only one flat span. An arched roof uses eight breaks across depth. Instead of rotating a box and creating air gaps, each strip uses matching vertical end planes and grade shear. Intermediates retain separate ribs. Screens occupy the rear and either end independently. Each bay gets one more pane than the mullion count. **Vacancy** removes the central share, by pane centre, including its hit slot, collider and applied bands. A screen-free opening still has its structural border. Glass tint is separate from its fixed optical transmission. A glass roof is independent of the windscreen material.

Near retains base collars. Mid drops small fittings, far drops shoes and glass bands. Neither simplification seals the entrance. Complexity grows with bays × (roof segments + mullions × bands). The dedicated ray test looks through the open front and resolves a pane; deleting the pane frees both visibility and its physical proxy. No transport timetable, display logic or gameplay service is installed.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key            | Effect                        | Domain / step          | Default   |
| -------------- | ----------------------------- | ---------------------- | --------- |
| `lod`          | Geometry detail               | near, mid, far         | `near`    |
| `bays`         | Shelter bays                  | 1 … 6 / 1              | `3`       |
| `pitch`        | Bay pitch                     | 0.85 … 2.2 m / 0.01    | `1.3`     |
| `depth`        | Roof depth between columns    | 1 … 2.9 m / 0.01       | `1.55`    |
| `height`       | Eave height                   | 2.15 … 4 m / 0.01      | `2.55`    |
| `crown`        | Barrel rise                   | 0 … 0.86 m / 0.01      | `0.33`    |
| `lean`         | Rise toward the front         | -0.22 … 0.45 m / 0.01  | `0`       |
| `overhang`     | Roof end extension            | 0.06 … 0.55 m / 0.01   | `0.18`    |
| `gauge`        | Column width                  | 0.055 … 0.17 m / 0.005 | `0.085`   |
| `thickness`    | Roof sheet gauge              | 0.025 … 0.12 m / 0.005 | `0.055`   |
| `frame`        | Frame stock                   | metal, wood            | `metal`   |
| `roof`         | Roof skin                     | metal, wood, glass     | `metal`   |
| `glazing`      | Screen stock                  | glass, wood, metal     | `glass`   |
| `round`        | Round columns                 | on / off               | `false`   |
| `back`         | Rear screens                  | on / off               | `true`    |
| `left`         | Left return                   | on / off               | `true`    |
| `right`        | Right return                  | on / off               | `false`   |
| `screen`       | Screen height fraction        | 0.45 … 0.9 / 0.01      | `0.82`    |
| `mullions`     | Vertical pane divisions       | 0 … 4 / 1              | `1`       |
| `markers`      | Screen safety bands           | 0 … 4 / 1              | `2`       |
| `vacancy`      | Missing central pane fraction | 0 … 1 / 0.01           | `0`       |
| `leanRail`     | Rear leaning rail             | on / off               | `true`    |
| `canopyLights` | Under-eave light strips       | 0 … 5 / 1              | `2`       |
| `glass`        | Screen tint                   | sRGB8                  | `#6bacc1` |
| `wear`         | Surface weathering            | 0 … 1 / 0.01           | `0.13`    |
| `polish`       | Finish gloss                  | 0 … 1 / 0.01           | `0.44`    |
| `metal`        | Metal coating                 | sRGB8                  | `#31454d` |
| `trim`         | Fittings                      | sRGB8                  | `#bf9357` |
| `light`        | Diffuser                      | sRGB8                  | `#ffdc92` |
| `emission`     | Self-light                    | 0 … 4 × / 0.05         | `0.8`     |
| `wood`         | Timber stain                  | sRGB8                  | `#935c3b` |

## Evidence

Open `/models.html?model=streetscape%2Fshelter` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: City line; Wayside halt; Atrium arcade; Deserted tram stop.

![Generated Stops & canopies in the Models viewer](examples.jpg)

City line, measured on the actual SDK gallery path. The stable logical inventory has 112 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      4896 |       208176 |            5 |
| Middle |      3040 |       131088 |            5 |
| Far    |      1168 |        51984 |            4 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Stops & canopies · City line**

![Stops & canopies, City line, rendered in the asset inspector](../previews/hd/shelter.jpg)

## Models → Interact

The actual overhead diffuser strips are switchable in one or two circuits.
Each circuit uses a practical just below a real strip, following the measured
roof rise and lean. Omit the strips for an unpowered canopy with no switch.
No socket or power state is invented in the signed native construction.
