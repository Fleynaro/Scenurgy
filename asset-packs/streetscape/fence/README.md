# Fences, walls and gates

[Streetscape](../README.md) · [Fence builder](index.ts) · [Survey validator](layout.ts)

A vertical barrier, not an automatic property-boundary or path solver. The [urban reference gallery](../../../docs/images/README.md#3-settlements-and-cities) motivates clear silhouettes and real gaps. No image is sampled by the builder. The static installation preserves its authored angle. Models and a [separately installed World gate](../world/README.md) also support a live signed swing after generation. Neither is a safety or navigation proof.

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


## Optional dry verge entry

One separately installed [Site adapter](site-gate.ts) offers a measured
pedestrian opening in a three-bay fence. It reuses the original native
builder: two fixed panels and a real centre leaf held at 90 degrees share
four level piers. Period, richness and hue change post and rail substances,
pitch, height, pier width, picket fill, hardware and coating, without
selecting a style-specific geometry path.

Both returned tiers retain the native foot, indexed member and slot
identities. Starting from the actual two middle ground datums, the reader
requires a conservatively empty 0.84 m × 2.10 m prism through the whole
assembly, with a 10 mm margin beyond its observed depth. Each drawn
triangle and posed solid box must separate on at least one axis. A
conservative overlap refuses rather than inferring a missing clearance;
an ambiguous grazing case is not rounded into empty space.

The existing [signed V3 verge receiver](../../../apps/client/composition/transport/sidewalk-fixtures/README.md)
still checks the complete native terrain bearing and both public walks.
It cannot attach fence owners across separate cells. The single dry
station budget, explicit review, exact cold reader, and no-on-walk rule
are unchanged. A static open leaf is not an animation, a locked door or
automatic access to any unrelated property.

[Ordinary World verification](../../../tests/integration/spatial/signed-gated-fence.test.ts)
checks cold publication beside independent civic stock, the physical
opening and solid neighbouring panels at both tiers, and refusal on
insufficient soil or a substituted closed gate. The images above remain
the separate native Gallery source, not a new World screenshot.

## HD inspection

Babylon.js · 1280 × 720 · HD. [Reproduce these views and inspect costs](../previews/hd/README.md).

**Fences, walls & gates · Manor ironwork**

![Fences, walls & gates, Manor ironwork, rendered in the asset inspector](../previews/hd/fence.jpg)
