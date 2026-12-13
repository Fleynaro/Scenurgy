# Theed Royal Palace

[Naboo](../README.md) · [Hangar](hangar/README.md) · [Interiors](interiors/README.md) · [Power Core](power-core/README.md)

**Models → Star Wars → Levels → Theed Royal Palace** builds a connected interior from six existing rooms. This is an editable arrangement of those spaces, not a claim about an exact historical floor plan, a surrounding city, or an exterior façade. The gallery uses a roof-off survey by default. Switch off **Survey cutaway** to inspect the fully enclosed assembly. No World, terrain, player or event-log initialization is required.

![Six connected spaces, including the parked royal ship and deep power shaft, at LOD 0](survey.jpg)

## Babylon HD inspection

![From the approach through the main foyer](../../review/theed-palace.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Walk the default route

From the [hangar](hangar/) use the off-centre rear doorway. The 30 m gallery leads into the [Main Foyer](interiors/). Its two flights flank the lower opening: go upstairs for the curved state gallery to the throne room, or pass underneath the landing to enter Northern Hall. Cross the [Power Core](power-core/) on the actual deck between the control balconies and follow the last bend to the Federation Wing.

![Glazed gallery looking toward the Main Foyer and both stairs](gallery.jpg)

![View from the power-core threshold through the opposite port to the next gallery](threshold.jpg)

The Federation Wing's unused return receives a [fitted, closed double door](TERMINALS.md). The hangar's large flight aperture instead consumes the matching vault shutter supplied by its own builder. Both have opaque faces and solid contact; neither is an invisible barrier. Dark arches along a passage are backed recesses, and windows are glazed. Room-side decorative or sealed panels are not additional walk sockets. This composition does not change the standalone rooms' defaults.

![Closed terminal in the installed Federation Wing](termination.jpg)

## Change the layout

Select **Upper procession** for a second graph. Northern Hall now precedes the throne room upstairs. Below, the Federation Wing leads to the core's exit; the unused core entry is sealed. The hangar connection is authored in reverse order and the corridor widths taper. **Evening audience** shows a mirrored, enclosed arrangement with a warmer lining and four escorts.

![Upper procession, LOD 1: the terminal moves to the Power Core](procession.jpg)

The JSON editor and the typed API accept the same array of named edges. The six room instances supply these apertures:

| Instance        | Available endpoints                          |
| --------------- | -------------------------------------------- |
| Main Foyer      | `foyer.entry`, `foyer.return`, `foyer.upper` |
| Northern Hall   | `northern.entry`, `northern.return`          |
| Federation Wing | `federation.entry`, `federation.return`      |
| Throne room     | `throne.entry`                               |
| Power Core      | `core.entry`, `core.exit`                    |
| Hangar          | `hangar.approach`                            |

```ts
import {
  buildTheedPalace,
  planTheedPalace,
  palaceLinks,
  verifyTheedPalace,
} from "@scenurgy/star-wars-pack/levels/theed-palace";

// Replan, don't scale: the core is narrower than the gallery and the
// hangar's off-centre opening moves its entire parent, including ships.
const inputs = { heading: 21, portalX: -6, coreWidth: 3.2, hangarWidth: 5.1 };
const routes = palaceLinks.map(({ id, from, to }) => ({ id, from, to }));
const plan = planTheedPalace(inputs, routes); // search omitted lengths/turns
const palace = await buildTheedPalace(1, inputs, routes);
await verifyTheedPalace(palace.construction, palace.complete, palace.plan.c);
```

Each link requires a unique lower-case `id` (up to 20 letters, digits or hyphens, starting with a letter), `from` and `to`. `run` is arc length before scaling (8–56 m); `turn` is a signed angle (−135° to +135°) from +X towards +Z. A supplied zero is hard. An omitted channel is solved, not copied from the example. Edges are ordered by ID. The planner fits one rigid room frame at a time starting at the foyer, rejects conflicts against oriented room envelopes and native Levels sweep slices, and backtracks without leaving placed geometry behind. It tries at most 512 candidates. A budget refusal does not establish geometric impossibility.

The current kit requires all six rooms connected. It has eleven single-use pedestrian apertures, so the connected plan uses five edges and one fitted leaf. The stair landing sets the other storey's elevation; corridors are horizontal, square-profile [Levels](../../../../levels/) runs with independent end widths. The solver is not a general multi-building city planner.

## Parameters and outputs

| Controls                                                                       | Effect                                                                                                                                                               |
| ------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `routes`, `seed`, `heading`, `runScale`, `mirror`                              | Connectivity, repeatable variation, rotation about the foyer, 0.75–1.5× walk lengths and handedness of bends.                                                        |
| `width`, `height`, `coreWidth`, `hangarWidth`, `portalX`, `landing`            | Clear dimensions in metres, hangar entrance offset and height of the actual upper landing. Width changes use a continuous transition.                                |
| `pairs`, `royal`, `bronzeCraft`, `consoles`, `beamColor`, `council`            | Parked escorts, royal ship with boarding access, craft finish, console mounts, decorative beam tint and seat count.                                                  |
| `bay`, `recess`, `archRise`, `revetment`, `tilePitch`, `windows`, `lights`     | Bay spacing, blind arch rows and rise, dado ratio, paving pitch, glazed bay density and lamps per bay.                                                               |
| `stone`, `floor`, `bronze`, `inlay`, `lamp`, `tint`, `glass`, `vein`, `polish` | Packed sRGB colours, window opacity, mineral variation and polish. Compatible foyer and gallery swatches share the same job-local RGBA backing store, not UV charts. |
| `lod`, `cutaway`                                                               | Detail 0/1/2 and temporary display projection. The API defaults to the intact building at LOD 1.                                                                     |

`complete` retains the original geometry and all surface assignments. `meshes` applies the inspection cut without changing closure, contacts or attachment identities. `construction` prefixes native parts, slots, colliders and ports per occurrence, composing only the root transforms. `occurrences` keep the local collider buffers addressed by the source digests. `contact` is the assembled structural triangle soup; use the SDK colliders as well for the craft's primitive proxies. `joins` and `flight` expose independent as-built mating frames rather than a count inferred from the request.

## Verification and cost

Run `npx vitest run tests/integration/assets/theed-palace.test.ts tests/unit/theed-palace-terminal.test.ts`. The [assembly tests](../../../../../tests/integration/assets/theed-palace.test.ts) audit intact geometry through the SDK, verify source contact digests and measure actual floor support, aperture clearance, wall and window backing, terminal and shutter closure with segment–triangle probes. They also cover a reordered partial graph, a rotated alternative and invalid ownership, overlap and disconnected cases.

At the time of capture the default near / mid / far builds used approximately **468k / 259k / 125k** intact triangles and **33.7 / 16.5 / 6.8 MiB** of mesh streams and shared texture storage. Read the live facts for the selected revision. Explicit ceilings are 850,000 triangles, 4,096 draws, 131,072 part and slot records and 64 MiB of mesh streams. These are build limits, not mobile frame-time measurements. The images here are 1440 × 810 captures from the actual Models WebGL renderer, including the separately installed components.

See the separate [terminal door builder and measured closure variants](TERMINALS.md).
