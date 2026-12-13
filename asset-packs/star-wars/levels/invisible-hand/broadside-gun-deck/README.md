# Invisible Hand · Broadside Gun Deck

A modular side gallery inspired by the director’s supplied still of the Invisible Hand in _Revenge of the Sith_. **Broadside Gun Deck** is a descriptive room label. The curved graphite silhouettes, red illuminated strips and banded cylinders are static set art. No droids, other actors or operational systems are in this model. Nothing here cuts into or transforms the existing spacecraft exterior.

![Interior along four glazed bays with a complete ceiling and curved red lights](interior.jpg)

Open `/models.html?model=star-wars%2Finvisible-hand-broadside-gun-deck`. **Broadside gallery** removes the roof, far bulkhead and inboard wall only in its inspection rendering. Choose **Enclosed row** for the intact shell and connected approach. `complete`, the semantic construction and collision always represent the actual room. Camera-relative stars are optional Models presentation only.

![Four deck presets: survey, enclosed row, wide refit and empty bay](decks.jpg)

## Babylon HD inspection

![Broadside gallery from inside the main aisle](../../review/hand-broadside-gun-deck.jpg)

![Splayed window opening](../../review/hand-broadside-window.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Assembly and connection

```ts
import {
  buildBroadsideGunDeck,
  planBroadsideGunDeck,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/broadside-gun-deck";

const edits = {
  bays: 2,
  pitch: 12.7,
  width: 25.3,
  height: 10.4,
  portalX: 8.25,
  portalWidth: 5.05,
  turn: 32,
  approach: true,
  seatX: -3.95,
  crown: 4.32,
  columns: 4,
  markers: 9,
  loose: 3,
  scatter: 11,
  cutaway: false,
};
const plan = planBroadsideGunDeck(edits); // levels:Passage at the room wall
const room = await buildBroadsideGunDeck(1, edits, {
  station: { enamel: 0x856640 },
  festoon: { bands: 4 },
  storage: { radius: 0.245 },
});
// Use room.exit for the next connection. With approach on, this is the
// *remote* mouth of the real transfer section; room.socket stays at the wall.
```

- Metres, +Y up, floor at zero. Bays repeat along Z, centred on the origin. The glazing is on −X. The pedestrian opening is on −Z, centred at `[portalX,0,-bays*pitch/2]`. Its square profile is 4.2 × 3.8 m by default. A real wall closes +Z. There is no implied second passage or adjacency to a different ship room.
- [Planning](plan.ts) centres a conservative Levels reservation on the _offset_ entrance without moving the finished floor. It derives a true native socket and checks the start of the requested sweep. [Construction](build.ts) verifies the seam against the same section, transforms all local occurrences and returns the room port, optional transfer joint and remaining exit. A different width, height, profile or elevation requires an explicit adapter. No fitting may enter the protected aisle.
- [Lining](lining.ts) supplies the uninterrupted floor, plate divisions, transverse inlays, guide strips, ceiling cross members, lamps, long ribs, inboard wall and end partitions. The 3D floor contact is a continuous plate rather than thousands of tiny trim colliders. [The glazed bays](#glazed-bay) are a separate builder.
- Every installed [prop](../../../props/invisible-hand/broadside-deck/README.md) is a local asset. The optional third argument accepts `station`, `festoon`, `storage`, and `loose` control overrides. Defaults derive the light strip's rise from the real crown seat and the actual ceiling plane. The two attachment frames must coincide with opposing normals; seated floor props align frames and must touch the floor. The two sides of all 24 default joins are exposed on `joins`. Loose yaw also rotates the contact and the seat. Disabling `stations` omits their dependent strips; racks and loose cases remain independent.
- Per-object controls are not a guarantee that **all combinations fit**. The portal needs 0.86 m of inboard jamb. The assembler rejects intersecting reservations, missing supports, ceiling mismatch, unsupported transfer geometry or budget overflow instead of nudging requested objects. The room limits are 288,000 triangles, 38 MiB of render buffers, 588 draws and 39,000 assembly records. These are admission ceilings, not hardware performance ratings.

![Physical doorway from the approach corridor looking into the aisle](arrival.jpg)

![Same builders with two wider bays, pale panels and cyan illuminated arcs](refit.jpg)

## Optics, costs and verification

The parent reuses templates per distinct local recipe, then writes occurrence-prefixed part, attachment and surface identifiers. Indexed draw ranges retain distinct glass, rim, floor, lens, case and detail owners. Opaque surfaces share a seeded metal chart in one build. Small details are dropped and curved profiles decimated at successive levels; the bounds, passage, installed frames and conservative static collision remain separate from the inspection mask. No asset invokes a per-lamp lighting loop or makes a World change.

![Room near, mid and far; front, left, back, right, top, enclosed](views-0.jpg)

Run `npx vitest run tests/integration/assets/broadside-deck.test.ts` from the repository root. The tests measure actual optical triangles and collision on either side of the passage seam, down the aisle, across the closed end and at the glass. They check transformed mount pairs on a held-out layout, slot ownership and deterministic SDK/local geometry. Screenshots are generated Models draws under Chromium WebGL2 software rendering, Studio intensity 1.02, no grid. They verify visual layout, not mobile performance, persistent placement, navigation AI or an observer's recognition.

For the three interior views, use 1560 × 670, near LOD and full shell with stars. Positions and targets are XYZ in the room frame, with vertical field of view in radians:

| View           | Recipe                            | Eye                | Target             |   FOV |
| -------------- | --------------------------------- | ------------------ | ------------------ | ----: |
| Along the deck | Enclosed row                      | [3.82,2.94,16.96]  | [-3.25,2.90,5.8]   | 0.664 |
| Approach       | Enclosed row, turn 0              | [6.82,2.45,-29.53] | [6.17,2.24,-22.59] | 0.743 |
| Refit          | Cold refit, cutaway off, stars on | [4.3,2.75,3.51]    | [-3.74,3.10,-6.45] | 0.689 |

## Deck reference

### Presets and controls

Models → Star Wars → **Invisible Hand · Broadside Gun Deck** (`star-wars/invisible-hand-broadside-gun-deck`). All bundled examples are edits to these same fields; there is no theme switch.

- **Broadside gallery**: Inspection cut of four ribbed bays with red trim and storage racks.
- **Enclosed row**: Uncut interior with a matching transfer passage and a sky outside the glazing.
- **Cold refit**: Two wide bays, taller windows, a pale fascia and blue light spines.
- **Unfitted bay**: The closed structural kit without display objects. Native entrance stays open.

Numbers are metres where marked. The value in parentheses is the accepted step; colour numbers are 24-bit RGB, not RGBA. The Models `lod` selector maps to numeric 0/1/2 on the local API.

| Key            |    Default | Allowed            | Meaning                     |
| -------------- | ---------: | ------------------ | --------------------------- |
| `lod`          |     `near` | near, mid, far     | Geometry detail             |
| `bays`         |        `4` | 1…4 (1)            | Bays                        |
| `pitch`        |     `11.6` | 10…13 (0.1)        | Bay pitch (m)               |
| `width`        |     `22.4` | 21…29 (0.1)        | Inside width (m)            |
| `height`       |      `9.2` | 7.8…11.3 (0.1)     | Ceiling height (m)          |
| `portalX`      |      `6.8` | 5.6…9 (0.05)       | Entry X (m)                 |
| `portalWidth`  |      `4.2` | 2.5…6 (0.05)       | Entry width (m)             |
| `portalHeight` |      `3.8` | 2.6…5.75 (0.05)    | Entry height (m)            |
| `run`          |      `7.2` | 3…16 (0.1)         | Transfer length (m)         |
| `turn`         |        `0` | -55…55 (1)         | Transfer bend (°)           |
| `reveal`       |     `0.68` | 0.54…0.79 (0.01)   | Window / bay pitch          |
| `sill`         |     `0.46` | 0.22…2 (0.01)      | Sill height (m)             |
| `lintel`       |     `1.25` | 0.75…2.2 (0.05)    | Soffit depth (m)            |
| `rake`         |     `0.17` | 0.04…0.27 (0.01)   | Head taper / window width   |
| `bevel`        |     `0.18` | 0.08…0.27 (0.01)   | Upper corner / clear height |
| `tint`         |     `0.24` | 0.07…0.85 (0.01)   | Glazing opacity             |
| `tileRows`     |        `5` | 2…7 (1)            | Floor divisions along bay   |
| `tileCols`     |        `8` | 4…12 (1)           | Floor divisions across bay  |
| `rails`        |        `2` | 1…4 (1)            | Transverse rail pairs       |
| `pipes`        |        `4` | 0…7 (1)            | Longitudinal ribs           |
| `lamps`        |        `4` | 1…8 (1)            | Overhead lamps per bay      |
| `vents`        |       `12` | 3…22 (1)           | Wall louvres                |
| `seatX`        |    `-3.25` | -4.25…-2.35 (0.05) | Display centre X (m)        |
| `crown`        |     `4.71` | 4.31…5.41 (0.01)   | Crown height (m)            |
| `breadth`      |     `3.46` | 2.8…4.4 (0.02)     | Casing breadth (m)          |
| `runout`       |     `3.12` | 2…5.6 (0.01)       | Strip reach (m)             |
| `markers`      |       `18` | 6…32 (1)           | Strip stations              |
| `columns`      |        `5` | 1…6 (1)            | Storage columns             |
| `rows`         |        `2` | 1…2 (1)            | Storage rows                |
| `stack`        |        `2` | 1…2 (1)            | Storage tiers               |
| `loose`        |        `2` | 0…3 (1)            | Cases near each plinth      |
| `scatter`      |       `24` | 0…40 (1)           | Loose case yaw (°)          |
| `seed`         |      `486` | 1…65535 (1)        | Surface seed                |
| `gain`         |     `1.27` | 0…2 (0.01)         | Light brightness            |
| `fill`         |     `0.24` | 0…0.65 (0.01)      | Metal reflectance           |
| `wear`         |     `0.63` | 0…1 (0.01)         | Paint wear                  |
| `gloss`        |     `0.57` | 0…1 (0.01)         | Steel polish                |
| `stations`     |     `true` | on / off           | Armoured displays           |
| `lights`       |     `true` | on / off           | Suspended strips            |
| `racks`        |     `true` | on / off           | Window-side storage         |
| `cutaway`      |     `true` | on / off           | Inspection cut              |
| `stars`        |    `false` | on / off           | Space backdrop              |
| `approach`     |    `false` | on / off           | Connect transfer corridor   |
| `armour`       | `0x48515e` | packed sRGB8       | armour colour               |
| `rim`          | `0x323c4b` | packed sRGB8       | rim colour                  |
| `band`         | `0x858687` | packed sRGB8       | band colour                 |
| `deck`         | `0x5d6369` | packed sRGB8       | deck colour                 |
| `pane`         | `0x3f66aa` | packed sRGB8       | pane colour                 |
| `warm`         | `0xffebc5` | packed sRGB8       | warm colour                 |
| `edge`         | `0xdce6f3` | packed sRGB8       | edge colour                 |
| `red`          | `0xe1112a` | packed sRGB8       | red colour                  |
| `display`      | `0x48474d` | packed sRGB8       | display colour              |
| `casePaint`    | `0xa0212a` | packed sRGB8       | casePaint colour            |

### Measured default cost

| LOD | Draws | Triangles | Vertices | Draw bytes | Exact visible parts¹ | Construction JSON bytes |
| --: | ----: | --------: | -------: | ---------: | -------------------: | ----------------------: |
|   0 |   260 |    151816 |   350864 |   15428272 |                 4558 |                 2180206 |
|   1 |   256 |     85192 |   192992 |    8256976 |                 3742 |                 2153726 |
|   2 |   179 |     24304 |    54240 |    2382016 |                 1384 |                 2071533 |

¹ These are the logical parts with emitted triangle ranges in the intact representation, not a claim that all can be seen from one camera. The recipe has 4780 parts, 4558 surface slots, 626 collision records and 49 attachment frames. Draw buffers and 270432 bytes of unindexed contact triangles are separate. Metadata is the uncompressed ASCII construction serialized without whitespace; it does not measure JS heap overhead.

## Glazed bay

![Splayed, slit and flared window variants](windows.jpg)

Use `buildBroadsideWindow(lod, edits)` from this same module or open `/models.html?model=star-wars%2Finvisible-hand-broadside-window`. [The panel builder](window.ts) works directly in the deck coordinates, centred at Z=0 on the −X side. The width control moves the wall to the matching side plane. The aperture and its structural frame share section vertices, from the chamfered sill to the raked jambs and steep upper corners. Glass is an actual closed pane with a transmissive optical slot and a solid physical proxy, **not** a pedestrian mouth. A nominal two-face opacity is divided between the two surfaces to avoid squaring the intended transmission. No exterior sky is required.

![Glazed bay near, mid and far; front, left, back, right, top, edited](views-1.jpg)

### Presets and controls

Models → Star Wars → **Broadside · glazed bay** (`star-wars/invisible-hand-broadside-window`). All bundled examples are edits to these same fields; there is no theme switch.

- **Splayed opening**: Dark side glazing with a pitched head and chamfered sill.
- **High observation slit**: Higher sill, amber finish and heavy upper lintel.
- **Flared return**: Wide open view with a deep crown and narrow trim.

Numbers are metres where marked. The value in parentheses is the accepted step; colour numbers are 24-bit RGB, not RGBA. The Models `lod` selector maps to numeric 0/1/2 on the local API.

| Key      |    Default | Allowed          | Meaning                     |
| -------- | ---------: | ---------------- | --------------------------- |
| `lod`    |     `near` | near, mid, far   | Geometry detail             |
| `pitch`  |     `11.6` | 10…13 (0.1)      | Bay pitch (m)               |
| `width`  |     `22.4` | 21…29 (0.1)      | Inside width (m)            |
| `height` |      `9.2` | 7.8…11.3 (0.1)   | Ceiling height (m)          |
| `reveal` |     `0.68` | 0.54…0.79 (0.01) | Window / bay pitch          |
| `sill`   |     `0.46` | 0.22…2 (0.01)    | Sill height (m)             |
| `lintel` |     `1.25` | 0.75…2.2 (0.05)  | Soffit depth (m)            |
| `rake`   |     `0.17` | 0.04…0.27 (0.01) | Head taper / window width   |
| `bevel`  |     `0.18` | 0.08…0.27 (0.01) | Upper corner / clear height |
| `tint`   |     `0.24` | 0.07…0.85 (0.01) | Glazing opacity             |
| `lamps`  |        `4` | 1…8 (1)          | Overhead lamps per bay      |
| `seed`   |      `486` | 1…65535 (1)      | Surface seed                |
| `gain`   |     `1.27` | 0…2 (0.01)       | Light brightness            |
| `fill`   |     `0.24` | 0…0.65 (0.01)    | Metal reflectance           |
| `wear`   |     `0.63` | 0…1 (0.01)       | Paint wear                  |
| `gloss`  |     `0.57` | 0…1 (0.01)       | Steel polish                |
| `armour` | `0x48515e` | packed sRGB8     | armour colour               |
| `rim`    | `0x323c4b` | packed sRGB8     | rim colour                  |
| `band`   | `0x858687` | packed sRGB8     | band colour                 |
| `pane`   | `0x3f66aa` | packed sRGB8     | pane colour                 |
| `warm`   | `0xffebc5` | packed sRGB8     | warm colour                 |
| `red`    | `0xe1112a` | packed sRGB8     | red colour                  |

### Measured default cost

| LOD | Draws | Triangles | Vertices | Draw bytes | Exact visible parts¹ | Construction JSON bytes |
| --: | ----: | --------: | -------: | ---------: | -------------------: | ----------------------: |
|   0 |     9 |       924 |     2004 |     315784 |                   62 |                   26857 |
|   1 |     9 |       828 |     1812 |     113992 |                   54 |                   26857 |
|   2 |     8 |       624 |     1404 |     102976 |                   37 |                   26857 |

¹ These are the logical parts with emitted triangle ranges in the intact representation, not a claim that all can be seen from one camera. The recipe has 63 parts, 62 surface slots, 21 collision records and 0 attachment frames. Draw buffers and 9072 bytes of unindexed contact triangles are separate. Metadata is the uncompressed ASCII construction serialized without whitespace; it does not measure JS heap overhead.
