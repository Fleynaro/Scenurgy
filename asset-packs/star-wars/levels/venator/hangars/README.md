# Venator flight decks

## HD inspection

### Main hangar

![Long dorsal flight deck, recessed side bays and open roof](../hd/venator-main-hangar.jpg)

**Venator · Main hangar** · LOD 0 · 18,682 triangles · 13 draw calls in this view.

### Aft hangar

![Aft hangar deck markings and a lateral aperture opening to space](../hd/venator-aft-hangar.jpg)

**Venator · Aft hangar** · LOD 0 · 4,968 triangles · 14 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Venator interiors](../README.md) · [Star Wars levels](../../README.md) · [Exterior ship](../../../spacecraft/ships/venator/README.md) · [Levels connection contract](../../../../levels/plan/connection.ts)

Two independently buildable, empty architectural shells. The long **Main hangar** opens through the dorsal deck; the **Aft hangar** opens laterally below the bridge. The latter name describes the room's location, not a gate facing the engines. Neither model spawns aircraft, scenery props, characters or moving hardware. The contour, lighting hardware and relative proportions are interpretations of the [supplied front-deck images and ангар folder](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Venator-class%20Star%20Destroyer). The references are not imported as textures.

## Main hangar

![Inside the 400 m trench, facing forward between the two rows of service recesses](main.jpg)

The main deck uses illuminated open-front service bays, trunk lines above their soffits and two rows of apron markings. The default clear dorsal slot spans 40 m between two 6 m ledges. In a hull inspection the ship owns the red shutters. The Gallery can instead supply a static stand-alone pair. This shorter example has an opening of 0.37: 14.8 m exposed between the two leaves.

![An independent, shorter deck with red leaves at 37 percent separation](aperture.jpg)

## Aft hangar

![Auxiliary bay, looking along the ramps through the open starboard gate](aft.jpg)

The side gate is a clipped opening in actual triangles. The blue atmosphere field is optional, transmissive and non-colliding. The stars are the Gallery's camera-relative inspection background, **not** geometry installed inside the ship. The reverse view below uses four aprons, a shifted 4.8 m transfer opening and no field.

![Reverse view with four aprons and a wider crew door](transfer.jpg)

## Entry points and coordinate contract

Use [the public module](index.ts) via `@scenurgy/star-wars-pack/levels/venator/hangars`. The Gallery IDs are `venator-main-hangar` and `venator-aft-hangar`. All three presets on each card are complete editable recipes, not switches selecting special-purpose meshes.

```ts
import {
  buildVenatorMainHangar,
  buildVenatorAftHangar,
  planVenatorHangar,
} from "@scenurgy/star-wars-pack/levels/venator/hangars";

const socket = planVenatorHangar("main").crew;
const main = await buildVenatorMainHangar(1, { shutters: true, opening: 0.37 });
const aft = await buildVenatorAftHangar(0, { doorShift: -0.12, pads: 3 });
```

The local origin is the finished deck centre, not the bounding-box centre. +Y is up; the slab extends down 0.24 m. In the 1,000-unit reference drawing, mount the main module at (0, −9, 218), +Z forward; place the aft module at (78, −9, −119) and rotate +90° about Y so local +Z faces starboard. Keep the default envelope when using these ship mounts. Independent rooms may have different dimensions.

- `crew` is a square-profile Levels socket at (width × doorShift, 0, −length/2), yaw −π/2. `port` is the corresponding required `levels:Passage` version 1 attachment, with 0.1 mm tolerance. The adjoining corridor provides the continuation. The sill and both jambs are cut into optical **and** contact geometry. A different profile or width needs a Levels adapter.
- `flight` uses the separate flight-mouth attachment (+Z local port normal). It lies at the roof or the side gate, never at the crew threshold. The aft clearance is the inscribed rectangle inside the 0.48 m seal and corner clips, not the entire outer frame. A fully closed or sub-millimetre half-gap has no flight attachment. Opening changes regenerate a static pose: there is no drive simulation.
- Use `complete`, `construction`, and `contact` for placement, verification and assembly. `meshes` may be a render-only survey if `cutaway` is true. The material batches preserve SDK owner/slot ranges, with named seats, bezels, lamps, leaves, pillars, rails and ducts. Each root is scoped by its enclosing level occurrence. Contact is shell, ramp and structural-rib stock, not fine cosmetic hardware. Rigid static fracture policy, no load-bearing craft services.

## Controls

Both cards expose 41 controls. [The canonical control table](plan.ts) defines each minimum, maximum, step, main default, aft default, label and group. Distances are metres; colours are packed RGB8. Counts and seeds are integers.

| Group     | Independent inputs and interactions                                                                                                                                                                                                                                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Envelope  | `width`, `length`, `height` are outside dimensions above the slab. Defaults: 52 × 400 × 24 and 64 × 74 × 18.5.                                                                                                                                                                                                                                         |
| Crew      | `doorWidth`, `doorHeight` (default 2.4 × 2.8), `doorShift` as a signed fraction of full width, and `reveal` as end-wall depth. A jamb intersecting the side bays is rejected.                                                                                                                                                                          |
| Walls     | `bays` per side, `recess` as requested width fraction limited by the physical pocket under the ledge or gate, `bayHeight` and `bayWidth` as fractions of height and pitch, `rake` as inset per jamb, `braces` and `rails` as service counts, `strip` for luminous trim width. At least six metres of pitch are required after reserving the end walls. |
| Apron     | `pads` per lane, `paired` for two rows, `padWidth`, `padLength` fractions, `padRise` from zero (paint only) to 0.16 m (sloped rim), `beacons` per edge, `dashRows` down the centre and `repeat` as physical tile spacing. A four-metre turning area is reserved at each end.                                                                           |
| Roof      | `lampBanks` adjusts the number of work-light banks per section. On the main deck `railWidth` defines each roof ledge.                                                                                                                                                                                                                                  |
| Main only | `shutters`, `opening` (0 closed, 1 retracted), `red` lacquer. Shutters are **off** in the raw module, **on** in the Gallery recipes. Do not install two shutter systems.                                                                                                                                                                               |
| Aft only  | `hatchWidth` as gate / room width, `cut` as chamfer / gate height, `atmosphere` to include the optical field and `opacity` to control it.                                                                                                                                                                                                              |
| Finish    | `paint`, `frame`, `soffit`, `steel`, `wear`, `gloss`, `seed`. The [shared hangar PBR palette](../../invisible-hand/main-hangar/material.ts) varies pigment and surface abrasion without light or shadows in its maps.                                                                                                                                  |
| Emitters  | `line`, `lamp`, `signal`, `gain`. Only luminous hardware and the optional field emit. The renderer owns actual incident light and reflections.                                                                                                                                                                                                         |
| View      | `lod` 0–2, `cutaway` removes the roof and starboard visual ranges for inspection only. Calls from code use the first argument for LOD.                                                                                                                                                                                                                 |

## Fabrication and evidence

[Deck](deck.ts) lays one common slab, clipped pads, station beacons and the roof. [Bulkheads](bulkheads.ts) builds both sides from pitch and local frames; the crew wall and lateral flight gate use distinct aperture contracts. [Plating](plating.ts) reuses the pack's two-pass indexed facet writer, physical stock and material bindings. Only occupied finish batches allocate buffers. A local SHA-256 pins the structural triangle soup independently of visual LOD.

![Native Babylon Gallery, identical cameras by row, LOD0 to LOD2](lods.jpg)

Default intact results measured locally, excluding Gallery-only backdrop and JavaScript object overhead:

| Module | LOD | Triangles | Draws | Geometry + maps + contact bytes | Semantic parts | Contact triangles |
| ------ | --: | --------: | ----: | ------------------------------: | -------------: | ----------------: |
| Main   |   0 |    18,682 |    12 |                       2,216,788 |          3,474 |               982 |
| Main   |   1 |    14,632 |    11 |                       1,671,208 |          1,897 |               982 |
| Main   |   2 |     2,216 |     9 |                         157,032 |            545 |               982 |
| Aft    |   0 |     4,966 |    13 |                         787,708 |          1,007 |               410 |
| Aft    |   1 |     3,624 |    12 |                         480,136 |            464 |               410 |
| Aft    |   2 |       720 |     9 |                          55,176 |            176 |               410 |

The intermediate representation simplifies lighting arrays, tile seams and fittings. Far stock keeps silhouettes, ramps, portals and principal guides but skips grain, fine rails, hatch overlays and service arrays. Each request is bounded to 95,000 triangles, 16 batches, 13 MiB of stock and 25,000 records. The high-repeat fixture exercises 24 bays on each wall, 36 raised pads, eight beacons per edge and six ceiling banks. Mobile frame time and a playable flight or walking simulation are not established by these measurements.

Run the [focused checks](https://github.com/Fleynaro/Scenurgy/blob/7347935d9c73e65703007a0df359598fb2f3166b/tests/integration/assets/venator-hangars.test.ts) and reproduce the four large pictures in order:

```sh
npx vitest run tests/integration/assets/venator-hangars.test.ts
node tools/provider-fixtures/venator-render.mjs main-review.jpg venator-main-hangar 0 -7 4 -180 0 8 -105 .98
node tools/provider-fixtures/venator-render.mjs roof-review.jpg venator-main-hangar 1 12 49 -129 -3 4 -24 1.05
node tools/provider-fixtures/venator-render.mjs aft-review.jpg venator-aft-hangar 0 10 4 -26 -3 7 24 .99
node tools/provider-fixtures/venator-render.mjs door-review.jpg venator-aft-hangar 1 -19 3 33 -3 5 -22 1.08
```

These are Chromium/Babylon Models renders, not the exterior ship assembly. The detached studio plane obscured a large floor in an early survey, so cutaways now use an ungrounded inspection view. The [main](main-presets.jpg) and [aft](aft-presets.jpg) sheets retain all three Gallery recipes in display order.
