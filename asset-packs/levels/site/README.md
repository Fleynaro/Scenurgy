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

## Interior and exterior survey

![A connected wing, through aisle and stairs, three installed furnishings, street entrance, core floor and upper landing](wing.jpg)

These Chromium/Babylon captures use the actual recovered near Site batches from the seed 387 integration request above, including the road to the well. They use the production mesh upload, glass and material-detail shaders with fixed inspection cameras and lights. The test harness does not attach input devices or render the full player environment. They are not mobile performance evidence.

The **rooms 1.1.0** edition fits each facing to the actual wall heights. A large dressed block no longer stretches from the foot of an arch to its crown as a free-standing diagonal slab. Both banks face the aisle. The named `legacyRoomsV1` export retains **1.0.0** geometry for existing pins. The mesh regression measures the transverse offset of every stair masonry and dado triangle centroid against the structural wall, checks winding on both banks and verifies the original surface stream's digest.

## Structural branching

A floor count, a service relationship and a circulation requirement are independent. In **rooms 1.2.0**, append this constraint to an ordinary Interior request without naming any builder, module or room positions:

```ts
author.require("split", "rooms:use.Branching", author.ref("venue"));
```

Or request **rooms:Branching** directly. The solver can fit a **rooms:ThreeWay** landing (arrival and two lateral connectors, minimum 27 × 39 m) or **rooms:FourWay** (additional through connector, minimum 27 × 60 m). Both accept one or two elevations. To retain through circulation, exclude the three-way topology with `author.require("through", "site:limit", "rooms:ThreeWay", 0)`. Without a branching requirement the smaller Wing and Gallery offers remain first. The `legacyRoomsV11` export keeps the previous vocabulary and construction for prior locks.

The planner fits a rectangular hub beyond the service floor, distributes a round destination and rectangular destinations across the remaining sockets by seed and adapts their aperture profiles with native swept connectors. The [branch survey](branches.ts) recovers the actual landing and terminal floor rims from their triangles. It checks three uninterrupted routes across each pair of thresholds, upward-facing support and obstruction-free headroom at both tiers. It proves those routes only; additional branches do not promise additional furnishing areas.

![Four-way upper landing with a circular destination, rectangular destination, desk, stairs and envelope](junction.jpg)

The [installed Standard test](../../../tests/integration/player/p20-branching.test.ts) uses seed 984743, two elevations, separate desk, chair and hamper requests, a street connection and the two structural constraints above. It recovers a checkpoint, proves both detail tiers, displaces a connector by five centimetres and lowers a ceiling in separate negative probes. Disallowing both eligible topologies leaves the journal untouched. The Chromium views use the same fixed inspection harness as above and the actual recovered near geometry.
