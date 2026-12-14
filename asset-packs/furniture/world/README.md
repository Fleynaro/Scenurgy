# Interactive joinery in World

[Furniture pack](../README.md) · [World command boundary](../../../apps/world-host/README.md#runtime-world-interactions) · [Continuation checks](../../../packages/world/history/README.md#mechanism-continuations)

**Scope:** isolated, independently installed joinery. A free-standing item
can retain and resume an individual door, drawer, pivot or lid. A whole furnished
room, character access, occupancy and navigation are separate capabilities.

| Item            | Operable occurrences                                     |
| --------------- | -------------------------------------------------------- |
| Dresser         | Independent trays in a split top tier and lower bank     |
| Filing cabinet  | Individual metal drawers, including liners and handles   |
| Nightstand      | Upper drawer above the open shelves                      |
| Wardrobe        | Swinging leaves with fixed hinge barrels                 |
| Sideboard       | Top drawer bank and independent hinged cupboards         |
| Linen chest     | Rear-hinged lid; the front straps stay on the case       |
| Bookcase        | Lower doors; zero doors is a static Models configuration |
| China cabinet   | Separate upper glazed and lower solid doors              |
| Console table   | Independent drawers above the entry shelf                |
| Writing desk    | Pedestal trays on either chosen side of the desk         |
| Dressing table  | Separate vanity drawers below the mirror                 |
| Kitchen island  | Independent cupboard leaves and working side trays       |
| Cheval mirror   | Full framed glass tilts on fixed side pins               |
| Drafting table  | Tilting drawing surface, guides, lip and support shoes   |
| Footstool       | Hinged cushion over a shallow compartment, not seating   |
| Task chair      | Swivel of the upper assembly on a stationary gas strut   |
| Serving trolley | Push handle folds down outside the fixed trays           |
| Room divider    | One or two terminal leaves fold around fixed jambs       |
| Roll-top desk   | Rigid slats turn into a pocket; writing shelf pulls out  |
| Rocking chair   | Both soles roll under the slatted seat and upper frame   |
| Rocking cradle  | Basket and bedding follow two real rolling soles         |
| Extension table | Telescoping end assemblies and retained insert lift      |

[Lightweight field metadata](fields.ts) reads the same physical controls as
the builders. Its lock table is a browser lookup hint, not authority. The
[installed editions](interactions.ts) bind each item's builder to a distinct
catalog. The original Dresser v2 native and v2.1 scenario locks do not change.
For a new installation, register its controls and provider in those two files;
do not change the host, renderer or motion arithmetic.

[The common receiver](scenario.ts) supplies a draft, a host authorization
policy for generation, a reviewed finite-layout capability and a read-only
restore. A host still supplies the separate interaction grant and tick. The
[shared rigid travel check](../../../packages/generation/rigid-fixture/travel.ts) measures each moving face range, checks a solid
structural box for each joint and bounds the trajectory inside the standalone
scope. It accepts ordered rigid slides and hinges per member, with no
overlapping phases. [Analytic stroke bounds](../../../packages/asset-sdk/rigid-stroke.ts)
check the intervening arc extrema, not only the bind pose or end stops.
Neither axial scaling nor collision between independent installations is certified.
Drawer liners and handles move with the tray; pulls and small decorative
parts need not lease separate physical bodies. Angled structural boards
retain their own local box axes, not the much wider rest AABB.

[Receiver tests](../../../tests/integration/world/furniture-scenarios.test.ts)
cover real public generation, target/retry/Continue and reversal, cross-lock
refusal and absence of a physical mechanism. [Native probes](../../../tests/integration/world/furniture-interactions.test.ts)
check drawer contacts in a rotated placement and empty space behind an
angled wardrobe door. They also check the old and new hits of three articulated
fittings, a travelling slat, an independently extended writing board and
a descending table insert.
For the [rocking assemblies](../catalog/rolling.ts), native floor probes
track the newly loaded facets to both sides of the neutral support.
These are not claims of standalone World support
for every Gallery asset or any older signed furniture already inside a Site.
