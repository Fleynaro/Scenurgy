# Commercial floor planning

[Commercial and public buildings](../README.md) · [Pack requirements](../../AGENTS.md) · [Building layout](../../../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#houses-rooms-stairs-and-furnishing) · [Asset SDK](../../../../packages/asset-sdk/README.md)

[Interior controls](controls.ts) declare the floor layout portion of a commercial recipe. The parent decoder owns validation and the gallery uses the same defaults and limits. This module owns empty spaces, their separations and static vertical circulation. Furnishing, tenants, simulated lifts, evacuation rules and actor navigation belong outside the geometric provider.

## Layout contract

The public entrance faces +Z in a right-handed, Y-up frame measured in metres. The occupied shell encloses a common centred rectangle of at least 22 × 18 m on every floor. The cross aisle at Z = 0 leaves a route to both side portals, even when the stair switches sides. The front approach stays on X = 0. A 220 mm structural slab terminates at each walking elevation. Stairs, shafts and the optional court use the same horizontal stations at every elevation so changes to the perimeter cannot displace a landing.

| Setting                                           | Meaning                                                                                                                                                                                                                          |
| ------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `interior`                                        | Enable detailed occupied construction in Near. Static contact belongs to the prepared recipe.                                                                                                                                    |
| `plan`                                            | `open` clears all room banks, `arcade` keeps a single frontage, `paired` uses both front banks, `suites` adds rear banks and `mixed` reserves a public ground floor below suites. `auto` takes its layout from the building use. |
| `roomsPerWing`, `roomBias`                        | Each occupied bank takes one to three rooms. Negative bias favours the room closest to the cross aisle. Positive bias favours the room closest to the outside end of the bank.                                                   |
| `openingWidth`, `partitionThickness`, `hallWidth` | Finished clear opening, wall stock and clear public aisle in metres. A frame must leave the quoted width usable.                                                                                                                 |
| `stairWidth`, `stairSide`, `stairFinish`          | Width per flight in metres, flank seen from the entrance and exposed tread finish.                                                                                                                                               |
| `elevator`, `atrium`, `atriumSize`                | Optional closed shaft and optional open court through upper floors. Court expansion uses spare common space. A single storey needs no vertical connection.                                                                       |

The [cutaway references](../../../../docs/images/README.md#4-building-shells-rooms-furniture-and-vertical-circulation) guide the relative scale of doors, floors and stairs. The geometry checks must exercise a changing outer shell and an independently obstructed opening. A layout switch may change room count without altering the entry or vertical circulation. The controls alone grant no access or mechanical capability.

## Floor reservations

The [floor planner](plan.ts) receives the smallest common rectangle from [massing](../massing.ts). It runs before facade openings at every detail level. [The shared slab sweep](../../apartments/slab.ts) clips the clockwise deck around the disjoint X intervals of the wells. The caller passes no wall or shaft cuts for a disabled interior. A ground floor keeps its continuous foundation even under an atrium. Upper floor cuts continue vertically to the same stations. Only the court can extend through the roof.

The smallest court is 2.5 m square. At full expansion its half-width is half the common width less 8 m. That reserve covers the guard, a narrow walk, the full switchback, wall stock, the outer aisle and usable room space. A 1.5 m strip behind the court keeps a bypass open. The stair and lift use opposite flanks and face the public crossing. Without a court, they flank the central aisle. The [shared flight formula](../../apartments/interior/README.md) uses eight to fourteen rises per half flight across both building families.

Front banks open onto the central aisle. Rear banks face narrow public lanes outside the shafts. The shortest of three longitudinal chords protects a clear strip across doorways on a sloping facade. A linear bias shifts only the spare frontage, preserving jamb stock for every opening. Each cross wall continues to the real shell and reports its junction to the facade. The solver assumes convexity. Work is proportional to perimeter sides times partition endpoints, bounded here by four banks and three rooms per bank.

Automatic layouts provide two front banks for offices, malls, museums and libraries, one for shops, banks and stations, and four for laboratories. Hotels and civic buildings reserve the street level for reception and have four banks above. Markets, exhibition halls and theatres keep a continuous public floor. Any explicit plan overrides the default. No fixture identity or seed selects the circulation geometry.

Run `npx vitest run tests/unit/commercial-interior.test.ts` for [reservation tests](../../../../tests/unit/commercial-interior.test.ts), including a mirrored, twisting lens, opposite shell winding, a deliberately short room bank, a single storey and a wider hall with a court but no lift.

## Occupied floor construction

[The Near pass](index.ts) appends all floor assemblies to the caller's transient draft. The caller still owns the foundation, floor plate boundaries, tower transforms and roof. The same shaft rectangles drive the occupied geometry and the cuts in horizontal contact. [Closed lift leaves, guide rails, switching flights, posts and handrails](../../apartments/interior/core.ts) retain their shared Buildings identities. Each shaft has its own outer partition next to a public path. A 1.1 m guard lines every upper edge of the court. Its recessed 40 mm infill stands on a 120 mm curb below a 70 mm cap. Exposed glass still blocks walking.

A hallway owns addressable rooms. Each room owns its transverse wall and [framed opening](../../apartments/interior/partitions.ts), including the separate jambs and lintel. A pair of adjacent doors shares one pier. Durable room numbering starts beside the cross aisle, even when the wall sweep runs in the opposite direction. A seed may vary the timber casing of an entire bank. It cannot move the opening. No door leaf closes a room. The only closed leaves lead into the empty lift shaft.

In the [static clearance test](../../../../tests/unit/commercial-interior.test.ts), the 0.6 × 1.8 m walker traverses actual floor contacts with 2.2 m headroom over each tread and landing. The test sweeps the full room opening to 2.1 m, both public approaches to 2.25 m and a circuit around each upper opening. It checks the empty lift shaft and the full court for through-floor obstructions. A 100-building matrix varies shape, twist, stair direction, thickness, floor spacing and occupancy. Separate negative controls insert plugs into the door, flight, court and hoistway, then remove a tread or a whole floor. The probe covers the interior and horizontal contacts. The [site sweep](../../../../tests/unit/commercial-crossings.test.ts) exercises the complete construction after assembly and placement. Run `npx vitest run tests/unit/commercial-crossings.test.ts` to verify the two ends of each stair, public thresholds and three links between unequal twisting towers. It resolves each contact through its parent poses, checks all separating axes against the swept walker prism, and measures the union of support rectangles. A 3 mm rise is allowed for the bridge flashing. Overlapping support strips cannot hide an uncovered gap. Raising a crossing blocks the sweep, while cutting the span to one metre removes support. Exterior terrain beyond the entrance port is outside this test.

### Local measurements and visual inspection

Use the following [decoder](../parameters.ts) assignments with local draft seed 711. Build each of the three floors with a clockwise rectangle from (−11, 9) to (11, −9) in XZ, one storey owner `f0`, `f1` or `f2` per level and the default minimum core. This fixture isolates the upper galleries, switchback, closed landing and room openings.

```json
{
  "width": 22,
  "depth": 18,
  "floors": 3,
  "plan": "suites",
  "atrium": true,
  "atriumSize": 0.5,
  "technology": 0.76,
  "modern": 0.8,
  "glassOpacity": 0.35
}
```

The isolated occupied stock measured 292 boxes, 58 groups, 289 solid contacts and 3,504 triangles in seven [finish batches](../../houses/mesh.ts). Positions, normals and indices together occupied 189,216 bytes. These numbers exclude slabs, semantic descriptors, exterior stock and device allocation. The upper count and variation test guards against accidental stock multiplication. A whole building remains subject to the parent asset budget. There is no promise of admitting the largest combinations of floors, rooms and towers.

For inspection, add the three slab surfaces after the occupied stock. Use a right-handed Babylon scene at 680 × 460 in Chromium WebGL2, vertical field of view 1.14 radians, near plane 0.05 m. Diagnostic StandardMaterial colours use the [commercial palette](../materials.ts), with a hemispheric light towards (0.3, 1, 0.6) at 0.85 and a directional light along (0.5, −1, −0.6) at 0.42. Orthographic views look at (0, 5, 0) from each of the four cardinal directions at 38 m with a 27.2 × 18.4 m frame. The shell and roof are deliberately omitted to expose circulation. Gamepad enumeration was disabled in the headless capture. These views evaluate geometry and leave full PBR, whole-building LOD and device performance to the parent review.

| View           | Eye in tower metres  | Target in tower metres |
| -------------- | -------------------- | ---------------------- |
| Upper approach | (0, 5.5, 7)          | (0, 5.15, −4)          |
| Court edge     | (0, 5.45, 0)         | (4, 4.7, −6)           |
| First flight   | (−4.2, 1.58, 0.4)    | (−4.2, 1.55, −4)       |
| Half landing   | (−5.22, 3.43, −5.24) | (−5.55, 3.85, −2)      |
| Lift           | (6.45, 1.65, 0)      | (5.3, 1.4, −2.8)       |
| Vertical court | (0, 1.65, −5.8)      | (0, 6, 0)              |
| Empty room     | (0, 5.35, 4.05)      | (3.5, 5.04, 3.65)      |
| Overview       | (8, 21, 15)          | (0, 3, 0)              |

The first two rows follow the camera table. The final row looks from +Z, +X, −Z and −X.

![Commercial stair, atrium, lift and room details and four orthographic sides](circulation.jpg)
