# Coruscant building workshop

[City kit](../README.md) · [pack standards](../../AGENTS.md) · [public API](index.ts).

An exterior-only building family, not a World placement service. The grouped
[recipes](recipes.ts) are complete parameter sets, not switches. A new skyline
passes `Occurrence[]` (stable ID, absolute metres, clockwise yaw in degrees
from +Z, minimum detail index and a complete section) to `buildSkyline` or
uses `buildCityBuilding` for a single profile centred on its bearing surface.
The shared stock compiler batches unrelated buildings while preserving
triangle-range owners. No independent window objects are generated.

## Parameters and limits

[Numeric schema](controls.ts) is authoritative for bounds, steps and defaults.
Width and depth include satellites; height includes lightning conductors.
Radius blends rectangular into round cross-sections. Podium and baseTop set
the rise and departure of the plinth. Waist, taper, setback, tiers and jog set
the shaft and its lateral drift; belt and band control the recessed ledges.
Parapet is the opaque fraction below each bank of glazing. Lock shapes the
underside transition into the roof; posts and postHeight set the count and
rise of the pylons on its rim.
Fins, reach, breadth, alternate, ribs, ribRadius, arch and lug set the number,
width, elevation and return of flanking structures. Crown, lip, curve,
truncation and courses define the roof section; mast, needles and nub control
the tips. Pitch and module are centimetres, stripe chooses sash proportion,
phaseOffset shifts the elevation, face and patina choose intrinsic cladding.
Glazing width and height, occupancy, circuit seed, power limit and trim finish
are independent factory controls. Phase is the outside sky, not a style label.

[Lofts](loft.ts) use nested profile rings. [Structure](structure.ts) resolves
every rise within the remaining length; [batches](batches.ts) keep stable
part and material slots even across changes in LOD. [Stocks](stock.ts) generate
repeatable RGB pigment, with the opaque A8 channel reserved for lamp power.
This is an exterior Models projection only: no rooms, collision, gameplay or
retained World identity.

## Three sections, one workshop

| Vaulted exchange                                      | Radial terraces                                            | Lantern spire after dark                                      |
| ----------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| [![Exchange and its shoulders](vault.jpg)](vault.jpg) | [![Citadel and flanking towers](citadel.jpg)](citadel.jpg) | [![Openings lit by the office circuit](night.jpg)](night.jpg) |

Open `/models.html?model=star-wars%2Fcity-building`. These are native Babylon
Models captures in Chromium at 1280 × 720 with context on and HD selected.
The [shot list](hd-review.json) fixes the cameras and gives the lantern
preset a phase override. Use an empty output path that does not yet exist:

```sh
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1280 node tools/provider-fixtures/asset-review.mjs NEW_DIR asset-packs/star-wars/city/buildings/hd-review.json
npx vitest run tests/integration/assets/coruscant.test.ts
```
