# Static droids

[Props](../README.md) · [Star Wars](../../README.md) · [Public API](index.ts)

Two independently buildable, unarmed models. They share rigid placement and material handling,
not a humanoid mesh or a hidden hangar. Both are **static**: a direction or joint edit is baked
into one construction. There is no animation, AI or gameplay behaviour.

| Models card                                  | Kind              | Controls | Nominal W × H × D (m) | Default triangles, near / mid / far |
| -------------------------------------------- | ----------------- | -------: | --------------------- | ----------------------------------: |
| [R-series astromech](astromech/README.md)    | `astromech`       |       78 | 0.743 × 1.090 × 0.483 |             22,192 / 10,816 / 3,240 |
| [B1 battle droid](b1-battle-droid/README.md) | `b1-battle-droid` |       34 | 0.700 × 1.930 × 0.443 |               8,540 / 4,828 / 2,304 |

The [R2–R9 recipes](astromech/recipes.ts) use one builder. Figures in the table describe
the first Models preset. See [compatibility and mounting](astromech/README.md#compose-and-mount)
for the unchanged 33-control installed operation and the expanded workshop.

## Placement and meaning

```ts
import { buildDroid, placeDroid } from "@scenurgy/star-wars-pack/props/droids";

const bench = buildDroid("astromech", 0, { headTurn: -15, thirdFoot: true });
const parked = placeDroid(
  meshes,
  1,
  "b1-battle-droid",
  { id: "bay.technician", at: [-3, 0, 7], yaw: Math.PI / 2 },
  { look: 23, band: 0, pack: false },
);
```

The origin is on the finished floor between the feet. +Y is up; +Z is the front; positive
placement yaw in radians turns +Z towards +X. The required `star-wars:hand.deckMount` v1
attachment places the root. Each occupied sole separately requires support at a point on
its lower face. Loads are nominal modelling allowances, not published mass figures.

`buildDroid` returns a local model with a stable construction. `placeDroid` prefixes
optical slots, mesh parts and the mount by occurrence ID. The local SDK construction
and returned `deckPose` compose once. Its per-part boxes are conservative static
proxies. The separate `contact` soup is the outer assembly reservation, **not** the
optical surface or an articulated collider. For recognition use the returned mesh ranges
and their slot bindings, not an overall bounding box or the model name.

The [identity table](identity.ts) separates type, optical part, appearance and substance.
[Typed settings](model.ts) feed the same measured cut list for standalone, worker
and gallery use. The [shared writer](../shared/stock.ts) sizes batches per finish and
retains one occurrence slot per physical feature. Omitted details keep their logical
identity but have no visible triangle range at that level.

## Checks and reproduction

```sh
npx vitest run tests/integration/assets/star-droids.test.ts
```

The [focused suite](../../../../tests/integration/assets/star-droids.test.ts)
checks the emitted shapes through pinned operations, support probes, occlusion,
per-instance slot prefixes, independent pose changes, invalid inputs, cancellation and
forged recipes. Thirteen presets plus two range endpoints per builder run at all three LODs.
An additional 98 mixed settings per builder rotate through the same detail levels.

For the R-series use the [dedicated capture plan](astromech/review.json).
For the B1 plates, open **Models → Star Wars → Props**, turn the grid off,
fit each preset and save the perspective PNG. For the second plate keep the first
preset and compare front, back, left, right, top, then near, mid and far perspectives.
The embedded images are actual Chromium/SwiftShader captures. Buffer costs include
positions, normals and indices. They are not GPU time or a mobile performance claim.
