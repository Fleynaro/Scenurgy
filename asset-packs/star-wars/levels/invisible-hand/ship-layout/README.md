# Invisible Hand · Ship Layout

[Ship interiors](../README.md) · [Builder](builder.ts) · [Parameter domains](controls.ts) · [Integration checks](../../../../../tests/integration/assets/invisible-hand-ship-layout.test.ts)

![Open inspection: the forward bridge at left, paired approaches around the midship hangar, and the raised observation room at right](overview.jpg)

Open **Models → Star Wars → Levels → Invisible Hand · Ship Layout** or `/models.html?model=star-wars%2Finvisible-hand-ship-layout`. **Bridge to observation tower** is the reference arrangement. **Long ascent** offsets the two junctions and moves the car upstairs. **Intact inspection** closes the flight shutter and restores every ceiling on a shorter two-deck interior. These are parameter sets, not three layout branches.

## Babylon HD inspection

![Multi-level cutaway from the bridge to the observation tower](../../review/hand-ship-layout.jpg)

1536 × 864 · [Camera and preset](../../review.json) · [Lighting, materials and measured costs](../../review/README.md)

## Orientation and route

The origin is the centre of the [Main Hangar](../main-hangar-scene/README.md) walking surface. +Y is up and +Z points towards the bow. Locations follow the supplied overall diagram, not a claim about canonical dimensions or the exact deck plan of the exterior model. The broad flight gate spans the ship's side; it is not a crew passage.

1. At the bow, the [Forward Command Bridge](../command-bridge/README.md) opens aft into the [Escape Pod Gallery](../escape-pod-gallery/README.md). The capsule row length moves the bridge, never the hangar.
2. A tapered transfer meets a three-way junction. Two curved arms enter **different** forward hangar doors. Two more leave the aft doors for a second junction. Each elbow is an independent constant-radius [transfer corridor](../transfer-corridors/README.md); final straight lengths come from the actual aperture frames. Offsetting a junction lengthens one shoulder and shortens the other.
3. The aft transfer reaches the lower landing of an [express turbolift shaft](../turbolift-shaft/README.md). The upper landing feeds a separate corridor to the [General’s Quarters](../generals-quarters/README.md), the observation room, **not** the command bridge. Its threshold is on the rear gallery 2.6 m above that room's own lower floor.
4. The shaft contains a **static** car. Only the selected landing can receive it. The route has two continuous sets of level connections, not a simulated elevator ride. This builder does not add an exterior hull, broadside branch, crew, independent sky spheres, game navigation or World state.

![The observation gallery, raised rear threshold, transfer and vertical well in one assembly](upper.jpg)

## Parameters

Lengths are metres. Aperture dimensions measure the finished walking section. Settings that violate the declared domain, step, physical fit or combined budget are rejected rather than rescaling an installed room.

| Field                                              | Domain            | Reference            | Effect                                                                             |
| -------------------------------------------------- | ----------------- | -------------------- | ---------------------------------------------------------------------------------- |
| `lod`, `cutaway`                                   | 0/1/2, boolean    | 1, on                | Near, medium or far stock; selective display-only opening of roofs and room walls. |
| `equipmentMotion`                                  | boolean           | off                  | Expose each fitted service arm and impeller in the interactive projection.         |
| `beamPairs`, `parked`, `equipment`, `flightClosed` | 1–4, booleans     | 1, on, on, off       | Cross-members, parked craft, fixtures and physical launch shutter.                 |
| `foreApproach`, `aftApproach`                      | 3.5–16            | 10, 5.6              | Straight approach before the two bends at each end.                                |
| `foreRadius`, `aftRadius`                          | 5–11              | 6.8, 7.4             | Elbow centreline radii; run length is πR/2.                                        |
| `foreOffset`, `aftOffset`                          | −3–3              | 0, 0                 | Independent junction X offsets, carrying their attached bow or tower.              |
| `crewWidth`, `crewHeight`                          | 3.6–6, 3–4.5      | 5.2, 4               | Crew doors, paired arms, hubs and shaft transfer section.                          |
| `bridgeLink`, `podPairs`, `hatchOpening`           | 3.5–18, 1–6, 0–1  | 6, 4, 0              | Bow taper length, opposed capsule bays and static hatch opening fraction.          |
| `shaftLink`, `deckRise`, `wells`                   | 4–24, 28–96, 1–3  | 9.4, 52, 2           | Lower approach, landing separation and parallel shafts.                            |
| `dockedLevel`, `dockedOpen`                        | 1/2, boolean      | 1, on                | Occupied landing (lower/upper) and its opening state.                              |
| `upperLink`, `portalX`                             | 3.5–18, −2.5–2.5  | 7.2, 0               | Upper transfer and room-local door offset.                                         |
| `pitch`, `wear`, `light`                           | 3.3–5, 0–1, RGB24 | 4.2, 0.34, `#bfe5ff` | Transfer bay spacing, aging and emissive colour.                                   |

```ts
import {
  buildInvisibleHandLayout,
  auditShipLayout,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/ship-layout";

const ship = await buildInvisibleHandLayout(2, {
  foreOffset: 2.9,
  aftOffset: -2.7,
  deckRise: 69.7,
  upperLink: 12.3,
  crewWidth: 5.6,
  crewHeight: 3.5,
  portalX: -1.7,
  wells: 3,
  dockedLevel: 2,
  dockedOpen: false,
  hatchOpening: 0.45,
  podPairs: 3,
});
const measured = await auditShipLayout(ship); // offline SDK check of uncut geometry
```

## What is checked

The writer installs 22 scoped modules. Each of the 23 connections consumes two distinct native `levels:Passage` ports. The assembly verifies installed part transforms, opposite endpoint normals, dimensions, profile, position and physical support on either side. Non-neighbour envelopes may not overlap. Attached trim may share a recess of less than 0.4 m along the seam normal. `joins` exposes the actual scoped endpoints; `layout` contains the fitted origins and landing datums. `meshes` is the presentation. `complete`, `construction`, `contact` and `occurrences` keep intact visual ownership and physical evidence. Child-local collider sources remain bound to their own digests.

Run `npm exec vitest run tests/integration/assets/invisible-hand-ship-layout.test.ts`. The suite probes both owners' **uncut optical and contact triangles** at nine heights/offset combinations per seam, checks independent landing connectivity, verifies identical reference contact digests across LODs, validates SDK surfaces and exercises an unseen asymmetric arrangement plus all three cards. These are sampled checks at thresholds, not a swept-capsule pathfinding proof. The intact preview budget is 900,000 triangles, 2,400 draws and 64 MiB of geometry and unique texture storage. `ship.bytes`, `ship.triangles` and `ship.complete.length` report actual charged totals before cutting.

Both images use the real Babylon WebGL2 Models renderer, 1680 × 960, studio intensity 1.22, grid off, reference controls. Overview: LOD 0, eye (185, 81, 52), target (0, 18, 11), vertical FOV 0.535 radians. Upper landing: LOD 1, eye (55, 77, −18), target (0, 47, −40), FOV 0.77.

**Models interactions.** The assembled ship retains a separate four-leaf
actuator for each visible escape-pod hatch. The mount remaps part owners and
rail directions into the ship frame; operating one pod never moves the hull,
another pod, or the shaft. Static build and signed contact stay unchanged.

With **Open docked car** disabled, the installed express car has an independent
**Express turbolift** control at its shaft occurrence. All landing doors stay
closed during the preview travel; the capsule hatches retain separate controls.

Enable **Animate service equipment** to retain the hangar's independent
[appliance rigs](../../../props/invisible-hand/hangar-equipment/README.md#live-rig)
at their rotated ship mounts. The direct API requires the inspection argument:
`buildInvisibleHandLayout(0, { equipmentMotion: true }, true)`. Plain
environment builds keep their static budget. The reference Near preset,
with service lighting bound, used 905 worker draws with static appliances
and 1,057 with motion; no extra triangles. The host owns collision refits.
