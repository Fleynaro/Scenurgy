# Modular interiors on a Site

[Levels](../README.md) · [Offer and contact policy](../site-stock.ts) · [Integration tests](../../../tests/integration/settlement/wing-services.test.ts)

The same [Level graph planner](../plan/README.md) and [shell compiler](../shell/README.md) that build standalone interiors can supply a parcel in a larger World. This is not a named layout or a mode switch in the central planner. Install the pack's `./site-stock` export, ask for **rooms:Interior**, then link requested furniture or loose objects with **site:servedBy**. For example, these ordinary Site items and extra constraints ask for a workstation and storage on one measured floor:

```ts
const items = [
  { id: "venue", form: "rooms:Interior", floors: 2 },
  { id: "desk", form: "furnish:WritingDesk" },
  { id: "seat", form: "furnish:SpindleChair" },
  { id: "case", form: "props:TravelChest" },
];
const constraints = [
  author.require("use", "site:servedBy", author.ref("venue"), author.ref("desk")),
  author.require("mate", "site:servedBy", author.ref("desk"), author.ref("seat")),
  author.require("inside", "site:servedBy", author.ref("venue"), author.ref("case")),
];
```

Pass the items to `siteDraft`, append the constraints to the existing draft constraints and submit through the installed Site host. The [test](../../../tests/integration/settlement/wing-services.test.ts) includes the complete request, an additional road link, a cold journal recovery and both near and far proof joins.

## Contracts and limits

- **rooms:Gallery** requests a single room with an entrance sweep (13 × 14 m minimum reserve). **rooms:Wing** reserves 13 × 39 m for two or three rooms. The lengths are reserves, not the installed odd-cell parcel sizes. A hard **site:floors** request selects one usable elevation or a second elevation joined by a 3.2 m rise. A third elevation is not offered here. Use the [standalone graph](../README.md) for arbitrary branches and deck graphs.
- The [graph](plan.ts) evaluates addressed variation once per module. Local `period`, `richness` and `hue` govern independent low-level controls such as dressed courses, profile, glazing, panel density, worn finish, metal trim and light channels. Placement and detail tiers do not reseed those choices.
- The [projection](project.ts) uses the actual room cuts and stair sweep, not an overlapping ramp. Upward treads meet the Site pedestrian's step limit, and the final apron shares the live road cross section. Each single-sided wall or window has an outward render face without a second collider. Interiors use the Site batch palette, not all standalone material effects.
- **site:Work**, **site:Rest**, **site:Storage**, **site:Sleep** and **site:Light** are possible dependent services. The [host](../../settlement/site/interiors.ts) fits them to the core floor, maintaining a 1.14 m aisle, 0.48 m perimeter margin and 2.26 m clear height. The upper landing is not a second furniture bay. [Furniture](../../furniture/README.md) and [indoor props](../../indoor-props/README.md) are separate optional providers; there is no implicit furniture list.
- [Readback](readback.ts) intersects the actual walk triangles on the centreline and both sides of the pedestrian envelope, rejects gaps, steep steps, blocked headroom and missing elevations, then checks the shared entrance seam. It proves this constrained through route, not arbitrary off-axis navigation, multi-storey evacuation or mobile performance.
