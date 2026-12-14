# Jedi Temple: independent halls

[Temple modules](../README.md) · [Jedi Archives](archives/README.md) · [Skylight Hall](skylight/README.md) · [Processional Hall](processional/README.md) · [Component kit](kit/README.md)

Each entry starts with its own reference folder and ends at its own thresholds. There is no Temple floor plan. The three groups contain **nine editable parameter bundles**, not nine hardcoded floor plans.

## Build and inspect

```ts
import {
  buildJediArchives,
  buildTempleSkylightHall,
  buildTempleProcessionalHall,
  verifyJediHall,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/halls";

const archive = await buildJediArchives(1, { divisions: 7, desks: 2, cutaway: false });
const terrace = await buildTempleSkylightHall(0, { rise: 2.8, stairs: 17, lights: 5 });
const crossing = await buildTempleProcessionalHall(2, { fabrics: 0, rearExit: false });
await verifyJediHall(archive);
```

Each call takes the resident LOD first (0, 1, 2), then a partial object. The explicit LOD wins. Use `archiveProfile`, `skylightProfile` or `processionProfile` for the complete `defaults`, editor `fields` and strict `resolve(edits)` contract. The [gallery cards](index.ts) pass through the same builders. Edits must land on the declared steps. Bad counts, nonexistent switches and incompatible spans fail instead of silently introducing an adapter.

- `socket`: primary Levels opening in right-handed room metres, at **[0, 0, −depth/2]**, yaw **−π/2** (outward along −Z). `sockets` includes raised mouths at their actual Y. Opposite mouths point +Z. Each has a matching SDK attachment on `hall`.
- `construction`: static body, nested part frames, physical seats, typed surface slots, LOD records and collider digest. `contact`: independent flat XYZ triangle stream, SHA-256 bound to the collider. It is invariant across LOD and inspection mode for a given shape.
- `complete`: all optical draws; `meshes`: preview subset. No texture or collision data is generated from a screenshot. `facts` measures the complete room. Glazing and masonry occlusion must be queried against optical surfaces, not collision proxies.
- Match the opposing socket with [native Levels helpers](../../../../levels/plan/connection.ts). Use an adapter for a different section, and a ramp or stair for an elevation change. Room builders do not implicitly add a stair to every high portal or infer a neighbour.

## Shared controls

The [control table](controls.ts) uses `[minimum, maximum, step, default, label, group]`. Each room's linked profile lists its precise colour overrides. Colours are packed sRGB8 integers `0x000000…0xffffff` (step 1). All other dimensions are metres.

| Key                                  | Range and default                                   | Effect                                                                                                             |
| ------------------------------------ | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `portalWidth`, `portalHeight`        | 1.6–3.2 / **2.4**, 2.2–3.2 / **2.8**; step .05      | Actual clear Level profile `square` and the dimensions of every open void                                          |
| `rearExit`                           | true                                                | Enable the opposite end's sockets. False means real backing in **both** physical and rendered geometry.            |
| `wall`, `stone`, `trim`, `floor`     | room RGB                                            | Field masonry, coloured stone, relief, walking stone                                                               |
| `inlay`, `gold`, `fabric`            | room RGB                                            | Inset stone or door leaves, metal leaf, seat upholstery / carpet / hanging cloth                                   |
| `glass`, `opacity`                   | room RGB, .14–.94 / **.47**                         | Pane tint and visible opacity. Its optical slot transmits `1 − opacity`.                                           |
| `softLight`, `coolLight`, `emission` | room RGB, 0–3 / **1.1**, step .05                   | Diffusers, crystal or signal colour, emission gain. Zero disables self-light. These are not dynamic light sources. |
| `polish`, `grain`                    | 0–1 / **.45**, **.28** (Processional .46), step .01 | Finish roughness and vein contrast. Zero grain skips the quarry map.                                               |
| `seed`                               | 0–65535 / **875**                                   | Reproducible mineral pattern, preview sky, archive spine distribution                                              |
| `cutaway`, `nightSky`                | true, true                                          | Hide inspection layers; optionally add a camera-relative background to the gallery only. Neither changes the room. |
| `lod`                                | 0–2 / **0**                                         | Gallery quality, near / middle / far                                                                               |

## Reproduce the evidence

Run `npm run dev`, then use the model addresses in the room pages. The photographs show the actual gallery card models in Scenurgy's Babylon viewer (headless Chromium, software WebGL). For interior shots disable the cutaway, grid and automatic rotation; studio light intensity 1.08, 16:9. Camera coordinates below are eye → target in metres, with vertical field of view in radians. Sheets are ordered left to right. These renders demonstrate appearance, **not** mobile throughput, persistent World publication or autonomous route planning.

```sh
npx vitest run tests/integration/assets/jedi-temple-halls.test.ts tests/integration/assets/jedi-temple-connections.test.ts
```

The [room tests](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-halls.test.ts) probe optical winners on repeated racks, in front of a desk, through the glazing, on the stairs and across both decks. They exercise changed controls and gallery builds, check SDK coverage and contact stability and reject altered collision bytes. The [connection fixture](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-connections.test.ts) tests actual external Levels joints.

Reported bytes include optical positions, normals, indices, UVs and shared atlas pixels once, excluding the camera backdrop, host object overhead and separately retained physics (36 bytes per contact triangle). The shared per-room limits are 245,000 triangles, 24 MiB optical storage, 48 draws and 65,536 construction/range records. These are refusal limits, not frame-rate promises.
