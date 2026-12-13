# Jedi Temple · connected interior

## HD inspection

![Processional aisle in the connected Temple, looking through a joined threshold](../hd/jedi-temple-assembly.jpg)

**Jedi Temple · Connected interior** · LOD 1 · 283,568 triangles · 492 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple modules](../README.md) · [Assembly API](index.ts) · [Gallery preset strip](presets.jpg) · [Camera definitions](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tools/provider-fixtures/jedi-temple.ts)

![View from the front, across the blue hall to the Archives, high Council wing and two LAAT/i berths](gallery/temple.jpg)

Open **Models → Star Wars → Levels → Jedi Temple · Connected interior** (`/models.html?model=star-wars%2Fjedi-temple-assembly`). Select a preset and build. The views below use the **assembled** Temple. There are no independently posed rooms, source screenshots or hand-painted connections in this gallery.

## Reading the plan

The annotated layout is the starting point for this arrangement, not a claim about exact canonical dimensions or a Coruscant exterior. In the view above the near edge is +Z, right is +X and up is +Y. The floor plans are real horizontal sections, not flattened copies of modules. The names retain the distinctions in the [module catalogue](../README.md).

| Label on the supplied plan   | What to look for                                                                                                                    |
| ---------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Hall 1 / зал 1               | [Skylight Hall](../halls/skylight/README.md), the large blue upper room with stairs to its rear platform.                           |
| Hall 2 / зал 2               | [Processional Hall](../halls/processional/README.md) directly underneath. Its central crossing is an intermediate deck, not Hall 1. |
| Library / библиотека         | [Jedi Archives](../halls/archives/README.md) with a cyan reading gallery, on the rear left.                                         |
| Hangar / ангар               | [Jedi Temple Hangar](../hangar/README.md) at the rear. Its crew door remains distinct from its oval flight opening.                 |
| Jedi Council / совет джедаев | [High Council Chamber](../towers/council/README.md), high on the right.                                                             |
| Other tower / еще башня      | [Star Map Rotunda](../towers/rotunda/README.md), a descriptive label for the near-left room.                                        |
| Storage / хранилище          | [Archives Stack Hall](../annex/stack-hall/README.md) on the lower level, not the library or an asserted Holocron Vault.             |

![A vertical cut through the two connected halls](gallery/stacked.jpg)

In this vertical cut the camera discards everything nearer than Z=+11 m. The blue upper floor is at 16.2 m. Below it, the Processional Hall has a 6 m crossing over its ground route.

| Ground and bridge, below 10 m                                       | Upper court and rear wings, 15.94 to 23 m                                                        |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| ![Procession, side runs and front chambers](gallery/lower-plan.jpg) | ![Rear cross-gallery branching towards the Archives and the flight deck](gallery/upper-plan.jpg) |

![Rear view with the flight aperture, vault, Council lift shaft and closed roofs](gallery/exterior.jpg)

The intact rear view is a check on the envelope of the joined rooms. This is an interior kit, not a finished exterior façade. The neutral floor belongs to the inspection studio.

## Walking the levels

| Through the entry from the aisle                           | On the intermediate bridge                         |
| ---------------------------------------------------------- | -------------------------------------------------- |
| ![Axial passage under the deck](gallery/hall-entrance.jpg) | ![Upper processional crossing](gallery/bridge.jpg) |

The west stair connects ground and bridge. The east return climbs from bridge to Skylight Hall. These are separate routes; the room's two heights alone would not make an ascent.

| East stair                                                  | Star Map Rotunda                                              |
| ----------------------------------------------------------- | ------------------------------------------------------------- |
| ![Lamps along the runner to Hall 1](gallery/east-stair.jpg) | ![Star projection in the near-left room](gallery/rotunda.jpg) |

![Blue archive shelves along the mezzanine of the rear-left Jedi Archives](gallery/archive-gallery.jpg)

From the rear gallery take the library turn for the reading gallery, continue straight to the hangar or follow the windowed level approach to the [Council lift](../lift/README.md). The lift replaces only the former long upper staircase. The two main side routes, the terrace, the library return and the sunken theatre keep their stairs.

| Lower stop at 18.6 m                                                       | Upper stop at 37.5 m                                                        |
| -------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| ![Lower landing leading into the stationary cabin](gallery/lift-lower.jpg) | ![Closed upper landing leading back to the Council](gallery/lift-upper.jpg) |

**The lift is static.** By default the lower landing opens into one parked car. At the upper landing a pair of solid leaves blocks access to the shaft. Rebuilding with `parkUp: true` reverses those conditions; it does not transport the occupant. The 52 m gallery and 12 m lift span preserve the original Council position and the 18.9 m height difference. The two ends mate to separate walkable spaces, not a continuous path between floors.

The [walking checks](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-walk.test.ts) use two independent starts to test that distinction. From the public entrance a grounded capsule visits the lower route and returns. A second test starts on the Council side. Across both parking options it can enter the docked cabin and encounters a physical obstacle at the empty stop. None of those checks teleports between floors. The earlier staircase remains available as an explicit alternative.

| Through the hangar crew threshold                                               | High Council Chamber, 37.5 m                         |
| ------------------------------------------------------------------------------- | ---------------------------------------------------- |
| ![Parked LAAT/i viewed through the actual doorway](gallery/hangar-approach.jpg) | ![Seen inside the Council ring](gallery/council.jpg) |

![Green banks on the separate lower storage route](gallery/stack.jpg)

## Using the builder

The independent [builder](builder.ts) starts from two hall poses. It fits outward from their actual floor-centred door frames, including quarter turns and intermediate stair landings. The [fitter](fitting.ts) compares opposed directions, equal clear dimensions and profiles, then checks the SDK attachment poses and reserved volumes. A coincident wall texture is not a connection.

```ts
import { buildTempleAssembly } from "@scenurgy/star-wars-pack/levels/jedi-temple/assembly";

const temple = await buildTempleAssembly(1, {
  hallWidth: 42,
  delegates: 9,
  parkUp: false,
  west: false,
  crystal: 0x82eeb9,
});
const { entrance, joins, modules, meshes, contact } = temple;
```

The direct API defaults to an intact mid-detail build. The three Models presets start with the visual roof peel enabled. Use `entrance.socket` to attach another [Levels passage](../../../../levels/plan/connection.ts). The frame sits on the finished floor. Width is 2.4 m and clear height 2.8 m (the rectangular `square` profile); use an adapter for a different profile, not a scaled room.

### Controls

The [field definitions](controls.ts) give exact defaults, ranges and increments. Distances are metres; colours are packed sRGB. The room builders remain available separately for component-level authoring.

| Keys                                      | What changes                                                                                                                   |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `hallDepth`, `hallWidth`, `terrace`       | Shared hall length, upper court width and its far platform rise.                                                               |
| `lights`, `banners`                       | Skylight count and frequency of hanging fabrics. A banner interval of zero omits them.                                         |
| `returnLength`, `stairWidth`              | Side returns and width of the climbing flights.                                                                                |
| `westRiser`, `eastRiser`                  | Height per riser. These control the bridge and upper hall elevations, not just the appearance of the stair treads.             |
| `galleryBays`, `wingLength`               | Rear gallery bay count and length of each link to a side wing.                                                                 |
| `liftRise`, `approachBays`, `parkUp`      | Floor separation, count of 6.5 m window bays and which landing has the stationary car.                                         |
| `councilStairs`                           | Restore the former stair variant instead of the default lift. Earlier complete gallery drafts use this variant.                |
| `towerFlights`, `towerSteps`, `towerRise` | Flights, steps per flight and rise per step for that historical variant only.                                                  |
| `delegates`, `stars`                      | Chairs in the High Council Chamber and projection points in the Star Map Rotunda.                                              |
| `readers`, `stacks`                       | Reading stations in the library and storage bank pairs below.                                                                  |
| `west`, `east`                            | Independent berth occupancy. Both aircraft come from the existing [LAAT/i provider](../../../spacecraft/ships/laat/README.md). |
| `crystal`, `textile`, `lamp`              | Shelf light, stair runner and passage lamp colours.                                                                            |
| `lod`, `cutaway`                          | Visual projection (0, 1 or 2) and diagram view. Pass the LOD first in the direct API.                                          |

Not every combination fits. For example, reducing both side risers to minimum height would overlap the lower roof. An incompatible casting should be rejected, not shifted to a different floor silently.

## Light and detail

![The three editable examples in their Models order](presets.jpg)

From left: **Jedi Temple**, **Evening audience** and **Study wings**. The audience layout widens the upper room, raises the Council and parks the car at its upper stop and leaves one berth occupied. Study wings shortens the lift approach, reduces the courts and the number of Council seats, changes the lighting of the stacks and leaves both berths empty. Each uses the same [composition and editable fields](index.ts).

All pictures here use LOD 1. The uncut reference build has **35 modules and 36 joins**, including the two parked craft inside the hangar module. It issued 665 optical batches, 283,568 triangles and 23,618,496 drawing bytes before roof peel. The survey shows 428 batches and 206,932 triangles; it does not change the contact mesh. These are model counts, not mobile measurements.

## Reproduce the photographs

From the repository root with the locked dependencies and Playwright Chromium installed:

```sh
node tools/provider-fixtures/jedi-temple.mjs temple-review
node tools/provider-fixtures/jedi-temple.mjs temple-sections upper-plan lower-plan
```

Each command requires a **new** output directory with an existing parent. Supplying camera names limits the run. The full command also writes `presets.jpg`, a row of three downsampled captures. It does not change the pack or approve visual baselines. On a headless machine without a working gamepad service, set `SCENURGY_NO_GAMEPADS=1`; Playwright also accepts `PLAYWRIGHT_BROWSERS_PATH`.

The [capture tool](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tools/provider-fixtures/jedi-temple.mjs) runs the [Models Babylon renderer](../../../../../apps/client/gallery/rendering/README.md) in Chromium with a local in-memory bundle. The harness blocks other resource requests. These are 1536 × 864 JPEGs on Chromium 134 / SwiftShader, with the grid and spin disabled. The [camera list](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tools/provider-fixtures/jedi-temple.ts) records each eye and target in metres, vertical field of view in radians, preset, detail level and clipping heights. Named local views transform both eye and target by the occurrence's own pose. Other cameras use the assembly frame. Interior views do not move individual rooms.

The uncut views use the normal optical meshes. A cutaway switches only the builder's inspection output. A horizontal section clips fragments in the viewer; it neither removes a wall from the asset nor opens a traversable path. A frame can show the shape of a doorway but cannot establish collision clearance.
