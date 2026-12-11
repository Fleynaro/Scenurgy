# Mixed-scale requests

[Player examples](README.md) · [Director freedom](../../../../docs/GOAL_DRIVEN_GENERATION_PLAN.md)

## Design before implementation

A role quantifies over compatible suppliers. Its multiplicity, appearance, spatial predicates and activated uses must compose independently. A named landscape feature has measurable coverage in the terrain witness. A relation to that name must be measured against that coverage, even if other water or cover is closer. Replacing an example or a seed should never require changing the solver.

| Request                            | Authored details                                                                         | Choices left to generation                      |
| ---------------------------------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------- |
| [Two roofs](roofs.json)            | Exactly two houses in an otherwise open field                                            | Both sites and orientations                     |
| [Beside the current](current.json) | Woodland, a river, an open glade, one house on the bank                                  | All footprints and the stream course            |
| [Sheltered cove](cove.json)        | A boat on one lake, several shelters on its shore                                        | Number, suppliers, water and approach           |
| [Orchard court](orchard.json)      | Planted enclosure with a named well, a target density of trees and a reserved strip      | Number from gross parcel area, individual sites |
| [The last lantern](lanterns.json)  | Illumination along a generated watercourse and one contrasting light at a fixed location | Count and other finishes                        |
| [Field school](school.json)        | Several work positions in a clearing with one store at a fixed point                     | Useful interfaces and their dependencies        |
| [Rock garden](garden.json)         | A dry patch of exposed stone, nearby resting places, a separate grove                    | Patch outlines and places                       |
| [Market day](market.json)          | Trading uses around a pinned water source in a wooded village                            | Sellers' equipment and access                   |
| [Ridge district](ridge.json)       | A scoped density of multi-storey residences and a distinct taller landmark               | Occupancy within a parcel and orientations      |
| [A forest port](port.json)         | A river, a lake, a small fleet, two shoreside services and an inland meeting point       | Landscape, contact, helpers and routes          |

Hold out unrelated recombinations before tuning. Move or rename a pinned amenity. Swap a service with a concrete supplier. Change the domain size while keeping the density. Constrain a role to the second of two same-kind features and tamper with the recorded coverage. Force a range to shrink under a geometric obstruction. Request a dry role wholly inside water, contradictory counts, an impossible region and a missing feature. Check independent final cells and identities through the public gateway, with zero writes on refusal.

## What if the request changes?

In [Orchard court](orchard.json), a specific tree at [6,9] consumes one slot. The density applies to 17 × 17 cells at 4 m per cell, or 0.4624 ha. The interval of 60–85 trees per hectare gives 28–39 trees including that one. The selected seed produced 30 trees plus the well. A reserved strip constrains where they fit. Doubling the physical area changes the integer bounds automatically.

[Market day](market.json) asks for three to five trading positions within five cells of the well and a path from each. Houses must use 6–13% of the 23 × 23 parcel and stay at least seven cells from the well. With a 3 × 3 foundation this means four to seven houses. The input has three role declarations. At the default seed there are four traders, four lights, five houses and the well. Changing the service changes the derived obligations. The rule does not read the market's name.

| Question                                          | Independent evidence                                                                                                                                                                                                                                                                                            | Scope      |
| ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| What if the caller supplies only a use?           | [Activity and closure](../../../../tests/integration/generation/site-composition.test.ts) compare idle forms, active uses, explicit edges and directed guards.                                                                                                                                                  | GD01       |
| What if one implementation cannot serve the user? | [Reach and substitution](../../../../tests/integration/generation/furnishing-evidence.test.ts) reject an unreachable surface, retain physical pins and try another provider.                                                                                                                                    | GD02, GD04 |
| What if the landscape must move instead?          | [Physical reservations](../../../../tests/integration/settlement/site-reservations.test.ts) change the seed on a fixed structure at 1 m pitch. Both mesh detail levels must fit. Removing one shared cell under the awning invalidates the witness.                                                             | GD03, GD04 |
| What if the count or region changes?              | [Public tests](../../../../tests/integration/generation/site-populations.test.ts) shrink a range to fit, reject its infeasible lower bound and distinguish named channels. [Kernel tests](../../../../tests/unit/role-populations.test.ts) charge oversized products without discarding valid smaller branches. | GD03, GD05 |
| What if the menu or translator disappears?        | The [typed site projection](../../../../asset-packs/settlement/specialists/site/README.md) and [solver](../../../../packages/solver/solving/multiplicity.ts) consume admitted role IDs and constraints. Neither reads card IDs, prose or the expected output.                                                                              | GD06       |

The ten inputs share the site 1.4 lock. Change the seed, remove a link or exchange a supplier in the editor and submit again. The result must satisfy every retained hard condition or refuse publication. This exercise concerns one fresh bounded site. Occupied-world extension, arbitrary nested populations and a common lock across all spatial hosts remain open in the [migration record](../../../../docs/GOAL_DRIVEN_MIGRATION.md).

## Seed variation after integration

For each portable input, change both the preset default seed and the matching intent seed, keep the original lock and create a fresh root. The local check rebound each of the 60 drafts, submitted it through the installed site host and called `restoreSite` on a journal recovered from the serialized checkpoint. All 60 committed and reopened. The table counts placed stock including inferred helpers. The ground, terrain patches and vegetation painted by the terrain provider have separate evidence.

| Request            |   0 |   1 |  57 | 2095 | 78563 | 121212 |
| ------------------ | --: | --: | --: | ---: | ----: | -----: |
| Two roofs          |   2 |   2 |   2 |    2 |     2 |      2 |
| Beside the current |   1 |   1 |   1 |    1 |     1 |      1 |
| Sheltered cove     |   4 |   3 |   6 |    6 |     5 |      5 |
| Orchard court      |  32 |  37 |  38 |   38 |    39 |     35 |
| The last lantern   |  10 |   9 |   8 |    8 |     7 |      7 |
| Field school       |   7 |  11 |  11 |   11 |     9 |      7 |
| Rock garden        |   6 |   5 |   4 |    4 |     3 |      3 |
| Market day         |  11 |  14 |  13 |   17 |    12 |     14 |
| Ridge district     |  17 |  15 |  16 |   15 |    17 |     15 |
| A forest port      |   9 |   7 |   9 |    9 |     8 |      8 |

The first two requests keep their exact inventory. In Field school each work position requires its own seat, so three to five positions plus storage give seven, nine or eleven objects. The menu does not store the chosen count. Results illustrate this installation and seed set. They are neither a probability model nor a guarantee that every admissible demand has a solution within the search budget.
