# Invisible Hand · observation deck

[Level modules](../../README.md) · [Parameter domains](layout.ts) · [Assembly](assembly.ts) · [Contact and rendering tests](../../../../../tests/unit/star-wars-observation-deck.test.ts)

![Observation deck from above, reverse view of the stairs, approach to the dais and Cool Watch variation](overview.jpg)

The supplied four views guided the tiered deck, recessed oval workstations, illuminated approach and twin flights. The pictures above show generated stock in the client's Babylon viewer, **without** the host walls, windows, pillars or loose furniture. No textures or imported meshes are required.

## Babylon HD inspection

![Observation deck and platform positions](../../review/observation-deck.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Inspect and reuse

Open Models → Star Wars → **Invisible Hand · Observation deck** (`/models.html?model=star-wars%2Fobservation-deck`). General’s quarters, Cool watch and Bronze watch only supply editable values. Four more Models cards expose [the seating dais](dais/README.md), [station pad](station/README.md), [light lane](runway/README.md) and [elevated transfer](transfer/README.md). They use the same functions as the room, not cropped copies of a complete model.

```ts
import {
  defaultDeckLayout,
  planObservationDeck,
  buildObservationDeck,
  buildDeckComponent,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/kit";

const hull = { ...defaultDeckLayout, bays: 9, portalX: -1.25 };
const edits = { stairCount: 18, walkRows: 4, padLift: 0.22 };
const { mounts } = planObservationDeck(edits, hull);
const { at, yaw, port } = mounts.leftConsole;
const floor = await buildObservationDeck(0, edits, hull);
const bay = await buildDeckComponent("station", 1, edits, hull);
```

`DeckLayout` is the shell contract in metres: +Y up, +Z toward the bow; `aft` is negative. `halfWidth` and `shoulder` fix the straight sides. `bowRadius` spans the curved forepart, sampled into an odd number of `bays` so the forward pane straddles the axis. `deckFootprint` and the shell share the same chord vertices. The host owns the native Levels portal. The deck provides a separate threshold at `[portalX ?? 0, upperHeight, aft]`, width `portalWidth`, facing −Z. The actual rear edge is not guarded across the entrance.

Independent `star-wars:hand.deckMount` v1 sockets place two posts, two wing consoles, the table, seat and two beacon stands. Their origin is the finished bearing height, **not** a bounding-box centre. Yaw in radians rotates +Z towards +X. Each port uses the root deck frame. Assumed support loads are simulation inputs in newtons, not engineering ratings. A component's `sockets` and construction contain only the interfaces for that component; its `plan` still describes the surrounding site. The full deck never creates the props itself.

## Controls and construction

[Layout](layout.ts) is the canonical range, step, default, unit and group table. In addition to each module's controls:

- `deckPitch`, `deckSeam` and `deckVeer` set plate spacing, gap width and stagger. `deckSeed` and `deckAccents` set the deterministic plate pattern and ochre frequency.
- `plateTint`, `frameTint`, `inlayTint`, `laneTint` and `lampTint` are packed sRGB colours. `deckGloss` tunes the metal response. Emissive inserts do not claim to cast dynamic scene light.
- `lod` selects near (0), mid (1) or far (2). API callers supply it as the first argument of the deck build or the second argument of a component build.

[Plating](plating.ts) sweeps the hull and eight cutouts between every X event. Each slab is clipped to the common outline, with the gaps occupied by real wells, stairs, lanes or raised rings. No full-height invisible floor bridges the table recess. The visible floating treads use conservative solid risers for traversal, and the optical liner underneath is not another walking plane. Impossible overlaps, excessive rises, malformed apertures and out-of-range inputs fail before publication.

[Stock](stock.ts) groups triangles by finish while retaining stable per-surface IDs, physical substrates and poses. The solid triangle buffer is separately hashed. `verifyObservationDeck` checks the actual render batches against SDK construction. The guard rails, bearing surfaces, cutouts and attachments survive LOD changes. The mid level thins diffuser slots and secondary ornament; far removes fine plate seams, simplifies markers and integrates light banks.

![Matching camera at LOD0, LOD1 and LOD2](detail.jpg)

| Default model | Triangles, LOD0 / 1 / 2 | Vertex and index bytes, LOD0 / 1 / 2 |
| ------------- | ----------------------: | -----------------------------------: |
| Deck          | 15,876 / 11,378 / 5,546 |          952,680 / 705,420 / 320,028 |
| Dais          |   1,946 / 1,264 / 1,214 |            112,140 / 70,944 / 67,044 |
| Station       |       1,000 / 780 / 712 |             54,960 / 43,080 / 39,408 |
| Transfer      |   2,702 / 1,918 / 1,806 |           145,908 / 103,572 / 97,524 |
| Lane          |      2,652 / 1,356 / 60 |             143,208 / 73,224 / 3,240 |

The standard deck has 4,004 structural triangles, 13 attachments and 39 supports at each detail level. Bounds are measured from buffers. The guard limits are 58,000 triangles, 8 MiB and 15,000 records per build. Metrics exclude JavaScript objects and GPU driver overhead.

Run `npx vitest run tests/unit/star-wars-observation-deck.test.ts` from the repository root. The screenshots use Chromium/SwiftShader and the client studio light at 1440 × 855. The detail comparison looks from (−1.5, 3.76, −9.7) at (0.93, 0.185, 2). These are static render and contact checks, not live actor navigation or phone performance measurements.
