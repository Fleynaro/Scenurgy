# Jedi Temple · connecting passages

[Temple modules](../README.md) · [Levels seam](../../../../levels/plan/connection.ts) · [Star Wars conventions](../../../AGENTS.md) · [Construction tests](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/unit/jedi-temple-corridors.test.ts)

These are four **independent** builders, not a route. Names describe the supplied views, not official names for the individual corridors. The [construction algorithm](card.ts) is shared: a registered edition supplies measurements, not a style selector. Edit any of its 49 visible controls without changing the other modules.

| Reference  | Builder and renders                                | Default                                                |
| ---------- | -------------------------------------------------- | ------------------------------------------------------ |
| corridor-1 | [Window Gallery](window-gallery/README.md)         | High windows, rosette vault, broad final stair         |
| corridor-2 | [Processional Stair](processional-stair/README.md) | Three short flights with real intermediate landings    |
| corridor-3 | [Gilded Arcade](gilded-arcade/README.md)           | Turning bay, slatted soffit, closed axial doors        |
| corridor-4 | [Lantern Passage](lantern-passage/README.md)       | Side branch, recessed door, solid end wall with sconce |

## Interface and seams

```ts
import { windowGallery } from "@scenurgy/star-wars-pack/levels/jedi-temple/corridors";

const passage = await windowGallery.build(1, {
  bays: 4,
  left: true,
  steps: 6,
  carpet: 0.45,
  window: 0.55,
});
const { sockets, ports, contact, construction, complete } = passage;
```

Use the native Levels `sockets` for alignment and the matching SDK `ports` for binding. A `square` profile clears 2.4 × 2.8 m. Coordinates are right-handed metres, +Y up, yaw from +X toward +Z. The primary mouth is (0,0,0) facing −Z. The terminal mouth faces +Z at the true upper floor; place a neighbour there rather than scaling the stairs. First-bay branches face −X or +X at half a pitch. Turn a module around to descend. No automatic neighbour generation, pathfinding or World publication.

[Planning](plan.ts) inserts a stair only after a horizontal bay. If `steps` is positive the final pair of landings has a flight, or every gap when `repeated` is true. Total run is bays × pitch + total risers × tread. Rise is total risers × riser. [Paving](passage.ts) replaces the floor under the carpet with coplanar inlay; the stairs have distinct faces and treads, not a ramp collider. The parapet is omitted at zero. [Walls](walls.ts) partition arched glass and spandrels rather than hiding opaque planes behind glass. Openings replace whole panels. A solid `blindEnd` takes precedence over `endDoor`; neither furnishes an open socket. `sideDoor` dresses the last −X panel. All leaves are static. End piers are reduced locally to fit beside a narrow reveal without trapping the player.

## Optical and physical contracts

[Facets and frames](stock.ts) use a sizing pass, then a second pass over identical primitives. One draw per finish contains exact index ranges for repeated individually named parts, e.g. `bay1.west.window.pane`, `bay2.east.b.lens` or `bay1.flight.step3`. The [worker vocabulary](identity.ts) separates type, substance and appearance. Transparent windows have transmission 1 − opacity; their panes still arrest contact. [Materials](stone.ts) carry intrinsic PBR properties only. Sconce tint and gain change the diffuser itself, not the facing stone, back of the wall or paving. Lighting those surfaces is the host scene's job. The hidden legacy field `wash` (0–1 in .01 steps) is still validated for saved settings but has no effect at any tier. Mineral grain is seeded; rosette charts are procedural, never copied from the images. No sky or neighbouring space is baked into the glass.

[Construction](build.ts) returns the complete surface batches, static collision triangles and SHA-256 mesh binding even for a survey cutaway. The shaft proxy is conservative around the grooves. Thin ornament is not a blocking volume. No support sockets, dynamic doors, fracture or exterior wall thickness are claimed. LOD1 simplifies lamps and capitals, grooves and paving subdivisions. LOD2 drops mineral maps, ceiling slats and inlays but retains windows, branches, every landing and riser. Only the requested tier is built. The per-job guard is 85,000 triangles, 12 MiB of intact render arrays, 10,000 combined part/slot/port records, 13 draws. Contact data is separate (36 bytes per face). Work is linear in emitted triangles plus swatch area. Controls reject unknown keys and off-step or non-finite measurements. No phone performance claim.

## Reproduce

From the repository root with Node 22 and dependencies installed:

```sh
npx vitest run tests/unit/jedi-temple-corridors.test.ts
npm run dev
```

Open Models → Star Wars → Levels and select the named card. The [shared browser fixture](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/browser/jedi-temple.spec.ts) exercises Models exports. For the interior reference sheets the same Models viewer received each card's built meshes in Chromium WebGL2, studio 1, perspective, no rotation, no grid, stage ground hidden (not the asset floor). Capture after two ready draws, 1248 × 702, near/far 0.02/320 m. Each README records eye, target and vertical FOV in radians. Tiles are resampled to 672 × 378. These are development renders, not accepted visual baselines.
