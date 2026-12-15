# IG-227 · Hailfire droid

[Ground vehicles](../README.md) · [Deck fabrication](../../../shared/deck-vehicle/README.md) · [Asset SDK](../../../../../packages/asset-sdk/README.md)

**Models → Star Wars → Vehicles → IG-227.** The four owner-provided views
(the two bronze obliques, frontal view and warm illustration) inform the
outline, proportions and palette. This is a procedural exterior, not a mesh
extraction, rigged actor or licensed dimensional drawing. No source bitmap,
baked light, room, driver, projectile, simulation or independent targeting
system is included. The raised diamond-shaped shoulder panels are inert.

![Bronze open wheels](near.jpg)
![Alternative enamel](dune.jpg)
![Opposing bogie angles](steer.jpg)
![Rear open carriers](back.jpg)

Matched camera: [Mid](mid.jpg) · [Far](far.jpg).

## Entry points and construction

The stateless [Ig227Builder](index.ts) implements GalleryBuilder. The
standalone entry `@scenurgy/star-wars-pack/vehicles/ig-227` exports the
card, `buildIg227(patch, quality, geometryQuality)`, defaults, schema
decoder and per-model semantic vocabulary. The deck wrapper in
[gallery.ts](../../../gallery.ts) selects the shared context. No service,
timer, world state or viewer resource lives in the builder. Rebuilding
allocates fresh geometry and one shared coating tile, transferred to the
viewer; ordinary movement only changes retained transforms.

Authoring convention: +Y up, +Z nose, X between the wheels, origin on the
deck halfway between them. All distances below are nominal metres before
uniform display scaling. A 3.4 m radius is a working art scale, not a
survey claim. [Wheel stock](wheels.ts) sweeps inner and outer **independent
rails** around each empty centre. In the wheel plane,
`(Y,Z)=(R-r cos θ, r sin θ)`. Connected web segments alternate with open
windows. Two relief cheeks, a running strip and a contrasting index mark per
wheel make rotation visible. [Carriers](carrier.ts) consist of separate
fixed links, steering journal, split cheek guards, recessed side bearings
and two parabolic bridges. The guard's two cheeks stay outside the axial
rim slab; only its curved toe crosses that slab beyond the moving surface.
The arch bridges and bearing shafts stay inside the central opening.
[Pod](pod.ts) lofts elliptical lip stations and a rounded crown with
shared analytical normals. The grille blades, orange lens and optional
relief stay distinct. [Forms](forms.ts) writes
axial and planar components into the same two-pass surface writer.

Each drawn component emits its semantic ID, owner and stock while building.
The shared deck stock creates contiguous draw ranges, optical slots, a
ground-plane deck mount and a separate, closed **parked** contact mesh
with open annuli. Its union of proxy volumes is deliberately coarse.
It does not update for live inspection poses; this is not a physics
adapter. Fracture is explicitly disabled. No flight or AutoSim integration.

## Control contract

[Motion](motion.ts) supplies four independent continuous mechanical sliders
and one dimmer. On each side, selecting a wheel drives its roll and
selecting a bow or guide drives the carrier. **Steer** 0 / 50 / 100% is
−limit / straight / +limit, about the vertical line 0.42 m inboard of that
ring. **Roll** 0 to 100% gives one full turn about +X at Y=3.4 m. Reverse
the stroke for the opposite travel. For a given signed travel `s` the
unwrapped angle is `s/(R × scale)` radians. The Models control is bounded
to a turn; it does not integrate vehicle speed. A single rigid hierarchy
composes steering *after* local wheel rotation in bind space. Its guide
never rolls. Eye brightness is independent of the mechanical channels;
its material has no baked spill. The initial level is `glow / 3`.

## Editable recipe

[Ranges and exact step sizes](parameters.ts). Numeric intervals are
inclusive. Unknown fields, NaNs, off-step values and out-of-range
assignments fail admission rather than silently changing the design.

| Key | Range | Default | Meaning |
| --- | --- | --- | --- |
| scale | 0.2–2 | 1 | All lengths, mounts and motion pivots |
| lod | 0 / 1 / 2 | 0 | Near / Mid / Far |
| track | 5.5–6.6 | 5.94 | Centre separation, m |
| depth | 0.44–0.57 | 0.51 | Radial build-up, m |
| band | 0.19–0.29 | 0.24 | Axial band width, m |
| sectors | 12–20, even | 16 | Circumferential sectors per rim |
| ribs | 7–12 | 10 | Tread ridges per sector at Near |
| window | 0.23–0.58 | 0.44 | Open fraction of each web pitch |
| arc | 0.15–0.42 | 0.29 | Bow rise above end seats, m |
| knuckle | 0.28–0.38 | 0.35 | Side journal radius, m |
| steer | 4–12 | 10 | Signed limit in degrees |
| rollTime | 0.6–3.6 | 1.8 | Seconds for one turn |
| breadth / length / dome | 0.86–1.12 / 0.88–1.18 / 0.8–1.22 | 1 | Pod width / depth / cowl height factors |
| vents | 10–24 | 17 | Slats per axial grille (six at Far) |
| eye | 0.09–0.17 | 0.12 | Lens radius, m |
| shoulders | 0 / 1 | 1 | Include paired ornamental raised lozenges |
| seed | 0–65535 | 227 | Integer oxide-field phase |
| shellTint / strutTint / trimTint | RGB24 | BEB39C / 8A837A / B68A61 | Alloy, burnished metal, bow |
| treadTint / jointTint / lightTint | RGB24 | 9A6556 / 473F3D / FF581A | Band and vent lining, joints, eye |
| gloss / wear / variation | 0–1 | 0.33 / 0.54 / 0.46 | Clearcoat, oxide and plate contrast |
| glow | 0–3 | 1 | Installed emissive level |

Four editable starting points: Dust bronze, Dune enamel, Slate patina
and Stripped survey. The construction path never branches on preset names.
[Procedural coatings](finish.ts) tile wrapping value-noise octaves on
bind-space charts. Eco / Standard / HD / Ultra are 64 / 128 / 256 / 512
texels per side, one RGBA tile plus per-vertex UVs; other metals and
elastomers use shared shader stocks. No per-part texture allocation.

## Validation and cost

Nine local unit tests and strict TypeScript passed against the staged
OG-9 baseline. The six frames are 1440 × 810 HD maps and Ultra geometry,
from Babylon 8 / Chromium 134. The focused fixture checked registration
against the actual gallery, then exercised the same Models admission,
articulation and renderer with unrelated cards excluded. Near, Mid and
Far share the same camera and centre casting; coarser rings and cutbacks
in fine fixtures are visible at Far, as expected.

`npx vitest run tests/unit/ig-227.test.ts --minWorkers=1 --maxWorkers=1`
runs [the SDK, mechanism and clearance probes](../../../../../tests/unit/ig-227.test.ts).
[Review plan](frames.json): use
`SCENURGY_REVIEW_SCOPED=1 SCENURGY_REVIEW_WIDTH=1440 node tools/provider-fixtures/asset-review.mjs /tmp/ig227-output asset-packs/star-wars/vehicles/ground/ig-227/frames.json`
from the repository root with a new output directory. The normal fixture
captures the parked configuration. For the live view in Models, set
left/right steer to 100/0%, left/right roll to 42/81%, and the eye to 60%.
For straight orthographic comparisons use 7.78 m vertical span centred on
Y=3.4 in the four cardinal cameras.

Measured for Dust bronze, seed 227, HD maps, Ultra geometry, scale 1.
“Geometry” counts vertex positions, normals and indices. “Models” counts
position, normal, index and surface-map payload after the interaction
partition, including the one shared oxide image. Batches count vehicle
draws only, not the stage, lighting or shadow passes.

| Distance | Triangles | Vertices | Geometry (B) | Models (B) | Parts | Raw → live batches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Near | 30,744 | 64,724 | 1,737,840 | 2,229,912 | 271 | 10 → 30 |
| Mid | 13,792 | 29,204 | 783,648 | 1,130,952 | 271 | 10 → 30 |
| Far | 6,212 | 13,028 | 349,944 | 650,784 | 236 | 8 → 26 |

All three are 6.80 m high by 6.80 m deep. The outer bearing caps span
6.848 m at Near/Mid and 6.746 m at Far, inside the same conservative
parked bound. The static proxy is a separate 852 triangles; its byte hash
is invariant across changes of visual LOD.

The [deck budget](../../../shared/deck-vehicle/fabricate.ts) guards
36,000 triangles and 2,600,000 geometry bytes per generated occurrence.
Material tiles/UVs and post-partition draws are measured separately.
Near uses articulated ridges and individual side insets; Mid combines
the tread, Far removes small fittings and reduces curved sections.
Geometry quality adjusts Near subdivision independently of texture
resolution. The proxy always uses 48 annulus sectors. Cost is linear
in sector count × per-sector samples, plus bounded loft detail and
one tile-generation pass. No mobile GPU or real-time claim.
