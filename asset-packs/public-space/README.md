# Public Space

[Asset packs](../README.md) · [Requirements](AGENTS.md) · [Workshop](workshop/README.md) · [Public API](index.ts) · [Models](gallery.ts) · [Fixture matrix](../../tests/integration/assets/public-space.test.ts)

Eight independent civic landmarks, play structures and court fixtures. Each invocation returns one measured object. The [Models checks](../../tests/integration/assets/public-space-interactions.test.ts) exercise post-build clock hands, individual swing seats, a coupled fountain distributor and actual powered inlays. These local controls never alter the static Site editions. A swing with multiple seats shares one beam; a goal includes its own return and cords. There is no park, plaza, street or court layout, automatic scatter, character animation or internal placement solver here. Streetscape still owns shelters, seats and curb furniture; Routes owns connections and paths.

| Builder                                      | Controls excluding LOD | Editable presets | Default near / mid / far triangles |
| -------------------------------------------- | ---------------------: | ---------------: | ---------------------------------: |
| [Tiered fountain](fountain/README.md)        |                     27 |                4 |                11328 / 7408 / 4272 |
| [Plinth and spire](memorial/README.md)       |                     27 |                4 |                    752 / 416 / 176 |
| [Open pergola](pergola/README.md)            |                     23 |                4 |                 5616 / 3744 / 1424 |
| [Street clock](street-clock/README.md)       |                     25 |                4 |                 8000 / 2240 / 1080 |
| [Suspended swing](swing/README.md)           |                     23 |                4 |                  1984 / 1320 / 712 |
| [Climbing frame](climbing-frame/README.md)   |                     20 |                4 |                12864 / 8040 / 3624 |
| [Sports goal](sports-goal/README.md)         |                     23 |                4 |                  5280 / 2248 / 456 |
| [Basketball hoop](basketball-hoop/README.md) |                     28 |                4 |                  5584 / 3776 / 464 |

## Using and checking the pack

Install `publicSpace.current` from `@scenurgy/public-space-pack` for schema 1, edition 1.0.0. The editor auto-discovers `gallery.ts`. Each card calls the same provider as the linked operation, not a preview-only approximation. Choose **Public Space** in Models. All examples in the linked leaf READMEs show native Models captures, not concept images.

Run `npm exec vitest run tests/integration/assets/public-space.test.ts` from the root. The focused matrix covers all 32 presets at three requested levels, held-out combinations, opposite alternating limits, invalid controls, replay tampering, low leases, cancellation, deterministic geometry, aperture picks and structural seating. The default visual review uses near perspective, front, rear, both sides, and matching mid/far perspective. Captures used local Chromium software rendering. These checks do not establish device frame budgets, contact safety, live play, NPC perception, collision engine cooking or World publication.

## World Composer stock

The [Standard Site link](site-stock.ts) installs all eight existing native families as independently placed, level-ground stock. An abstract `civic-fixtures:RecreationFixture` can choose a swing, climbing frame, field goal or basketball post subject to the requested parcel and context. Fountains expose static visible water, not a water-service or animation claim, and all clear spans and floor contacts come from the indexed fixtures.

See the [native Site placement matrix](../../tests/integration/assets/site-native-fixtures.test.ts) for scoped keyed builds, cold readback and negative contact checks.

### Optional ball-target composition

The [separate Civic Site 1.2 declaration](site-stock.ts) lets an authored
placement require `civic-fixtures:BallTarget` without naming a builder.
A wider field goal and a narrower hoop supply it; the swing and climbing
frame do not. A request can also narrow a recreation role with
`civic-fixtures:use.BallTarget`. Floor/ground grade, supporting placement
and footprint fit are ordinary Site checks. Independent local period,
richness and hue select material, markings, protective padding and net
construction without a court- or era-name switch.

The [mixed native check](../../tests/integration/assets/site-ball-targets.test.ts)
composes a building, seating and actual street with two geographic palettes.
It measures the target in both detail streams, verifies the open rim and
its solid edge in native Havok, and rejects a forced goal in a one-station
5 m parcel. Both older Civic catalogues keep their exact definitions. The
[Plaza target draft](../../apps/client/player/examples/plaza-target.json)
opens this exact optional edition through **Custom presets**. It is not
activated in Standard or the menu and does not create a playable
court, ball collision rules, scoring, automated placement on a signed city
page, or device performance evidence.
