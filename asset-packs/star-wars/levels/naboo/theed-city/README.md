# Theed · MB2 street plan

The default [source-registered layout](original/README.md) is in Models as
`star-wars/theed-city`. Its input is measured architectural registers, not
a triangle dump. The [reference review](review.json) uses the same scale
and axes. The experiments below are a **separate**, optional composition.

## Optional: Canal Quarter

A procedural outdoor **Levels** experiment, separate from the existing
[royal palace](../theed-palace/README.md). In Models, open
`/models.html?model=star-wars%2Ftheed-city-canal` or a single piece by appending to `theed-city`
`-terrace`, `-bridge`, `-compass`, `-gate`, `-gallery`, `-flight`, `-plaza`
or `-overlook`. The local package export is
`@scenurgy/star-wars-pack/levels/theed-city`. No write to a persistent
World and no replacement of a pinned recipe catalogue are implied.

## What came from the reference

The owner-supplied `mb2_theed_src.glb` (82,505,456 bytes; SHA-256
`854b39a7594d0f2132e4a75e7a1c20e4a8de86df26ef9adb1e57a9d52ff07dad`)
was measured offline. It is a Blender glTF 2.0 export with **149 mesh
occurrences**, not 149 reusable buildings. The worldspawn alone accounts
for 388,410 of 396,834 instantiated triangles across 350 primitives.
The remaining nodes are 18 func_door, 77 func_glass, 29 func_breakable and
24 func_usable. Their names describe source categories, not playable logic.
One horizontal lift is even classified as a door. The source, baked vertex
colours, secondary UVs, textures, source triangle streams and absolute
instance transforms are not needed to open this level.

| Survey evidence (source units; XZ plan, +Y up) | Interpretation and authored reconstruction |
|---|---|
| `lakewater` has shelves at -148, -58 and 22; a separate `wfall` batch spans Y −57…127 | A deep canal beneath the bridge and stepped spillways beside the formal avenue. Weir count, stream width and canal drop are independent. |
| Tile pavements peak at −108, 24 and 156; marble floor patches at 68, 220 and 288 | Keep a real change of elevation between an outdoor court and a high civic square. Equal risers connect the two; no teleport or proxy platform. |
| Doors 0004/0005 have near-square diagonal footprints; 0132/0134/0135 include a lift and a pair of adjacent 162 × 232 leaves | Read the offset approach and double-leaf rhythm separately. Synthesize an oblique portal with symmetrical bronze hinges, not an assertion that these are one original assembly. |
| 0037–0042: two adjacent 52-unit panes, three rows of 72/60/64 | A real double sash, with the same relative light divisions over an adjustable opening. |
| Marble piers, several roof and arch treatments, wall lamps, cloth standards, tree/shrub batches | Tiered stone wings with cut-through glazing, copper domes, lanterns, a loggia of independently sized arches and clipped planting beds. |

These are source measurements, **not** a recovered navigation graph. The
first rebuilt slice deliberately interprets their relationships. Its metre
scale, sequence, furniture and stylised skyline are authored; the entire
original playable map, lift behavior and every satellite room have not been
reconstructed. No source-buffer runtime loader is shipped.

## Building blocks and edits

`buildTheed({ seed: 47, turn: -2, ascentFirst: -1, spur: -1 })` resolves a
quarter. Pass a second argument such as `"gallery"` to build a single module
at its own entry datum. The third argument is the independent geometry
budget: `eco`, `standard`, `high`, `ultra`. The [public barrel](index.ts)
also exports the much smaller primitives: a column with its shoe and
capital, voussoir ring, pane grid, hanging standard, lamp, rail with turned
spindles, rosette, cascade, cypress bed, elevation, complete side palazzo
and raised-seam cupola. These functions take an explicit metre-space Jig,
ID and their relevant exposed dimensions; they build the same solids in
the independent card and in the assembled example.

Independent station lists are supported, for example:

```ts
await buildTheed({}, [
  { kind: "gate", id: "sun", controls: { coffers: 2 } },
  { kind: "gallery", id: "long", controls: { bays: 5 } },
  { kind: "gate", id: "moon", controls: { coffers: 4 } },
]);
```

Both gate occurrences own their own portal control. In this route API the
datum, illumination, LOD, palette and environment are shared. A mismatched
aperture, non-finite value or duplicate occurrence name is rejected. The
optional harbor adds a shared canal and grounded embankments; the district
slider controls the number of low-cost outward buildings. Custom routes
remain subject to the normal geometry limit and must be authored without
overlapping themselves.

The single [numeric reference](controls.ts) gives minimum, maximum, step,
default, labels and groups in declaration order. Model cards project the
applicable subset of these settings. Whole looks are not enums. In
particular:

- Route: 0…65535 seed; turn −1, 0, 1 in 45° units, or −2 auto. A turnout
  and a stair before/after the loggia are separately forced off/on or seeded
  (−1). Different topology is not simulated by a hue shift.
- Passage, court and bridge: clear finished width and head, terrace width
  and depth, bridge length, baluster pitch and physical water drop. Gate
  opening, coffer count, arcade rise ratio, depth of ring, shaft radius,
  gallery count, spacing and sash frequency are independent.
- Stairs: number of risers is ceil(rise / max riser); tread depth sets the
  run. Each end retains one metre of level floor whether the flight is
  upstream or downstream of the covered section.
- Roofline and gardens: storeys, copper drum radius, dome rise ratio,
  lantern, number and stature of cypresses, number of weirs, water width.
- Independent packed sRGB stone, trim, copper, inlay, cloth and water
  colours, stock grain and polish. Sky phase and lamp emission are separate
  from the material seed. Station labels and material slots come from
  construction; decorative mesh ranges do not inflate collision.

### Interfaces and limits

+Z forward in each module, +Y up, yaw rotates +Z toward +X. The local
origin is the **floor centre on the entrance plane**. Every edge has two
opposed native Levels sockets within 0.1 mm and an explicit aperture; the
octagon apothem is (half-width + setback)/tan(π/8). The spine can take a
left, a right or run straight. The side-arm uses a different face of this
same octagon. Open outdoor endpoint sockets are true extension points,
not closed doors. The control in Models swings both leaves and all raised
trim together; the conservative static mesh does not pretend that the
visible doors are a dynamic World collision solver.

PBR materials use shared metric procedural stocks (ashlar, stone, paving,
metal, timber and textile weave), with moving water domains on horizontal
shelves and separate sheet geometry. The renderer chooses material quality
from Eco to Ultra independently of distance. Real-time stage, open sky and
the two loggia practicals are presentation only: no baked light, shadows,
reflections or AO. Lower LODs simplify cupolas, rail turnings, window trim
and foliage, not the path, sockets or measured stairs. Ceiling: 220,000
triangles, 32 MiB mesh streams and 65,536 construction records per build.
Initial construction gives a local fixed shell; the existing Models
destructible toggle projects temporary surface marks, not World edits.

### Reproduce

```sh
npx vitest run tests/integration/assets/theed-city.test.ts --maxWorkers=1 --minWorkers=1
SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs /tmp/new-theed-run asset-packs/star-wars/levels/naboo/theed-city/alternative.json
```

The [review plan](alternative.json) contains exact camera, preset and quality
choices; it is not lighting or a texture. GPU residency and mobile frame
rates require a hardware measurement; native draw counts exclude stage
helpers and renderer-private material caches.

## Native Models previews

![Registered MB2 plan](previews/theed-city.jpg)
![Experimental Canal Quarter](previews/theed-city-canal.jpg)

The two live Models compositions and all eight standalone pieces were captured at 1280 × 720 with HD materials and High geometry. The registered site and the illustrative quarter are distinct experimental cards; the previews do not claim a complete playable recreation.
