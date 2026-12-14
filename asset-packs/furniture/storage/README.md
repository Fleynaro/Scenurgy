# Furniture: Storage

[Furniture](../README.md) · [Provider contract](../catalog/README.md)

Each linked folder owns its typed constructor, editable controls, reference pictures and measured LOD costs. The gallery uses the same installed operation as an SDK caller; categories group related spatial roles, not design eras. The pack supplies individual solids, not an implicit room layout.

- [Bookcase](bookcase/README.md): A plinth, optional lower doors and independently divided bays support rows of open shelves.
- [Wardrobe](wardrobe/README.md): A hanging rail, deep hat shelf, framed hinged doors and turned crest form a free-standing wardrobe.
- [Chest of drawers](dresser/README.md): Independently split top and lower drawers fit a stepped carcass with adjustable cup pulls.
- [Nightstand](nightstand/README.md): A single floating drawer above an open shelf sits between four tall tapered nightstand legs.
- [Linen chest](linen-chest/README.md): A full-length hinged lid opens over an empty blanket well with metal straps, hinges and paired end pulls.
- [Sideboard](sideboard/README.md): A continuous buffet top spans an independently divided drawer strip and a bank of framed cupboards.
- [China cabinet](china-cabinet/README.md): A shallow glazed vitrine with translucent shelves rises above a deeper two-door serving cupboard.
- [Filing cabinet](filing-cabinet/README.md): Stacked steel drawers carry card-holder frames, individual pulls and a top-edge lock boss.
- [Shoe rack](shoe-rack/README.md): Tiered inclined open slats run between paired stiles with toe stops and a separate raised top shelf.
- [Wine rack](wine-rack/README.md): Paired combs with raised bottle cradles connect front and rear rails in a freestanding cellar rack.

Follow the individual examples to compare proportions before changing a low-level control. Run `npx vitest run tests/integration/assets/furniture-gallery.test.ts` from the repository root to verify the physical and inspection contracts.

## Runtime controls in Models

The **Chest of drawers**, **Nightstand**, **Sideboard**, **Wardrobe**, **China cabinet**
and **Bookcase** expose independent controls for the joinery they actually build.
Choose the object in Models, then use **Interactions**. The opening dials in
Generation set only the initial pose; changing a live control does not rebuild
the asset. A bookcase without lower doors has no inactive control. The linen
chest and filing cabinet are separate mechanisms and are not enabled here.

A drawer is one motion scope rooted at its stable tier/column path. Its face,
pull hardware, liner walls and bottom translate together parallel to local +Z.
At full normalized travel, the back quarter stays inside the carcass. Closed
Gallery drawers have a genuine empty tray behind the face; other draws painted
with the same wood do not move. A hinged door has its own front-edge pivot and
the glass/panel, stiles, rails and handle rotate together while the hinge
barrels, case and shelves stay fixed. Adjacent hinged leaves have a geometry-
derived angular stop so a handle stays in its bay. A request for a larger
initial angle in Gallery is capped at that stop.

Handles, fine trim and hinge hardware can be omitted by Far LOD; outputs
list the actual parts retained at that LOD. Every exposed joint pose is local
to the existing model's right-handed metres. These are transient Gallery controls
and do not change signed World recipes, collider state, saves or navigation.
