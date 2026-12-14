# Jedi Temple Hangar

## HD inspection

![Two parked LAAT/i flank the marked centreline under the hangar lamps](../hd/jedi-temple-hangar.jpg)

**Jedi Temple · Hangar** · LOD 0 · 104,932 triangles · 91 draw calls in this view.

[Capture settings](../hd-review.json) · [HD rendering notes](../README.md#hd-inspection)

<!-- End of HD inspection -->

[Temple modules](../README.md) · [Controls](controls.ts) · [Gallery cards](index.ts) · [Integration tests](https://github.com/Fleynaro/Scenurgy/blob/f3a6da568a728ff39ef9c130d2c5a420919aa7a4/tests/integration/assets/jedi-temple-hangar.test.ts)

![The flight opening from outside, with both gunships and the crew door on axis](approach.jpg)

**One room, not a Temple layout.** The axial floor and two parked Republic Attack Gunships (LAAT/i), clipped oval opening, lit tongue and suspended lights follow the three [supplied hangar studies](https://github.com/Fleynaro/WorldGen/tree/main/model_references/star_wars/Jedi%20Temple/%D0%B5%D1%89%D0%B5/%D0%B0%D0%BD%D0%B3%D0%B0%D1%80) (`19-03-07`, `19-03-23`, `19-04-47`). Their viewport says `mb2_Jeditemple_classic`. No game geometry or image pixels are distributed. The user’s images show white untextured airframes. The cream paint, wear, crimson and cobalt liveries come from the pack's **existing** [LAAT/i provider](../../../spacecraft/ships/laat/README.md), not recovered textures.

Lucasfilm's [Voices gallery](https://www.starwars.com/series/clone-wars/voices-episode-gallery) supplies the place name, not this particular layout. Vehicle terminology follows the [Republic Attack Gunship Databank](https://www.starwars.com/databank/Republic-Attack-Gunship) and the [LAAT/i designation](https://www.starwars.com/news/star-wars-san-diego-comic-con-hasbro-panel-2025). The room dimensions, details and equipment names are design estimates, not official measurements.

![Default cast and one-ship copper service variant](presets.jpg)

## Connect and inspect

```ts
import { buildTempleHangar } from "@scenurgy/star-wars-pack/levels/jedi-temple/hangar";

const room = await buildTempleHangar(1, {
  crewOffset: -3.5,
  doorClosed: false,
  east: false,
  livery: "cobalt",
});
const { sockets, ports, construction, complete, contact } = room;
```

The origin is the deck centre; +Y is up. In [plan.ts](plan.ts) the default `levels:Passage` is a square-profile 2.4 × 2.8 m void centred on the floor at `[crewOffset, 0, depth/2]`, facing +Z (Levels yaw π/2 from +X). Pass it to a straight or turning [Levels run](../../../../levels/plan/connection.ts). A different span or grade needs the right adapter. A second service hatch occupies the longer wing. It is closed by default: opening it removes both static leaves and publishes the second real connection. The opaque back wall is physically split around both clearances. Gray behind them is the empty studio, not a door.

![Alternate cast, both unobstructed through entrances](doors.jpg)

The **−Z flight opening** is not a pedestrian socket. The [flight aperture](flight-aperture/README.md) mates at the deck edge; its flight datum is at half rise 0.55 m farther outward. [Pendant cartridges](pendant/README.md) plug into the ceiling. Opposed normals, clock axes, contracts and positions are checked before assembly. [Stackable cases](cargo-case/README.md) use the same construction routine in a shared material batch. [Utility cylinders](../../../props/invisible-hand/hangar-equipment/utility-cylinder/README.md) keep their native aligned mount convention.

[Parking](parking.ts) requests `star-wars:laat-v1` once if any berth is occupied. Each occurrence receives a rigid pose and a namespace, not a new silhouette. Four corners of its actual cabin sole must touch real floor triangles. The source boarding attachment is retained for access, **not** mistaken for a landing mount. Airframes are static in this room. No take-off, controls, game logic or simulation is supplied.

![Provider-generated finish on the parked aircraft](berth.jpg)

## Edit the room

Two examples per card; each is just a set of values. [The field table](controls.ts) gives units, minima, maxima, step and default. Assignments are checked, not silently clipped. The 59 room controls include:

- `width`, `depth`, `height`, `bays`, `rib`, `haunch`, `louvers`: clear shell, bays and the rise of the curved compression shoulders.
- `crewOffset`, `doorWidth`, `doorHeight`, `service`, `doorClosed`: primary clearance and independent auxiliary hatch. Only the latter can be sealed.
- `aisle`, `pad`, `stripe`, `chevrons`, `roundel`: central route, berth paint, approach markings and a split threshold ring on the floor. `crates` and `stack` specify piles per flank and maximum tiers. `canisters` enables two equipment stations.
- `west`, `east`, `berthShift`, `livery`, `doorOpening`, `weathering`, `runningLights`, `seed`: independently parked aircraft, longitudinal station and existing provider controls. `pairs` and `bowl` set ceiling lamp pairs and central boss radius.
- `panels`, `ribTint`, `deck`, `brass`, `lamp`, `pilot`: packed sRGB. `trim` sets polish, `wear` local metal aging, `gain` lamp emission. The linked cartridge pages describe the remaining shape, cargo and scatter controls.
- `lod` is 0/1/2. `cutaway` is a survey only: it removes ceiling, east wall and pendant drawing ranges, not parked aircraft, collision or saved facts.

![Cutaway showing the two separate berths and real aperture](survey.jpg)

## Evidence and cost

[Facets](stock.ts) sizes buffers before emission and resolves every pick range to its stable semantic part, material and optical slot. [Deck chart](lighting.ts) contains only material detail: plate seams and neutral grain. Lamp positions, tint and occupancy do not change any deck texel. The lenses and translucent haze are separate visual surfaces; they are not a substitute for lights in the scene renderer. The nearest two tiers share one 512² or 256² chart per room; far uses an averaged tint. Emissive lenses stay separate from the non-solid, ignored dust shafts. Opaque aircraft batches with identical provider appearances share draws without losing original slot offsets. Transparent batches remain separate.

| Default LOD | Triangles | Drawing bytes | Draws | Parts | Slots |
| ----------- | --------: | ------------: | ----: | ----: | ----: |
| 0           |   104,964 |     7,164,728 |   119 | 1,118 | 1,306 |
| 1           |    53,996 |     3,417,000 |   107 |   898 | 1,086 |
| 2           |    21,760 |     1,256,160 |    89 |   575 |   763 |

![Identical camera, near to far from left to right](lod.jpg)

8,928 query triangles at all three tiers (321,408 bytes). Mesh digests use each local stream; original aircraft box and sphere colliders remain analytic. The CPU triangle query uses fixed tessellation for spheres and ignores decorative laminates. [Assembly](build.ts) limits intact output to 200,000 triangles, 24 MiB of drawing buffers, 260 draws and 24,000 part/slot records. No mobile frame-time, full physics traversal, World publication or complete Temple layout is claimed.

## Reproduce

```sh
npx vitest run tests/integration/assets/jedi-temple-hangar.test.ts tests/integration/assets/jedi-temple-connections.test.ts -t 'Jedi Temple Hangar'
npm run dev
```

Open `/models.html?model=star-wars%2Fjedi-temple-hangar` and generate either preset. Captures here and on the cartridge pages are actual [Babylon createViewer](../../../../../apps/client/gallery/rendering/README.md) output, Chromium 134 / SwiftShader, 1280 × 720, studio 1.4, no grid or rotation. For a matched camera set target, then eye, then draw after shaders are ready. Each row is eye XYZ → target XYZ; vertical FOV in radians.

| Frame                  | Eye             | Target      |  FOV |
| ---------------------- | --------------- | ----------- | ---: |
| Approach               | −1.5, 4.9, −62  | 0, 5.75, 4  |  .66 |
| Default / three LODs   | 3.5, 4.7, −53.5 | 0, 5.1, 7   | .548 |
| Copper service         | −4, 6, −53      | −1, 4, 5    |  .55 |
| Open door pair, copper | 10, 7.6, −2     | 12, 3, 24   | 1.07 |
| Berth                  | −6.4, 5.5, 20   | −12, 3.1, 2 |  .76 |
| Survey, cutaway        | 58, 45, 35      | −4, 0, −2   |  .84 |
