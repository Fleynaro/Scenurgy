# Invisible Hand · Hangar bulkhead bay

[Main shell and shared parameters](../README.md) · [Control domains](../controls.ts) · [Builder](index.ts)

| Crew connection                                                       | Closed service hatch                                           |
| --------------------------------------------------------------------- | -------------------------------------------------------------- |
| ![Chamfered aperture and blank upper tank mounting plate](portal.jpg) | ![Closed sloping service leaves and exhaust pair](service.jpg) |

In Models open `/models.html?model=star-wars%2Finvisible-hand-main-hangar-wall`. **Crew connection**, **Closed service hatch** and **Tall vault** select editable configurations of `buildMainHangarPart("wall", lod, edits)`. The last one broadens the bay, cuts a pointed doorway and uses four shield wells. The closed service plate has no fictional passage port.

## Babylon HD inspection

![Single hangar wall bay and service opening](../../../review/hand-main-hangar-wall.jpg)

1536 × 864 · [Camera and preset](../../../review.json) · [Lighting, materials and measured costs](../../../review/README.md)

## Fit and controls

- `depth / bays` gives the plate pitch along Z, normally 78 / 7 m. `bayAt` (0–1, default 0.5) selects a real plate by normalized longitudinal position. The two ends map to the first and last plate. `sampleStarboard` (default false) selects the mirrored wall. The cartridge retains its original ship coordinates and opposes the host's `star-wars:main.bay-seat` joint. Its thickness reservation includes the lighted shoulder.
- `height` sets the roof datum and `band` the lower belt as a fraction (default 0.383). `drop` sets the rail datum; the slanted shoulder bridges the remaining height. `outriggers` (1–5) sets strap count. `ventRows` (3–13) sets the exhaust blades. The middle plate can reserve its blank upper face for a tank pair when clear.
- `jamb` and `foot` are pilaster width and inward projection in metres. `covers` requests 0–4 recessed coupler trays where there is room beside a portal. `hatchEvery` (1–5) sets the interval between broad maintenance covers on bays without a door.
- `profile` is a genuine Levels cross-section: square, chamfer, round, arch or vault. `doorWidth` 2–9 m, `doorHeight` 2.3–7 m, `doorShift` ±0.34 pitches, `reveal` 0.18–1.35 m. A mirrored cut follows every landmark of the native section. The cheek runs inward; the edge grows away from the clear width. The plan reserves 1.85 m beyond the shifted opening and checks the lintel below the belt. Invalid layouts fail rather than shrinking the requested passage.
- The [shared finishes](../README.md) control fascia, trim, work lights, amber indicators and deterministic surface wear. A near passage distinguishes its jamb face, seal, metal edge, colored line and each header lamp in separate surface ranges. The body and jamb contact stay fixed when individual elbows, blade edges, fasteners and wash maps simplify.

Default near / mid / far: **630 / 578 / 364 triangles**, 327,556 / 126,028 / 21,048 mesh bytes, 148 contact faces. Same studio and renderer as the parent. Crew eye (−12, 8, 6) looks at (−32, 10, 0). Service eye (−9, 8, −18) looks at (−32, 10, −11). Both use FOV 1.085 radians.
