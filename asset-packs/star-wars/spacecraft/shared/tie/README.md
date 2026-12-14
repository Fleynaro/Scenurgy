# TIE family: shared pressure pod and attachment frame

[Spacecraft](../../README.md) · [TIE/ln Fighter](../../ships/tie-fighter/README.md) · [TIE/IN Interceptor](../../ships/tie-interceptor/README.md) · [TIE/sa Bomber](../../ships/tie-bomber/README.md)

The three designs provide different collectors and contact surfaces to a
[common kit](construction.ts). The pressure hull, hatch, nine **forward**
panes, padded pilot seat, two console banks, yoke and side stirrups are
built once in [pod.ts](pod.ts) and [cabin.ts](cabin.ts). The pilot looks
along +Z. Nothing on the back or the roof is a viewing window. The rear
plate is opaque; the two small red elements beside it are separate emitters.

![Flight controls, ambient practicals and forward glazing](../../ships/tie-fighter/tie-ln-pilot.jpg)

## Construction and use

The origin is directly below the ball at deck height. +X points to
starboard, +Y up. All lengths are metres. Six radial cube charts meet at
shared spherical seams. The front and dorsal charts begin **at** their
respective clear apertures. The inner radius is adjusted at the tightest
port/radius combination so that even the first chart ring has positive width.
The stationary door, its detailing and its proxy are all rotated about the
same tangent. The entry is a real hole, not a cockpit picture or an alpha mask.

```ts
import { buildTiePod } from "@scenurgy/star-wars-pack/spacecraft/tie-pod";
import { buildTieFighter } from "@scenurgy/star-wars-pack/spacecraft/tie-fighter";

const pod = await buildTiePod(0, { opening: 104, hatch: 0.95 });
const fighter = await buildTieFighter(0, { parked: true, opening: 104, hatch: 0.95 });
// pod.anchors.seat and fighter.anchors.seat share the same deck datum.
```

These are independent SDK assemblies for Models and composition. The
standalone pod does not instantiate collectors or their landing contacts.
Use the whole-ship builder **instead of**, not on top of, its pod.
The package exposes a detached inspection manifest and preset-independent
provider linker. They validate recipes, resource limits and geometry
without editing the authenticated World installation or historical saves.

- **entry** faces upwards through the hatch only when the lid is at least
  90° open and the seat is installed. The throat centre remains available
  as `anchors.mouth` even while sealed. A deck platform or boarding ladder
  outside this envelope is up to the host.
- **pilot**, **sight**, **leftHand**, **rightHand** are the cushion top centre,
  seated eye and grip centres. They are relative to their owning parts in
  the recipe, absolute within the asset in `anchors`. Disable `interior` to
  omit the seat, instruments, lights, boarding capability and pilot contacts.
- **foot0**, **foot1** locate real edges at Y=0 only when `parked` is set.
  They are static contacts, not a landing manoeuvre. Motion, IK, character
  boarding and collision simulation are not supplied by these builders.
- Each optical range maps to one semantic occurrence and one physical stock;
  e.g. `pod → window → window.pane0`, `well → chair → chair.head`.
  Perimeter proxies and a hinged lid approximate static collisions. Use
  indexed geometry for optical queries, not the conservative proxies.

## Appearance and detail

Rails and tapered braces are ruled faces. Fine conductors are strips
in local metres, not painted shadows. Separate PBR responses for panels,
worn paint, metal, glazing, padded vinyl and practicals preserve material
identity under a moving light. Only the LED and lamp surfaces emit. Two
short-range sources assist the three cabin inspection views; they are
disabled on the hull view to prevent light leaking through the shell.
Nothing in the sky or on the deck is part of the ship mesh.

`view` chooses **hull**, **pilot**, **seat** or **hatch**. If the cabin is
omitted, pilot and seat views revert to that design's exterior frame.
`lod` is **near** (0), **mid** (1) or **far** (2). At mid detail, thin
conductors, fasteners and individual small controls are suppressed. Far
omits the inner liner and cockpit surfaces; the physical recipe, eye
and seat ports remain stable. Only the requested geometry level is emitted.
The independent Models **HD** control changes sampling, not geometry.

## Pilot-station geometry

In **Models**, choose **Pilot eye**, keep the distance at **Near**, then
change **Geometry** (not the material tier). The [comparison](./flight-deck-review.json)
holds the TIE/ln eye, focal length and HD material settings fixed. Only the
geometry tier changes between the captures.

| Standard geometry                                       | Ultra geometry                                    |
| ------------------------------------------------------- | ------------------------------------------------- |
| ![TIE/ln station, Standard](./tie-station-standard.jpg) | ![TIE/ln station, Ultra](./tie-station-ultra.jpg) |

- **Eco** reduces radial samples in the yoke and practicals and replaces
  small box lenses with flush apertures. **Standard** keeps the existing
  buffers. Neither allocates a detailed dial.
- **High** and **Ultra** fit the existing sloping console faces with
  [recessed instruments](../instrument-face.ts), separately driven light
  and signal finishes, pressed rocker keys, raised grip stops and a stepped
  collar. The front cross ties run around the [paired register banks](./pilot-trim.ts)
  instead of through them. Ultra resolves finer graduations, segmented
  windows, formed edges and a rounder handwheel. The readings are decorative;
  they are not telemetry. The live dorsal hatch retains its own mechanism.
- **Mid**, **Far** and unfitted (`interior=false`) cuts do not build the
  extra fittings. The budget never selects a material, adds a new draw per
  switch, or changes the sealed part tree, pilot eye, hands or contacts.
  The third argument of `buildTiePod`, `buildTieFighter`, `buildTieInterceptor`
  and `buildTieBomber` accepts the same optional lowercase tier, e.g.
  `await buildTiePod(0, { opening: 104 }, "ultra")`.

Measured Near triangles at factory dimensions. The last column is a separate
stress build with all count controls at maximum. Even the twin hull fits the
original **29,000** triangle ceiling; these figures are not a mobile FPS claim.

| Craft  |    Eco | Standard |   High |  Ultra | Ultra, max counts |
| ------ | -----: | -------: | -----: | -----: | ----------------: |
| TIE/ln | 17,740 |   18,644 | 18,986 | 19,804 |            21,908 |
| TIE/IN | 19,756 |   20,660 | 21,002 | 21,820 |            23,316 |
| TIE/sa | 23,460 |   24,364 | 24,706 | 25,524 |            28,856 |

Reproduce the [card, slot, aperture and hatch checks](../../../../../tests/integration/assets/tie-geometry-quality.test.ts)
and the matched Babylon views, using a new output directory:

```sh
node_modules/.bin/vitest run tests/integration/assets/tie*.test.ts --minWorkers=1 --maxWorkers=1 --testTimeout=20000
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1440 node tools/provider-fixtures/asset-review.mjs /tmp/tie-pilot-review asset-packs/star-wars/spacecraft/shared/tie/flight-deck-review.json
```

## Parameter reference

The table describes the [Fighter](parameters.ts) and [Interceptor](../../ships/tie-interceptor/parameters.ts)
contracts. Ranges are inclusive. Slash-separated domains denote Fighter
then Interceptor; — means not applicable. Paint is packed 24-bit sRGB.
A preset is an editable assignment, never a switch in the generator.

### Solar arrays

| Key        | Meaning                                       | Domain            | TIE/ln | TIE/IN |
| ---------- | --------------------------------------------- | ----------------- | ------ | ------ |
| `height`   | Overall height                                | 4–10m / 4.7–6.35m | 8.4    | 5.38   |
| `span`     | Array centre spacing                          | 5–8.4m / 6.7–8.4m | 6.35   | 7.52   |
| `chord`    | Full chord                                    | 4.5–8m / 6.1–8m   | 6.35   | 7.65   |
| `taper`    | Tip chord / centre chord / Chord ahead of hub | 42–83% / 59–77%   | 64     | 71     |
| `gauge`    | Rail thickness                                | 0.08–0.18m        | 0.12   | 0.13   |
| `rim`      | Border inset                                  | 0.09–0.21m        | 0.14   | 0.16   |
| `spoke`    | Radial brace width                            | 0.07–0.18m        | 0.11   | 0.11   |
| `channels` | Conductors per sector                         | 0–36              | 20     | 31     |
| `hub`      | Hub radius                                    | 0.41–0.75m        | 0.56   | 0.54   |
| `lugs`     | Hub shoes                                     | 6–18              | 12     | 12     |
| `spar`     | Spar radius                                   | 0.17–0.3m         | 0.24   | 0.24   |
| `flare`    | Pylon root height                             | 0.9–1.38m         | 1.16   | 1.16   |
| `parked`   | Deck runners                                  | off, on           | false  | false  |

### Pressure shell

| Key           | Meaning              | Domain       | TIE/ln | TIE/IN |
| ------------- | -------------------- | ------------ | ------ | ------ |
| `radius`      | Pod radius           | 1.14–1.34m   | 1.19   | 1.19   |
| `port`        | Viewport radius      | 0.61–0.77m   | 0.72   | 0.72   |
| `centre`      | Centre pane radius   | 0.2–0.35m    | 0.29   | 0.29   |
| `strut`       | Mullion width        | 0.024–0.054m | 0.035  | 0.035  |
| `hatch`       | Hatch clear diameter | 0.78–1.04m   | 0.88   | 0.88   |
| `opening`     | Hatch rotation       | 0–110°       | 0      | 0      |
| `panelCount`  | Hull divisions       | 6–18         | 12     | 12     |
| `hatchGrille` | Hatch vents          | off, on      | true   | true   |

### Cockpit

| Key          | Meaning                 | Domain      | TIE/ln | TIE/IN |
| ------------ | ----------------------- | ----------- | ------ | ------ |
| `interior`   | Fitted interior         | off, on     | true   | true   |
| `seatWidth`  | Cushion width           | 0.42–0.54m  | 0.48   | 0.48   |
| `seatDepth`  | Cushion depth           | 0.4–0.5m    | 0.45   | 0.45   |
| `seatHeight` | Seat top above deck     | 0.39–0.5m   | 0.44   | 0.44   |
| `slide`      | Seat travel             | -0.06–0.06m | 0      | 0      |
| `padding`    | Backrest ribs           | 3–10        | 6      | 6      |
| `yokeReach`  | Column offset           | 0.34–0.47m  | 0.39   | 0.39   |
| `gripSpan`   | Grip spacing            | 0.38–0.52m  | 0.45   | 0.45   |
| `console`    | Instrument shelf height | 0.51–0.62m  | 0.57   | 0.57   |
| `keys`       | Controls per bank       | 4–12        | 8      | 8      |
| `steps`      | Boarding stirrups       | off, on     | true   | true   |

### Finishes

| Key          | Meaning           | Domain | TIE/ln  | TIE/IN  |
| ------------ | ----------------- | ------ | ------- | ------- |
| `hullColor`  | Pod paint         | RGB    | #b2b7bd | #8b99b0 |
| `edgeColor`  | Rails and collars | RGB    | #9199a6 | #687891 |
| `panelColor` | Collector cells   | RGB    | #171920 | #1a2130 |
| `glassColor` | Smoked glass      | RGB    | #182431 | #182431 |
| `metalColor` | Pylon metal       | RGB    | #666d78 | #666d78 |
| `wallColor`  | Interior panels   | RGB    | #3a404a | #3a404a |
| `seatColor`  | Seat vinyl        | RGB    | #202329 | #202329 |
| `opacity`    | Window opacity    | 4–88%  | 42      | 42      |
| `wear`       | Paint wear        | 0–100% | 18      | 18      |
| `gloss`      | Lacquer gloss     | 0–100% | 43      | 43      |

### Practicals

| Key           | Meaning              | Domain | TIE/ln  | TIE/IN  |
| ------------- | -------------------- | ------ | ------- | ------- |
| `signalColor` | Instrument LEDs      | RGB    | #ff2741 | #ff2741 |
| `lampColor`   | Work lights          | RGB    | #d7f3ff | #d7f3ff |
| `signal`      | Instrument intensity | 0–100% | 68      | 68      |
| `lamp`        | Cabin illumination   | 0–100% | 48      | 48      |

### Fold and sweep

| Key        | Meaning                  | Domain     | TIE/ln | TIE/IN |
| ---------- | ------------------------ | ---------- | ------ | ------ |
| `notch`    | Opening height           | 1.35–2.15m | —      | 1.84   |
| `cant`     | Inward fold              | 12–40°     | —      | 31     |
| `shoulder` | Forward end of waist     | 0.58–1.13m | —      | 0.78   |
| `rake`     | Tip chord forward extent | 0.22–1.22m | —      | 0.61   |

### Runtime dorsal hatch

Gallery **Interactions → Dorsal hatch** adjusts the already-built Fighter,
Interceptor, Bomber, or standalone pilot module. The recipe's **Hatch
rotation** sets the starting pose; live control is normalized from 0 to 1 over
the same 0–110° travel, with a full stroke taking 90 fixed ticks (1.5 seconds).
Only actual hatch-leaf ranges are driven: the pressure rim, hinge barrel, front
glass and stationary hull do not move. Near has vents when requested; Mid
retains the cap, plate, seal and latch; Far still has a genuine moving leaf.
The preview does not regenerate geometry each frame or change authoring
parameters. Static World collision and its boarding anchors still describe the
built pose; this Gallery control does not imply live boarding in World.

A sibling assembly can map the reusable control using `mountTieHatch` alongside
the corresponding range-owner remapping. Supply an occurrence path (for example
`["port"]`), and a rigid transformation in the assembly frame. Hinge points
are transformed as positions, the axis as a direction. Two copies of the same
cockpit can then take separate `dorsal-hatch` commands.

Reproduce the geometry and fixed-tick checks with:

```sh
npx vitest run tests/integration/assets/tie-runtime-hatch.test.ts
```
