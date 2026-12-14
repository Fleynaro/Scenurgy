# Venator · Connected Decks

## HD inspection

![Looking through aligned crew thresholds into the connected relay hall](../hd/venator-layout.jpg)

**Venator · Connected Decks** · LOD 1 · 102,956 triangles · 86 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Layout builder and parameters](index.ts) · [Route fitting](fit.ts) · [Crew passages](../passages/README.md) · [Rooms](../rooms/README.md) · [Integration tests](https://github.com/Fleynaro/Scenurgy/blob/7347935d9c73e65703007a0df359598fb2f3166b/tests/integration/assets/venator-layout.test.ts)

![Survey: raised command bridge and lift at left, auxiliary bay, crossways and the long main hangar extending toward the bow at right](overview.jpg)

Open **Models → Star Wars → Levels → Venator · Connected Decks** (`/models.html?model=star-wars%2Fvenator-layout`). **Republic flight deck** removes the roofs for inspection. **Upper watch** restores the full envelopes, shuts the red dorsal leaves and parks the static car upstairs. **Long stern return** moves both crossways, widens the junctions, extends the transverse runs and uses four pairs of sealed evacuation hatches.

## Fit and route

The [exterior's reference datums](../../../spacecraft/ships/venator/mounts.ts) use metres in a 1,000-unit drawing: +Y up, +Z forward, +X starboard. This authored engineering layout interprets the supplied studies; it is not an assertion of canon sizes, room names or exact route coordinates. The layout builds real, independently addressable interiors, **not** an exterior hull. Exterior close-ups can mount the two hangars and bridge without constructing the entire route.

1. The main flight deck at `[0,-9,218]` opens aft onto the crew spine. The first two crossways reach the [briefing room](../rooms/briefing/README.md), [relay hall](../rooms/relay-hall/README.md), [evacuation gallery](../rooms/escape-gallery/README.md) and [service stairs](../rooms/companionway/README.md). Each is a terminal room with a real entrance; the stairs serve only a raised landing.
2. The third junction turns starboard to the secondary flight bay at `[78,-9,-119]`. Its +90° SDK yaw rotates the crew opening toward −X. The two flight apertures are not crew passages.
3. Two opposed quarter turns lead to the foot of the shaft at `[24,-9,-220]`. The upper landing opens onto a 49 m observation gallery to the bridge at `[24,160.4,-157]`. The 169.4 m transfer is **static**: the selected landing contains the car and the other has shut leaves. There is no animation, teleport, or claim that the bridge is presently walkable from the lower deck in one uninterrupted traversal.

![Four independent rooms and two four-way junctions](deck.jpg)

The fitter measures the actual projected distance between opposed sockets, refuses lateral or height mismatch and installs one rigid, correctly sized passage. It checks the installed attachment frames, dimensions, non-overlap, contact floor and protected crossing strip. It rejects missing, reused and unmatched crew apertures. Cutaway mode filters semantic ranges after the intact assembly is built and charged; hidden obstructions cannot pass verification.

| Main hangar approach                                                     | Bridge gallery                                                                    |
| ------------------------------------------------------------------------ | --------------------------------------------------------------------------------- |
| ![Looking through the crew threshold into the long hangar](approach.jpg) | ![The observation corridor between upper landing and command bridge](gallery.jpg) |

## Controls

Call `buildVenatorLayout(lod, edits)` from `@scenurgy/star-wars-pack/levels/venator/layout`. See [the editable domain](index.ts) for ranges, increments, RGB values and presets. Wire and direct edits use the same validator.

| Controls                                                   | Effect                                                                                                                                                                  |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `forward`, `midship`                                       | Longitudinal stations of the two room crossways (−6 and −56 m default).                                                                                                 |
| `offset`, `throat`, `afterRun`                             | Absolute room-entry X, square junction span and return distance behind shaft centre (11, 7 and 11 m). Fitting reserves at least 3 m per approach.                       |
| `width`, `pitch`, `chamfer`                                | Passage beam, nominal lining spacing and frame curvature. The crew interface remains 2.4 × 2.8 m.                                                                       |
| `berths`, `seats`, `tiers`, `rise`                         | Hatch pairs, conference seats per side, trunk layers and local stair rise, independent of tower height.                                                                 |
| `opening`                                                  | 0 closes, 1 fully separates the standalone dorsal shutters. The hull has its own flush slider; it does not stack two sets of leaves.                                    |
| `upperCar`, `glazing`                                      | Park at the bridge instead of the lower deck; enable observation windows on the upper link and briefing room.                                                           |
| `enamel`, `floor`, `lamp`, `gain`, `wear`, `commonPalette` | Grey crew finish, deck colour, lens RGB, emitter gain, grain and optional propagation into flight and command modules. By default preserve their own authored finishes. |
| `cutaway`, `lod`                                           | Preview mask and one resident representation (0 near, 1 medium, 2 far).                                                                                                 |

## Inspection

Chromium 134, native Babylon Models viewer, studio 1.35, 1536 × 864, grid and rotation disabled. Example from repository root: `node tools/provider-fixtures/venator-render.mjs new.jpg venator-layout 0 -523 390 -128 0 23 70 .65`. Use a fresh filename for every capture. Arguments after filename are card ID, zero-based preset, camera XYZ, target XYZ, and vertical FOV in radians. For the two long views use a 1 m near plane, not the 15 mm interior setting.

| Picture     | Camera arguments                                     |
| ----------- | ---------------------------------------------------- |
| Complete    | `venator-layout 0 -523 390 -128 0 23 70 .65`         |
| Crossways   | `venator-layout 0 -31 110 -48 0 -9 -32 .71`          |
| Flight deck | `venator-layout 1 .62 -7.43 10 0 -7 27 1.16`         |
| Gallery     | `venator-layout 1 23.34 162 -195 24 162.2 -167 1.12` |

Reference intact snapshot, including all 25 occurrences and 24 pedestrian seams:

| LOD | Triangles | Material batches | Geometry and maps (bytes) |
| --- | --------: | ---------------: | ------------------------: |
| 0   |   176,256 |              356 |                15,703,344 |
| 1   |   102,956 |              349 |                 8,563,192 |
| 2   |    47,024 |              305 |                 2,680,416 |

Batches count submitted model meshes, not measured driver passes. Byte counts include vertex/index buffers, UVs and unique tile storage, not the JS heap, contact packet or GPU driver allocations. No physical mobile, frame-time or live player-controller benchmark is implied.

Run `npx vitest run tests/unit/venator-passages.test.ts tests/integration/assets/venator-layout.test.ts`. This checks SDK validation, LOD-invariant contact digests, declared and actual seam clearances, held-out 84 cm wide × 2 m high passage strips through optical and collision geometry, three-track floor tests up to 0.5 m apart, both cabin positions, negative apertures, editable presets and lighting-independent coating maps. These are geometry tests, not a full navigation or Havok traversal.
