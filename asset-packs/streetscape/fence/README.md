# Fences, walls and gates

[Streetscape](../README.md) · [Fence builder](index.ts) · [Survey validator](layout.ts)

A vertical barrier, not an automatic property-boundary or path solver. The [urban reference gallery](../../../docs/images/README.md#3-settlements-and-cities) motivates clear silhouettes and real gaps. No image is sampled by the builder. The static installation preserves its authored angle. Models also supports a live signed swing after construction. This is not a safety or navigation proof.

**Layout.** Regular runs start at (-bays × pitch / 2, 0, 0), initially advance along X and optionally turn toward Z after half the spans. The alternative `survey` accepts two to six [x,y,z] post feet in asset-local metres, for example `[[-2,0,0],[0,0.3,0],[1,0.2,2]]`. It takes precedence over the four regular layout fields. Keep coordinates within ±32 m, horizontal spacing between 1 and 4 m, grade within ±35% and non-neighbouring feet at least 0.55 m apart. Empty or duplicate segments fail; use `[]` for regular placement. Survey errors are not replaced by a default run. One post belongs to each survey station, including turns; end and pier datums are stable. The host still checks non-adjacent panels, neighbouring features and swept gate clearances.

**Infill.** Between stations, interpolate the grade and shear rectangular members rather than tilting the posts. Fractional plinth height carves space out of the rail panel; 1 makes a full wall, except in the optional gate bay. Offset odd courses by half a block and split their end units. The mortar bed survives all LODs while detailed brick faces stop after mid. Under a board, normalised pitch coordinate t controls camber by 4t(1−t). The seed addresses each board separately; damage removes or shortens it, never changes the post count. Zero pickets leaves rails. Diamond inserts need two rails. Tapered tips and accent bands stop after mid and near respectively. Hardware, rails and posts retain independent material IDs even with the same colour. The gate station rounds to the nearest bay ordinal on a normalised run; its leaf rotates about the first jamb rather than the centre. The latch datum follows it. Nominal support mass is 180 kg across all piers, not a model of actual masonry load.

Time is bounded by spans × (courses × blocks + pickets + decorative members) and requested section tessellation. The test casts rays at a closed picket and through that same bay after rotation, exercises mismatched pitches, irregular heights, mixed stock and invalid inputs. A max-density job validates the retained geometry against the declared leases. Day captures were reviewed from perspective and four orthographic sides, plus perspective at all levels. Far drops applied decoration and individual masonry faces; its mortar bed reads darker than near. This is static authored deterioration, not runtime fracture.

## Parameters

The [builder](index.ts) owns these public values. Domains are inclusive; slash in a numeric interval gives the step. Colour is a packed integer, shown in hex below. Fractions have no unit.

| Key           | Effect                      | Domain / step             | Default   |
| ------------- | --------------------------- | ------------------------- | --------- |
| `lod`         | Geometry detail             | near, mid, far            | `near`    |
| `survey`      | Surveyed post feet          | survey JSON, ≤ 2048 bytes | `[]`      |
| `bays`        | Regular bays                | 1 … 5 / 1                 | `3`       |
| `pitch`       | Post pitch                  | 1 … 4 m / 0.01            | `2.2`     |
| `rise`        | Rise per bay                | -0.35 … 0.35 m / 0.01     | `0`       |
| `corner`      | Corner turn                 | -105 … 105 ° / 1          | `0`       |
| `height`      | Height to post shoulders    | 0.65 … 3 m / 0.01         | `1.55`    |
| `post`        | Post width                  | 0.1 … 0.38 m / 0.01       | `0.16`    |
| `postStock`   | Post stock                  | stone, metal, wood        | `stone`   |
| `railStock`   | Rail stock                  | metal, wood               | `metal`   |
| `picketStock` | Picket stock                | metal, wood               | `metal`   |
| `postRound`   | Cylindrical posts           | on / off                  | `false`   |
| `plinth`      | Masonry fraction            | 0 … 1 / 0.01              | `0.22`    |
| `courses`     | Masonry courses             | 1 … 7 / 1                 | `2`       |
| `blocks`      | Blocks per course           | 2 … 7 / 1                 | `5`       |
| `joint`       | Mortar                      | sRGB8                     | `#76685d` |
| `rails`       | Horizontal rails            | 1 … 5 / 1                 | `2`       |
| `railSize`    | Rail thickness              | 0.025 … 0.09 m / 0.005    | `0.055`   |
| `pickets`     | Vertical members            | 0 … 18 / 1                | `12`      |
| `fill`        | Share of each pitch covered | 0.12 … 1 / 0.01           | `0.24`    |
| `arch`        | Picket crown camber         | -0.28 … 0.32 × / 0.01     | `0.08`    |
| `pointed`     | Tip projection              | 0 … 0.26 m / 0.01         | `0.08`    |
| `trimRings`   | Accent at tips              | on / off                  | `true`    |
| `capRise`     | Pier cap rise               | 0 … 0.34 m / 0.01         | `0.13`    |
| `braces`      | Diagonal braces             | on / off                  | `false`   |
| `medallions`  | Diamond inserts per bay     | 0 … 5 / 1                 | `2`       |
| `gate`        | Hinged bay                  | on / off                  | `false`   |
| `gateAt`      | Gate station along run      | 0 … 1 / 0.01              | `0.5`     |
| `opening`     | Gate swing                  | -95 … 95 ° / 1            | `0`       |
| `damage`      | Missing / fractured pickets | 0 … 1 / 0.01              | `0`       |
| `variation`   | Uneven crown                | 0 … 1 / 0.01              | `0.04`    |
| `seed`        | Variation seed              | 0 … 65535 / 1             | `137`     |
| `wood`        | Timber stain                | sRGB8                     | `#935c3b` |
| `stone`       | Masonry                     | sRGB8                     | `#c0af97` |
| `wear`        | Surface weathering          | 0 … 1 / 0.01              | `0.13`    |
| `polish`      | Finish gloss                | 0 … 1 / 0.01              | `0.44`    |
| `metal`       | Metal coating               | sRGB8                     | `#31454d` |
| `trim`        | Fittings                    | sRGB8                     | `#bf9357` |

## Evidence

Open `/models.html?model=streetscape%2Ffence` after `npm run dev` and follow the [capture protocol](../README.md). In preset order: Manor ironwork; Sun-bleached paddock; Garden wicket; Broken palisade; Cloister wall; Civic promenade; Court of gold; Ridge enclosure.

![Generated Fences, walls & gates in the Models viewer](examples.jpg)

Manor ironwork, measured on the actual SDK gallery path. The stable logical inventory has 205 parts including assemblies; absent details have no invented optical hits. Bytes include the three typed geometry buffers per draw, not JS overhead.

| Level  | Triangles | Buffer bytes | Draw batches |
| ------ | --------: | -----------: | -----------: |
| Near   |      9840 |       404304 |            4 |
| Middle |      5024 |       209328 |            4 |
| Far    |       896 |        40320 |            3 |

[Construction rules, limits and ownership](../construction/README.md) · [Focused tests](../../../tests/integration/assets/streetscape.test.ts)

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Fences, walls & gates · Manor ironwork**

![Fences, walls & gates, Manor ironwork, rendered in the asset inspector](../previews/hd/fence.jpg)

## Industrial cast fence (Streetscape 1.8.0)

The surveyed run and old wrought-iron, timber and stone recipes are unchanged in
the retained 1.0–1.7 editions. The current **Industrial precast perimeter**
example adds the gray reinforced-concrete panels seen in the project reference.
This is a single material with a procedural concrete finish, not a pattern of
photographic shadows, copied pixels or separate pieces left hanging in front.

- Each station has a real vertical shaft, a grounded shoe and an optional low
  cap. Each neighbouring foot pair owns one natively solid slab. Local X follows
  the run, Y is gravity-up and +Z faces the public side. The slab and rim shear to
  the two signed supporting feet; collars are separately shaped. A post tongue
  goes into the shaft at both ends.
- **Bay construction** keeps the usual stock or picks flat / faceted precast.
  Height, pitch, post width, backing thickness, rows, columns, relief depth,
  reverse-face mould, tint, grade, wear and survey are independent. Clear panel
  width is pitch minus 0.82 of the post width. A panel may intentionally be
  replaced by the original hinge/wicket in any one signed bay.
- Near expresses the low four-sided taper plus a nested crest. Mid retains the
  main cast facets without the small crest. Far keeps the monolithic silhouette,
  coping, every support and the opening, not painted-on replacement diamonds.
  Slabs and posts own solid contact; the relief has no artificial cargo collider.
- A separately fitted vehicle gateway has two opening leaves. A separate
  pedestrian gateway has one; automatic clear spans are 7.60 m and 1.70 m,
  respectively. Gate geometry is independent of the regular pitch and cannot
  install a centre post. The supplied open pose angles leaves into the yard
  (negative local Z). Each leaf has an independent Models hinge; the Vector
  world uses the admitted pose in its static native packet. A route planner must
  keep the independently signed staff and freight approaches clear.
- :production-works: perimeter choices can use these controls in the existing
  native fence provider. Industrial intake must check the post footprint, length
  envelope and existing route clearance; stock without an explicit choice never
  rolls one of these industrial showroom presets.

Native panel parts are panel.N.panel.body / panel.N.relief.{outside,inside}.R.C
and pier.N.post.shaft, with separate edge castings and shoes. The scope
is static opaque exterior stock: no simulated concrete fracture.

The checked 3-bay reference span (8.818 m including post shoes, height
2.27 m) emits 3,168 / 1,776 / 336 triangles at Near / Mid / Far.
Position, normal and index arrays total 142,560 / 79,920 / 15,120 bytes,
respectively. Supports, outside extent and physical concrete are unchanged.
These are native builder measurements, not a device or Babylon frame rate.
