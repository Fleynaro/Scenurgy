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
