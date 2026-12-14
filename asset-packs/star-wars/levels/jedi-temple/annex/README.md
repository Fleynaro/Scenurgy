# Jedi Temple · annex modules

[Temple](../README.md) · [Room stock](../halls/kit/README.md) · [WorldGen references](https://github.com/Fleynaro/WorldGen/tree/a17834101dbbf5533b5fd8a75cae2d107bd874bb/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5) · [Movie Battles II annotated map](https://media.moddb.com/images/articles/1/55/54619/auto/1391008630templeview.jpg)

Six independent builders, not a route through the Temple. The supplied views identify the classic Movie Battles II map. The [mapper's revised plan](https://www.moddb.com/mods/movie-battles-ii/news/jedi-temple-and-cloud-city-updates) labels a Beacon room, Briefing room and Laboratory. Those are map labels used for their architectural correspondence, not a claim that every map revision has the same layout or that those are official film locations. The [Jedi Archives](https://www.starwars.com/databank/jocasta-nu) reference names the collection. The additional stacks do not identify the separately restricted Holocron Vault. The two colonnade names are descriptive.

| Source folder | Individual inspector and evidence                                | Function                 |
| ------------- | ---------------------------------------------------------------- | ------------------------ |
| зал хранилище | [Jedi Archives · Stack Hall](stack-hall/README.md)               | `buildStackHall`         |
| комната 1     | [Jedi Temple · Beacon Room](beacon-room/README.md)               | `buildBeaconRoom`        |
| комната 3     | [Jedi Temple · Briefing Room](briefing-room/README.md)           | `buildBriefingRoom`      |
| комната 4     | [Jedi Temple · Laboratory](analysis-room/README.md)              | `buildAnalysisRoom`      |
| коридор 1     | [Jedi Temple · Terminal Colonnade](terminal-colonnade/README.md) | `buildTerminalColonnade` |
| коридор 2     | [Jedi Temple · Blue-Runner Colonnade](blue-colonnade/README.md)  | `buildBlueColonnade`     |

## Native Levels seams

```ts
import {
  buildTerminalColonnade,
  buildBriefingRoom,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/annex";

const elbow = await buildTerminalColonnade(1, {
  turn: -1,
  sidePort: 1,
  returnLength: 17,
  cutaway: false,
});
const theatre = await buildBriefingRoom(0, { rearExit: true, drop: 1.75 });
```

A room is right-handed, +Y up, in metres. The entry is `[0,0,−depth/2]` facing −Z. Every open mouth has a finished floor, a clear rectangular aperture and one native `levels:Passage` SDK attachment, 2.4 × 2.8 m by default. Use the [Levels connection checker](../../../../levels/plan/connection.ts) to match the advertised profile, actual floor datum and outward yaw. Place a neighbour so its outward bearing opposes the host. A change in section needs an adapter. No door is inserted into an advertised void. The four rooms have one entrance by default. An enabled opposite exit in the theatre is on the lower stage. Both corridors default to through passage; a sealed panel is not a passage.

The colonnades share a straight, left or right planner. For `turn = ±1`, let `r = width/2` and `z = depth/2 − width`. A square elbow joins the first leg to a second of length `returnLength`, ending at `[turn × (r + returnLength), 0, z + r]` facing the matching X direction. The floor inlay follows the quarter circle centred on `[turn × r, 0, z]` without overlapping the pavement. The branch control `sidePort` can independently cut a third mouth in the first leg. Short legs cap the number of posts at one pair per 2.05 m, skipping the doorway keepout and omitting kiosks beside passages. The solver must still check external placement conflicts; this is not a pathfinding or layout claim.

## Runtime and verification

The [shared pieces](kit.ts) and [colonnade planner](colonnade.ts) reuse the Temple halls' typed stock, material recipes, surface slots, mounts and per-room verification. Named assemblies are exported for reuse. The package worker already registers the vocabulary. `complete` is the full optical projection, `meshes` the optional cutaway, `contact` an independent, SHA-256-bound static triangle stream. The inspection sky does not alter collisions. Lights are emissive surfaces rather than simulated dynamic lights. No movable doors, autonomous actors, persistent World publication or Temple layout are implied.

The per-room ceilings are 245,000 triangles, 24 MiB resident optical storage, 48 draws and 65,536 records. Byte figures include geometry, UVs and shared texture allocations once, excluding separate contact data (36 bytes per face), sky, and JS overhead. The middle LOD reduces decorative detail. The far LOD also omits mineral textures. Neither may move the portals, mounts or physical surfaces.

Run the [annex checks](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-annex.test.ts) and [native joint probes](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-connections.test.ts):

```sh
npx vitest run tests/integration/assets/jedi-temple-annex.test.ts tests/integration/assets/jedi-temple-connections.test.ts
```

All sheets show actual generated Models geometry in Scenurgy's Babylon viewer (Playwright Chromium 134, software WebGL, 1280 × 720, studio at 1.17, grid and rotation off). Each builder page lists the editable parameters, interior camera and three LOD budgets. Room variants use an interior camera, corridor variations show a roof cutaway. These shots are not mobile frame-time results or source textures.
