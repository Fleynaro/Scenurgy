# Invisible Hand · transfer junction

[Transfer kit and parameter reference](../README.md#controls) · [Junction planner and composition](index.ts)

## Babylon HD inspection

![Lateral passage and ceiling ring](../../../review/hand-transfer-junction.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

| Starboard transfer                                                           | Four-way landing                                                    |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![Looking through the landing with a real opening on the right](landing.jpg) | ![Crossing with three profile families, inspection view](cross.jpg) |

Choose **Invisible Hand · Transfer junction**, or call:

```ts
import {
  buildTransferCorridor,
  buildTransferJunction,
  continueTransfer,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/transfer-corridors";

const hub = await buildTransferJunction(1, {
  length: 5.6,
  left: true,
  right: false,
  branchProfile: "arch",
  branchWidth: 3.5,
});
const mouth = hub.ends.find((s) => s.via === "port");
if (mouth) {
  const next = await buildTransferCorridor(
    1,
    { length: 11.5, turn: 38, rise: 1 },
    continueTransfer(mouth),
  );
}
```

`planTransferJunction` constructs a real Levels box at the origin and checks every mouth against its outgoing link. `buildTransferJunction` publishes the fitted hub and arms, their per-occurrence contact and optical provenance, and the only remaining free ends in `ends`. The other rooms used to reserve port clearance during planning are not rendered. Missing arms leave actual uninterrupted walls. Use the exact stored end for a room, or reverse it with `continueTransfer` for another sweep.

- `width`, `height`, `profile` define the near +Z arm. `endWidth`, `endHeight`, `endProfile` define the far −Z arm. `left` and `right` open −X and +X arms. At least one side is required. Side mouths share the independently editable `branchWidth`, `branchHeight`, `branchProfile`.
- `landing` adds clearance to the larger openings, respecting the native room minima. `length` controls each straight arm. Apply turns or grades **after** the junction, not through its level centre.
- Use the [same bay, lighting, material and panel controls](../README.md#controls) as a transfer corridor. The inspection mask hides upper and camera-side surfaces, never the underlying contact or connection evidence.

The reference T measures 28,184 / 13,028 / 7,708 triangles. A composed landing is bounded at 250,000 triangles, 24 MiB, 32,768 records and 128 draws. For a long route attach shorter self-contained sweeps to the exposed ends.
