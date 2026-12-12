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
