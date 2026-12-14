# TIE Interceptor · TIE/IN

[Ships](../README.md) · [All 50 controls, ranges, ports and frame conventions](../../shared/tie/README.md) · [TIE Fighter](../tie-fighter/README.md)

![TIE Interceptor, folded arrays and open forward notch](tie-in.jpg)

**Pilot eye → Near** exposes [four independent cockpit geometry tiers](../../shared/tie/README.md#pilot-station-geometry), from Eco fittings to a raised Ultra instrument panel. The material selector remains independent.

In **Models → Star Wars → TIE Interceptor**, start with **Imperial
interceptor**. This is a separate [airframe](index.ts), not a paint
variant. Each side has a waist at hub height and two canted wings.
Each wing joins a quadrilateral rear foil to a triangular forward tip.
The silhouette and the **empty** forward slot are real in all three
representations. The [array module](arrays.ts) derives each rail from
shared seam points and mitres corner trim inside the panel. Lower edges
account for foil thickness before computing actual parked contacts.

- **Opening height** controls the notch. **Inward fold** sets how far the
  upper and lower panels turn towards the ball.
- **Chord ahead of hub** moves the tip station as a percentage of the full
  chord. **Forward end of waist** moves the root of the opening; **Tip
  chord forward extent** moves the inner corner of the outer edge.
- **Wide patrol** is a starting point for experimenting with these five
  controls and the span. **Deck inspection** fits rails and lifts the
  opaque cap. **Open canopy** looks down through the boarding aperture.
- **Pilot eye** uses the same [cockpit](../../shared/tie/cabin.ts) and
  seated point as the TIE/ln, relative to the height of the fuselage.
  No rear window, duplicated cockpit or ship-specific actor is needed.

| Side notch                       | Parked, access open                 |
| -------------------------------- | ----------------------------------- |
| ![Side profile](tie-in-side.jpg) | ![Deck clearances](tie-in-deck.jpg) |

![Pilot at the divided forward viewport](tie-in-pilot.jpg)

## Geometry and visual review

Actual Models captures in Chromium/Babylon, 1280 × 720. Same orbital
frame and exterior preset 0. Compare [Standard](tie-in-standard.jpg)
with HD above. Geometry, support coordinates and aperture occupancy
are independent of HD. At distance, narrow conductors disappear first,
then the fitted interior, leaving the folded silhouette and notch.

| HD geometry           | Vertices | Triangles | Geometry bytes | Geometry draws | With stage |
| --------------------- | -------: | --------: | -------------: | -------------: | ---------: |
| [Near](tie-in.jpg)    |   44,520 |    20,660 |      1,192,440 |             13 |         14 |
| [Mid](tie-in-mid.jpg) |   19,792 |     9,076 |        529,464 |             12 |         13 |
| [Far](tie-in-far.jpg) |    5,024 |     2,256 |        134,112 |              9 |         10 |

Run from the repository root using a new destination and the [view plan](review.json).
[SDK tests](../../../../../tests/integration/assets/tie-fighter.test.ts)
probe the opening, hatch, landing edges, shared cabin and physical controls
across all three LODs. This is a static, composable inspection model,
not a flight system, mobile benchmark or installed World edition.

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs review-tie-in asset-packs/star-wars/spacecraft/ships/tie-interceptor/review.json
npx vitest run tests/integration/assets/tie-fighter.test.ts
```
