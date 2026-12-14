# Standard World provider coverage

[Stage 1 evidence](../STAGE_1_IMPLEMENTATION_STATUS.md) · [P20 issue](../PROJECT_ISSUES.md#p20) · [Pack entry points](../../asset-packs/README.md)

This is a source/evidence inventory, not a release pass or an assertion that every
builder in a pack is enrolled. "Standard" below means the production Composer
through the current [bundled Site catalog](../../apps/client/composition/site-installation.ts)
and its ordinary [World generation host](../../apps/client/composition/installed.ts).
A Gallery mesh, a registered capability, a resident body and a continuous native
walk are distinct observations. The cited older tests are evidence for their
named cases and editions, not a newly rerun suite. Animals, characters,
Star Wars and road vehicle assets are outside this inventory.

| Existing family | Ordinary Standard evidence | What the evidence does not cover |
| --- | --- | --- |
| Buildings | [Precisely pinned and neighbouring residences](../../tests/integration/player/p20-author-pins.test.ts), [mixed signed premises](../../tests/integration/player/four-districts-preset.test.ts) and [industrial frontage](../../tests/integration/settlement/site-compound-districts.test.ts) use the same ordinary asset chain. | Arbitrary high-rise interiors or replacement of retained, closed shells. |
| Nature and Settlement | [Trees, shrub/grass, rock and wet/relief fields](../../tests/integration/player/p20-nature.test.ts) from installed survey stock; [compound placement with a native cave](../../tests/integration/player/p20-composed-world.test.ts) and [signed street stock](../../tests/integration/settlement/site-block-streets.test.ts). | Every Models vegetation design, unlimited independent regional planning, or remote excavation authority. |
| Streetscape | [Fences and planters](../../tests/integration/assets/site-native-fixtures.test.ts), [measured roadside setbacks](../../tests/integration/player/p20-roadside.test.ts) and the seating supplier in the [civic shade test](../../tests/integration/player/p20-civic-shade.test.ts). | Independently connected panel runs, full urban coverage or a physical light source from a visible lamp. |
| Public Space | Real fountain and recreation geometry in the [ordinary mixed site](../../tests/integration/assets/site-native-fixtures.test.ts); the [new shade test](../../tests/integration/player/p20-civic-shade.test.ts) places its native shade structure under an abstract role, but finds the approach defect below. | No verified standalone outdoor park planner or guaranteed walk into each civic fixture. |
| Utilities and transit fixtures | Native tap and static ticket-machine suppliers in the [same ordinary mixed site](../../tests/integration/assets/site-native-fixtures.test.ts), with [pack-owned dry stock contracts](../../asset-packs/utilities/site-stock.ts) and [transit stock](../../asset-packs/transit-fixtures/site-stock.ts). | Active services, station platforms crossing tracks, stair openings or quay mounts. These require measured peers, not more freestanding props. |
| Rural stock | [Mixed rural builds with a house](../../tests/integration/assets/rural-site.test.ts) include a hay bale, glasshouse, trellis, pump, trough and well with cold identity and both detail tiers. | Livestock, water delivery, farming simulation or a terrain-independent physical fence junction. |
| Levels, Furniture and Indoor Props | [Standard furnished two-storey Level](../../tests/integration/player/p20-composed-world.test.ts) with distinct stock roles for desk, chair and chest. | Every homewares builder, arbitrary room networks or an automatic retrofit of an occupied signed building. |
| Routes | Standard [pavement and ordinary crossings](../../tests/integration/player/mixed-banks-flight.test.ts) use Settlement construction. A separate explicit catalog admits [native Routes bridge parts](../../tests/integration/spatial/native-bridge-world.test.ts) through the same World journal. | Default use of native Routes on all Standard streets, rail/sidewalk networks, or one generically layered transport system. |

[Base](../../asset-packs/base/README.md) supplies shared geometry, not object
placements. [Atmosphere](../../asset-packs/atmosphere/README.md) is an observer
field used by the renderer, not a candidate terrain or weather collider.
[Interior's separate floor installation](../../tests/integration/generation/furnishing-cross-pack.test.ts)
does not itself prove Standard stock composition. [Cosmos](../../asset-packs/cosmos/world/README.md)
has a separate real terrainless World writer and recovery path, not Standard
terrain stock. [Atlas](../../asset-packs/atlas/README.md) and
[Meridian](../../asset-packs/meridian/README.md) are setting-scoped authored
model providers, not ordinary Standard suppliers. Motion and wearables are
not Stage 1 placed stock.

## Public shade: connected graph, blocked physical rim

The held-out Director asks for a `civic-fixtures:ShadeStructure` inside a
rectangle, without a pergola provider ID, position or yaw, and connects it
to independent Buildings and Streetscape roles. The same ordinary reviewed
request cold-opens at two seeds with 4.75 m and 6.25 m station pitches,
different names, axes and periods. Its timber and metal posts, overhead
indexed laths, and separate retained owners are verified. The real Havok
controller can walk inside the open structure when it starts on the dry
parcel. It can also reach the public-road terminal from the building and
return along the road.

It **cannot walk into the parcel from that terminal**. At three points
across the required pedestrian breadth, the solid rays measure a 45 mm drop
from pavement to the unpaved yard in both worlds. The already-supported
building entrance in each same native scene instead joins at the same
height across the same breadth. At the pergola's rim the normal controller
rejects the transition without moving the actor: 45 mm exceeds the
`0.105 m / 2 × 0.58` (about 30.45 mm) rise/run allowance for a full half
stride. Both faces are present and owned by the same terrain; an
owner check or line-of-sight test alone would miss the failure. A 4.75 m
one-cell region cannot admit the native 5 × 6 m parcel and commits neither
the pergola nor its independent neighbours.

**Boundary.** [Civic stock](../../asset-packs/public-space/site-stock.ts)
declares a nominal `useApproach` through
[`siteNativeGround`](../../asset-packs/settlement/builders/site/native-ground.ts).
[Stock linking](../../asset-packs/settlement/builders/site/fabrication.ts)
uses that flag for reserving the station; it emits and verifies a true
`frontage.walk` only if the supplier also declares a measured frontage.
[Terrain emission](../../asset-packs/settlement/builders/site/landscape.ts)
normally carries the 45 mm pavement lift to the edge. Its existing
[excavation grade seam](../../asset-packs/settlement/builders/site/README.md#graded-excavation)
can taper into a bare parcel, but `groundJoint` currently confers a distinct
cut/replacement obligation, not a general approach flag. A civic provider
must not claim excavation merely to get its taper.

**Smallest next contract.** In a separately pinned edition, let a compatible
provider nominate a measured dry, clear entry interval on the existing
parcel, without a land cut or an owner change. Reuse the taper/landing
construction, with independent F11 checks at both indexed LODs for whole
width, a grade-continuous join, matching retained ownership and a dry clear
capsule corridor to the actual stock. Route refusal must return to ordinary
provider/placement alternatives; if none fits, it must publish nothing.
The same test should then cross both directions without needing a spawn
inside. Do not loosen physics or add pavement under all native fixtures.

Run locally: `npx vitest run tests/integration/player/p20-civic-shade.test.ts --minWorkers=1 --maxWorkers=1 --no-file-parallelism`.
The cold test uses Babylon NullEngine and native Havok, not Chromium or
a mobile performance measurement. Its green result records the current
physical blocker; it is not acceptance of the public approach.

### Opt-in landing preflight (no World publication)

The detached [`measureDryLanding`](../../asset-packs/settlement/builders/site/dry-landing.ts)
measurement starts with those same cold public surveys and all accepted local
owners. It proves continuous support over the entire requested width from exact
indexed rectangles, requiring separate upright ground and pavement coverage in
both optical LODs and in near native contacts. A bounded exact triangle/prism
query excludes every intersecting opaque surface or rigid obstacle, including
obstructions away from the centreline. The same controller's grade and capsule
allowance bounds the panel before it is returned.

The rehearsal uses an unchanged 45 mm road and a 0.8 m long, 1.18 m wide panel
on that fixture's existing yard, rather than grading or cutting the old road.
With only this candidate locally present, the unmodified Havok controller
walks two directions at three lateral offsets in both cold surveys. The test
independently observes contact near both edges, a conservative 5.625% grade and
handoff between the native stock owner and land. An actual retained seating
fixture blocks the same capability. Removing a single ground triangle from
one native stream or from the distant draw tier refuses the independently
otherwise complete view.

The returned two-triangle surface is deliberately not a builder recipe,
physical body, World receipt or Continue permission. This is a finite local,
cardinal, dry and flat bearing profile with a complete source census; an
unavailable or over-budget input cannot mint a grant. A subsequent separately
pinned provider/frontage installation must bind its profile at admission,
independently authenticate support, ownership and delivered coordinates before
publishing, and reconstruct the exact plate on cold Continue. Existing
Standard still has the original blocked edge.

### Initial-only authored edition

The explicitly linked Civic 1.1 stock declares a generic `walkApproach`
profile on its ordinary native shade offer. Default Civic 1.0 and the existing
Standard lock keep their old construction. The [verified phase](../../asset-packs/settlement/specialists/site/walk-approach.ts)
derives the subject, ground, profile and complete site frame from a fresh
admitted command and actual proposed bindings, not from a geometry nomination
or caller claim. It accepts one connected, local, dry, cardinal receiving
approach in a 24-station square with at most eight pieces. Signed frontage,
nested rooms and any preexisting revision are outside this edition.

The real asset constructor emits just the two indexed faces inside its new
owner's graded parcel. Before the existing F11 write, a locally provisioned
reader returns both actual draw tiers and the separate near contact stream.
The host bounds and rebuilds the canonical geometry, then independently
requires the exact oriented owner faces on all three streams, continuous
original ground/road cover, and a clear physical and optical corridor. A
missing reader, copied job, or moved plate leaves the World unchanged.
No original owner or pavement can be rebound. Both held-out opted-in Worlds
reopen directly from their original events; the native walker crosses the
retained panel in both directions at three lateral offsets without injecting
a candidate or replacing a mesh.

This is an exact opt-in host composition, not an activated menu, implicit
repair of an older World, or new World writer. The ordinary app can import
[one editable draft](../../apps/client/player/examples/shaded-walk.json),
retain its revision-zero precondition and call the bounded [Worker
reader](../../apps/client/compute/walk-approach/README.md) before F11.
Continue checks the original checkpoint and reconstructs its native
geometry without a new write. This does not turn the imported catalog
into a default capability.
