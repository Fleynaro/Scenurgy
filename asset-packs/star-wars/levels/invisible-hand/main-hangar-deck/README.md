# Invisible Hand · Main hangar deck

[Levels](../../README.md) · [Landing pad](pad/README.md) · [Apron lane](lane/README.md) · [Parameter domains](layout.ts) · [Checks](../../../../../tests/unit/star-wars-hand-hangar-deck.test.ts)

![Twin ranks: six keyed roundels in a slate apron with central and wall-side enamel strips](ranks.jpg)

The six supplied hangar views informed the paired landing marks, dark-edged central route, ivory returns and amber lanes. The deck is **only the fitted floor**. Its host supplies walls, an open flight mouth, doors, furniture and any parked vehicles. These dimensions are editable art direction, not canonical ship measurements. No image from the references is a texture.

![Low oblique view of the finished floor; the enamel replaces, rather than overlays, the steel](markings.jpg)

## Babylon HD inspection

![Main deck and landing positions](../../review/main-hangar-deck.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Fit and assembly

Open Models → Star Wars → **Invisible Hand · Main hangar deck** (`/models.html?model=star-wars%2Fmain-hangar-deck`). Choose **Twin ranks**, **Pale service bays** or **Worn apron**. These only set parameter values. A separate [pad](pad/README.md) and [lane](lane/README.md) card each exercise the same underlying builder on one independently resizable tile.

```ts
import {
  planHangarDeck,
  buildHangarDeck,
  verifyHangarDeck,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/main-hangar-deck";

const hull = { width: 56, depth: 96, sockets: [] };
const edits = { rows: 4, keyCount: 6, rotation: 22, keySweep: -0.6, railRows: 1 };
const { pads, arms, clusters } = planHangarDeck(edits, hull);
const floor = await buildHangarDeck(0, edits, hull);
const evidence = await verifyHangarDeck(floor);
```

The local frame is centred at the finished surface. +Y is up; the host flight mouth is toward −Z. `width` (46–94 m) spans X and `depth` (55–124 m) spans Z. `sockets` are the host's actual Levels crew passages. Their `at` must lie on an edge at Y=0, the outward `yaw` starts from +X toward +Z and the clear width must fit. The shell owns the aperture. The plate simply reaches it at the correct height.

The required `star-wars:main.deck-seat` v1 joint sits at the origin with its normal pointing down. The default loose deck offers six pad, four arm and 24 rack/locker sites via `star-wars:hand.deckMount` v1. Equipment yaw instead rotates its local +Z toward +X. A mount has `id`, `kind`, `at`, `yaw`, `clearRadius` in metres and `port`. Default pad centres are X=±16 m, Z=−25/0/+25 m, with a reserved radius of 7.396 m. Narrower cells can have a smaller radius: check the actual prop envelope before placement. The planner filters service mounts against door approaches, other reserves and the central walkway. It does not implicitly spawn props, resolve arbitrary parked vehicles or simulate traffic. Support loads are simulation values, not engineering ratings.

## Parameters

[Layout](layout.ts) is the canonical range, step, default and unit table. The assembled card exposes 32 design channels plus dimensions and `lod`:

- `rows` (1–5) sets berths **per side**. `trunkRatio` allocates a fraction of the beam to the central route and half that width to each outer lane. `endInset` reserves additional space at both ends in metres. `crossRatio` and `guardRatio` carve transverse and longitudinal service panels from each cell, respectively.
- [Roundel controls](pad/README.md) fit the circle to the smaller clear dimension. [Track controls](lane/README.md) set pitch, subdivision, corners and enamel spacing.
- `slateColor`, `amberColor`, `whiteColor`, `lineColor`, `rimColor` and `coreColor` are packed 24-bit sRGB. `finishGloss` sets polish; `scuff` scales the generated grain and surface wear. `panelSeed` (0–65,535) controls deterministic grain and tag placement. Setting `scuff` to zero avoids atlas and UV allocation.
- `lod` requests only the near (0), mid (1) or far (2) representation. The public build functions take this argument separately from the recipe.

![Pale service bays: narrower hull, two ranks of four, six-key discs, single stripe rows and cooler alloys](service.jpg)

## Geometry, semantics and cost

[Assembly](assembly.ts) cuts a continuous rectangle into crossing covers, roundel tiles, gutters and longitudinal lanes. No faces are painted on top of another face. [Stock](stock.ts) batches by finish and keeps one indexed surface range per physical owner and material. Examples include `pad.R1.key.0.ring` and `taxi.L.edge.ink`. These map to distinct parts below `apron`, with separate substrate, appearance and opaque response. This is stationary structural surfacing, with no fracture or moving mechanisms. A digest-backed collider contains two upward triangles spanning exactly the fitted footprint at every level, never a second lip at a marking.

Near and mid generate one local 512² or 128² RGBA8 grain buffer shared by finishes in a job. The far representation omits maps and UVs. A new worker build never depends on a previous job's transferred buffers. Eight material batches suffice for the near and mid default deck; seven remain at a distance.

![Matched camera from left to right: near, middle and distant](lod.jpg)

| Default model |  Triangles at 0 / 1 / 2 | Unique render buffer bytes at 0 / 1 / 2 |
| ------------- | ----------------------: | --------------------------------------: |
| Deck          | 17,880 / 10,248 / 2,976 |           2,314,768 / 792,112 / 165,312 |
| Pad           |       1,368 / 720 / 352 |            1,146,640 / 117,472 / 19,776 |
| Lane          |       1,102 / 802 / 134 |             1,125,716 / 121,676 / 7,236 |

Budgets per job: 74,000 triangles, 8 MiB and 15,500 records. Byte counts include positions, normals, indices, UVs and the shared texture once, excluding JS objects, contact data and GPU overhead. The dense test case (94 × 124 m, ten pads, three plates across, 3.5 m pitch) measures 50,178 triangles and 4,589,196 bytes at LOD0.

Run `npx vitest run tests/unit/star-wars-hand-hangar-deck.test.ts` at the repository root for SDK verification, independent coverage, optical picks, separated footprints, threshold rejection, transfer and preset checks. The screenshots are actual client Babylon renders in Chromium/SwiftShader at 1440 × 855, ungrounded space presentation, studio light at 0.84, no grid. The matched overview uses eye (57, 74, −41), target (0, 0, −7.5), FOV 1.02 rad. These captures do not measure phone performance.
