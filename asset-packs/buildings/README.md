# Buildings

[First-party packs](../README.md) · [Pack requirements](AGENTS.md) · [Asset SDK](../../packages/asset-sdk/README.md) · [Model library](../../apps/client/gallery/README.md)

The workspace `@scenurgy/buildings-pack` groups procedural building families. Each family owns its builder, parameters, tests, editor controls and preview images. Site planning, occupants, furniture and rendering remain separate.

## Families

- [Houses](houses/README.md) builds private homes with optional wings and empty interiors. Open **Buildings → Houses** in the model library to try the [16 presets](houses/thumbnails.jpg).
- [Apartment buildings](apartments/README.md) builds multi-unit housing from street blocks to twisting towers. Open **Buildings → Apartments** to edit the [36 presets](apartments/thumbnails.jpg) and inspect [empty floor plans](apartments/sections.jpg).
- [Commercial buildings](commercial/README.md) builds offices, trading halls and public buildings with optional stepped podiums, skybridges and empty interiors. Open **Buildings → Commercial** for [36 presets](commercial/thumbnails.jpg), [111 controls](commercial/controls.md) and [floor sections](commercial/sections.jpg).
- [Industrial buildings](industrial/README.md) builds mills, depots, hangars, factories and multi-hall plants. Open **Buildings → Industrial** for [36 presets](industrial/thumbnails.jpg), [127 controls](industrial/controls.md) and [floor sections](industrial/sections.jpg).

## Registration and compatibility

The client discovers the [installation](manifest.ts) and the [gallery](gallery.ts) once per pack. The [worker manifest](worker-assets.ts) links each exact catalog pin to its providers. The [package root](index.ts) exports the current catalog and named operations. Family-specific imports use a subpath such as `@scenurgy/buildings-pack/houses/parameters`.

Housing uses the type `buildings:House` and operation `buildings:houses`. The [edition mapping](houses/symbols.ts) retains the original `houses:residential` operation for worlds pinned to the Houses 1.0 and 1.1 catalogs. The variation key remains stable. The [gallery card](houses/gallery.ts) accepts the previous `houses/residential` key for bookmarks, favorites and settings. New exports use `buildings/houses`.

Run `npm run test:builder -- --provider house` for entrance and glazing probes. The [integration suite](../../tests/integration/assets/house.test.ts) checks exact catalog digests, worker discovery, cold replay, geometry and resource rejection. The [browser suite](../../tests/browser/house.spec.ts) exercises the picker, cutaways and migration of saved settings.

Buildings 1.1 adds `buildings:ApartmentBuilding` with `buildings:apartments`. The unchanged 1.0 catalog remains installed for replay and does not expose the new provider. Both use the same Houses operation and variation key. The [apartment design controls](apartments/parameters.ts) live in this pack, independently of World planning.

[Static construction](construction.ts) compiles storey-based surveys into stable part and surface records, support and entry contracts, contact boxes and measured LOD budgets. The apartment operation supplies its unchanged physical stock and appearance roles to this shared compiler.

Buildings 1.2 publishes the `buildings:CommercialBuilding` type and `buildings:commercial` operation. Edition 1.1 retains both residential operations and their original catalog digest. The [commercial registry tests](../../tests/integration/assets/commercial.test.ts) cover catalog resolution and cold reconstruction.

Buildings 1.3 adds `buildings:IndustrialBuilding` with `buildings:industrial`. The 1.2 edition retains its commercial and residential operations. Run `npm run test:builder -- --provider industrial` for cold reconstruction, openings, transfers and edition checks. See the [industrial review](industrial/verification.md) for three-level costs, captures and resource limits.

## Semantic site installation

The [site adapters](site.ts) bind four production construction families to independent roles via `@scenurgy/buildings-pack/site`. Install `siteBuildings` with the [site specialist](../settlement/specialists/site/README.md). The site has its own catalog namespace `built`; native gallery pins and saved standalone buildings do not change. Request `built:Housing` without a family, or narrow it with `built:use.MultiFamily`. A retail use narrows `built:Business` to a shop, and bulk storage distinguishes a warehouse from a manufacturing hall. A worktop and an office are not interchangeable. A local architectural finish wins over the inherited period, richness and hue. Only unpinned alternatives are ranked.

The envelopes are in metres. A compact dwelling uses at least 12 × 12, a multi-family section 24 × 18, a public premises 28 × 24 and an industrial hall 22 × 28. The graded rectangle includes projections, not only walls. Each stock recipe uses the ordinary strict native parameter decoder, fabrication survey, indexed mesh and paints. It does not rescale a display model. The front entrance points along local +Z; the installation inspects actual attributed entry faces and a ground bearing before accepting the proposal. A closed door is a frontage, not evidence of an accessible room. This installation supplies static exteriors, not occupied floor plans or detached process yards.

[World integration](../../tests/integration/assets/site-native.test.ts) exercises a dry route connecting a detached residence and an apartment building, independent industrial and retail uses, a blocked pin and a one-floor conflict. Run `npm exec vitest run tests/integration/assets/site-native.test.ts`. Whole-site near/far use native LOD1/LOD2. Standalone LOD0 remains available separately. The [projection contract](../settlement/builders/site/README.md#native-stock-projection) describes materials and residency limits.

For [signed urban blocks](../settlement/site/regions/README.md#bounded-urban-directory)
the site adapters explicitly allow repeated exterior draws. Given identical
native inputs, geometry and inspection are independent of the address except
for ownership labels. An owner-dependent attachment, support policy or layout
must not opt into this contract. Standalone building presets and local site
variation keys are unchanged.

### A fitted ground floor

An installation can bind the [Houses adapter](fit-out.ts) to an independent
[interior supplier](../levels/site/fit-out.ts). Install
`fitDwelling(partitions)` **instead of** `siteBuildings` in that catalog.
The first offers retain their implementations. A new `built:1.1.0` recipe
pins the guest's identity, contract and version. A journal issued with the
exterior-only `built:1.0.0` still needs that exact reader.

Ask for `{ id: "tenant", form: "built:Housing", uses: ["built:use.Habitable"] }`
and connect its front to another dry destination. The director can request a
desk separately with `site:servedBy(tenant, desk)`. No need to choose
`built:OpenHouse`, a partition builder, or furniture coordinates.

[The bearing](houses/open-slab.ts) retains the native near/far exterior,
including real jambs, glass and a folded entrance leaf. The
[SDK attachment](houses/construction.ts) specifies a 2.25 m high aperture;
a closed house never gets this port. The floor is 45 mm above grade.
Only the foundation's top face is recessed; the street approach, stoop,
sill and guest floors abut instead of stacking. The exterior owns all
four outside walls. No second parcel, duplicate outer walls, or Gallery
interior is generated. This edition fits a single ground floor with two
opposed partition seats, not apartment shafts, arbitrary room networks or
dense-page replication. See the [door-to-room tests](../../tests/integration/settlement/native-infill.test.ts).

For an off-centre ground entry, opt in to
`fitEntry(offsetPartitions, offsetMm)` from the same two modules. This
is a separate `built:1.1.2` installation, not a change to Fitted dwelling
or a Director pose override. The signed X station (integer −230…+230 mm,
toward the folded leaf when positive) becomes part of the exact recipe
pin. The [façade](houses/facade/README.md) cuts the wall, allocates its
adjacent windows and folds the leaf about the displaced jamb **before**
either LOD is emitted. The limiting 1.15 m opening retains the existing
674 mm central walking strip. The [independent aperture test](../settlement/site/fit-out.ts)
additionally checks the full 480 mm deep opening at both detail tiers, not just
the size of the player. See the [loaded comparison](../../tests/integration/settlement/portal-clearance.test.ts).

**Fitted dwelling** in the existing World Composer Tools selector links the
[one-storey edition](../../apps/client/composition/site/fitted-home.edition.ts)
with independent Furniture, Indoor Props and Streetscape. Use the existing
sketch and Director requirements to ask for `built:Housing` with
`built:use.Habitable`, connect an outdoor role, and add
`site:servedBy` for furniture or storage. The checked authority lives
only in this selected tool; neither Standard nor an old save acquires an
open door.

The [ordinary Player integration](../../tests/integration/player/p20-fitted-home.test.ts)
authorises one local home, a desk, a travel chest and real outdoor seats
on the same dry street. Continue gets the same exact recipe and independent
owners; readback proves both indexed tiers. The near camera capsule travels
from the seating-side pavement through the native house entrance and two
fitted openings and then back, without moving or blending any of the
furnishing owners. A requested closed exterior cannot take the fitted role
or publish only the outdoor stock. This does not furnish an existing
native signed apartment block, combine two separately leased pages, or
grant a wet crossing.

### Fitted storeys

For an installation that also offers [stacked dwellings](stack-fit-out.ts),
use `fitStoreys(partitions, vertical)` from
`@scenurgy/buildings-pack/stack-fit-out`, with the two independent
[Levels contributions](../levels/site/README.md#continuous-links-inside-a-host).
This is the opt-in Site edition `built:1.2.0`. It keeps the original
single-floor recipe and adds a second candidate under the **same**
`built:Housing` and `built:use.Habitable` roles. Set `floors` to 2, 3
or 4; a higher pin does not become a closed façade or a short house.

[Houses](houses/open-slab.ts) grants a 17–19 m wide, 17–17.8 m deep
empty body on a dry 23 × 22 m minimum parcel. Floor-to-floor rise is
2.95–3.30 m, with 210 mm reserved between soffit and deck. The guest gets
a choice of longitudinal wells, separated from the windows by 1.55 m.
The entrance, ground bearing and roadway are still the native shell's.
The centre floor on the ground level remains the one reservable furnishing
surface. Exterior-only Apartments retain their solid intermediate slabs.

For actual treads in this same empty shell use
`fitStoreys(partitions, stepped(18))`. The [step supplier](../levels/site/README.md#discrete-stairs-inside-a-host)
pins `built:1.2.1` and the count under a new lock. The native triangle
cooker's local Y precision is 1/512 m here. Before the shell is built,
the host chooses the nearest compatible, previously unspecified storey
rise within the same bounds. No wall, collision plane or stance is lifted
after construction. The original `vertical` option is unchanged.

### Shared apartment access

For a common entrance and private rooms on each floor, opt into
`built:1.3.0` with [fitApartments](shared-fit-out.ts) from
`@scenurgy/buildings-pack/shared-fit-out`. Pass
`fitApartments(partitions, vertical, commonAccess)` to the installer, taking
`commonAccess` from `@scenurgy/levels-pack/shared-fit-out`. The third
supplier is pinned independently; the first two still serve private houses.
No existing installation or Gallery preset changes.

Ask for `{ id: "wing", form: "built:MultiFamily", uses: ["built:use.SharedAccess"], floors: 3 }`
and connect it to a dry destination. The [shared core](apartments/README.md#site-shared-core)
accepts only a cut that leaves both landings and grants one entrance for
the whole building. The [World test](../../tests/integration/settlement/shared-infill.test.ts)
walks the resulting building after restoring it from the journal.

### Stepped apartment wings

To keep private room addresses but climb via discrete stairs, use
`furnishApartments(partitions, vertical, steppedCells(18))`. Import
`steppedCells` from `@scenurgy/levels-pack/shared-fit-out`. The host
and Levels agree on the tread count and the seat on the
[native opening](apartments/README.md#site-shared-core) before building.
The count is part of the installation lock, not a replacement for the
director's floor or furniture requirements below.

This selects `built:1.4.1`; the same guest with `fitApartments` selects
`built:1.3.1` without furniture sockets. The [supplier](../levels/site/README.md#stepped-common-core)
accepts 17–24 risers per storey subject to the shared rehearsal budget,
clearance and measured bearing. The incline editions remain separate;
neither Standard nor saved installations switch automatically.

### Installing static private doors

To select a measured set of private thresholds, use the installed
[Levels supplier](../levels/site/README.md#static-private-doors):

```ts
import { gatedCells } from "@scenurgy/levels-pack/shared-fit-out";

const shared = gatedCells([
  { unit: "2.left.1", door: "iris", open: true },
  { unit: "2.right.2", door: "shutter", open: false },
]);
const fitted = furnishApartments(partitions, vertical, shared);
```

This opts into `built:1.4.2` (`1.3.2` with `fitApartments`, without
furniture sockets). The supplier's canonical schedule and slot policy
enter the host recipe pin. Unchanged buildings, Standard and previous
archives do not inherit it. Replacing a closed setting requires a
different installation and generation, not a save edit. Only open
private cells can accept new `built:inUnit` obligations.

### Furnishing a private cell

For a separate furniture role on an upper storey, install the optional
`built:1.4.0` edition with
[furnishApartments](shared-fit-out.ts)`(partitions, vertical, privateCells)`
instead of `fitApartments`. Supply `privateCells` from
`@scenurgy/levels-pack/shared-fit-out`; install the independent
`@scenurgy/furniture-pack/site-stock` supplier for its own objects. This is
an opt-in generation contract, not a new Gallery preset or a change to
Standard. The unscoped `1.3.0` reader remains available.

For example, declare a new three-storey `built:MultiFamily` role named
`wing` and an independent `furnish:LinenChest` role named `chest`.
Alongside the street connection in the ordinary `World.Generate` command,
add both hard requirements:

```ts
author.require("service", "site:servedBy", author.ref("wing"), author.ref("chest"));
author.require("room", "built:inUnit", author.ref("wing"), author.ref("chest"), "2.left.1");
```

The first requirement binds the host and the second selects an exact
[local address](../levels/site/README.md#local-room-addresses). Leave the
pose unspecified to let the solver find one. The object keeps its own
identity, recipe and geometry. A missing cell, blocked entry or incorrect
height fails rather than silently migrating a piece to another floor.
This edition supports up to 16 directly named new dependents at genesis,
using Sleep, Storage, Rest or Light services. Paired workstations,
population indices and later amendments are not room addresses.
See the [cold walk and refusal controls](../../tests/integration/settlement/private-units.test.ts).

## Local damage preview

In Models, open a family, enter **Flight mode** and **Enable damage**. All four
families use the same optional [response writer](fracture.ts), not four copies
of the damage algorithm. It reads the actual retained shape schedule, including
the edited cutaway, cladding and LOD. Glazing is thin brittle trim, never a
structural beam. Wood, alloy, plaster, brick and concrete expose different
section stock regardless of façade tint. Only foundation or slab stock at
grade is fixed; the preview does not recoil the site. Surviving structural
contacts are evaluated by the common runtime. This is a visual model, not a
building stability calculation. Reset returns the original projection.

The switch defaults off. Normal builds do not generate a fracture schedule.
The local preview does not change World recipes, static colliders or legacy
save pins. See [the focused structural tests](../../tests/integration/assets/structure-fracture.test.ts).
