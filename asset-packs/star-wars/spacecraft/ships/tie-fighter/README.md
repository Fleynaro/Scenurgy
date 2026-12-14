# Imperial TIE Fighter · TIE/ln

[Ships](../README.md) · [All 46 controls, ranges, ports and frame conventions](../../shared/tie/README.md) · [Interceptor](../tie-interceptor/README.md)

![TIE/ln in orbit, front quarter](tie-ln.jpg)

**Pilot eye → Near** exposes [four independent cockpit geometry tiers](../../shared/tie/README.md#pilot-station-geometry), from Eco fittings to a raised Ultra instrument panel. The material selector remains independent.

In **Models → Star Wars → Imperial TIE Fighter**, select **Imperial patrol**
and **Scene view**. The hexagons are two-sided six-sector collectors with
metal frames, foil conductors, paired radial braces and stepped hubs. The
[panel builder](arrays.ts) recomputes all six corners from chord, height,
spacing and taper. Taper represents the ratio between the upper/lower
flat edges and the full chord, not a preset name. Hubs and pylons
reference the same centre as the [pilot capsule](../../shared/tie/pod.ts).

**Deck arrival** leaves the lower rails at Y = 0 and exposes two support
contacts; there are no invented wheels. Raise **Hatch rotation** above 90°
with **Fitted interior** on to expose the boarding port. **Boarding**
looks down through the opening onto the actual seat. These are static
configurations, not a flight or boarding animation.

| Parked, open lid         | Through the boarding throat         |
| ------------------------ | ----------------------------------- |
| ![Deck](tie-ln-deck.jpg) | ![Dorsal opening](tie-ln-entry.jpg) |

**Pilot eye** sits at the eye socket facing +Z. **Seat inspection** looks
aft from inside the glazing. The rear bulkhead is opaque. **Night watch**
changes the cockpit lamps, and **Depot refit** changes panel geometry and
surface finishes independently. All seven recipes remain editable.

| Pilot eye                                              | Backrest, side stirrups and controls |
| ------------------------------------------------------ | ------------------------------------ |
| ![Only forward panes transmit light](tie-ln-pilot.jpg) | ![Fitted seat](tie-ln-seat.jpg)      |

![Aft service recess, segmented metal collar and paired lamps, no rear window](tie-ln-stern.jpg)

## Geometry and visual review

Actual Models captures in Chromium/Babylon, 1280 × 720. Exterior preset 0
with the same native orbit frame. Compare [Standard](tie-ln-standard.jpg)
to the HD image above: HD does not add ship triangles. The aperture,
radial frame and both braces survive at a distance. The seat and inner
skin disappear at Far. The exposed opposite side appears lighter through
the remaining front glazing at Far; use Near for cockpit inspection.

| HD geometry           | Vertices | Triangles | Geometry bytes | Geometry draws | With stage |
| --------------------- | -------: | --------: | -------------: | -------------: | ---------: |
| [Near](tie-ln.jpg)    |   40,168 |    18,644 |      1,075,896 |             13 |         14 |
| [Mid](tie-ln-mid.jpg) |   18,632 |     8,532 |        498,360 |             12 |         13 |
| [Far](tie-ln-far.jpg) |    4,952 |     2,224 |        132,192 |              9 |         10 |

Run from the repository root with a new destination. The [plan](review.json)
uses zero-based presets. The [SDK tests](../../../../../tests/integration/assets/tie-fighter.test.ts)
probe actual triangles, enforce budgets and check all three LODs,
including combinations outside the presets. Not a mobile benchmark.

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs review-tie-ln asset-packs/star-wars/spacecraft/ships/tie-fighter/review.json
npx vitest run tests/integration/assets/tie-fighter.test.ts
```
