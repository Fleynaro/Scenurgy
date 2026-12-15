# Medieval settlements: reference and test handoff

[Urban Worlds, phase two](URBAN_WORLDS_PLAN.md#phase-two-medieval-settlements-and-era-boundaries) ·
[Vector World](VECTOR_WORLD_GENERATION_PLAN.md) ·
[Functional verification index](URBAN_WORLDS_VERIFICATION.md)

**Implemented exteriors:** Timber Merchant Town, Warm Masonry Hilltown,
Medieval Croft Hamlet and Double-wall Borough. Select one under
[Example](../apps/client/generation/examples.ts) in the vector editor.
In the timber town, the fork and market route are editable lines, with a **single
pinned inn** and a well at the fork. The adjoining frontages, leases,
counters, awnings and other inns come from the seed and site. The inn
has a side passage into the yard, not a simulated interior. The original
stock audit below is dated `a6277e48`. The examples exercise different stages
of completion; none simulates an entire settlement. References demonstrate spatial
relationships, not a prescription to copy later restorations.

## What the author controls

| Input | Current behaviour and scope |
| --- | --- |
| Existing `era`, Auto / inherit | Resolve each axis by scope and priority; equal-rank disagreements report their sources. An effective `medieval` sets eligibility before layout, provider scoring and fallback. Preserve unrelated modern maps. |
| `tradition`: Auto / inherit, `timber-merchant`, `warm-masonry`, `rural-croft` | Independent of era. These street and frontage layouts apply in effective medieval context only. Omission inherits; an unstyled medieval world retains ordinary period houses and inns. |
| Existing `city`, `district`, `settlement`, `road`, `field` and water features | Place town, neighbourhood, village, approach and working land separately. Reserve streets, gates, courts and water before parcel infill. A village is a settlement scale, not a fourth tradition. |
| Optional `enclosure` on `city` or `district` | Separate from house tradition. One named public road; use both authored Context outlines or neither. Only medieval sites can host these circuits. |
| Existing 0–1 axes | `density:0` prevents automatic development. `urbanDetail:0` removes optional dressing, not access. `cost`, `royal` and `gothic` bias eligible details only. `warmth`/`snow` affect cover, `cultivation` field use, `plantCover` growth. Zero is not Auto. |

[Map validation](../asset-packs/generation/core/admission.ts) and the
[Inspector](../apps/client/generation/Inspector.tsx) accept the same setting;
[context inheritance](../asset-packs/generation/core/prepare.ts) resolves
it independently from era. Never infer era from an architectural slider.
To reproduce the first contrast, choose seed 1877, then 4247 on the same
drawing (page 0:0, single page, Near, HD; camera Street or Aerial).
The [editor smoke](../tests/browser/timber-town.spec.ts) exercises both
starts and the incompatible `Guild-well` edit. The [signed page test](../tests/integration/vector/timber-town.test.ts)
checks a crop across west and east owners, reversed request order,
the street and inn approaches, native packet bytes and matching ridge heights.
These are geometry and worker checks, not NPC navigation or a long flight.

## Evidence and checks for the starting worlds

### Timber merchant town

[Rothenburg's historic buildings](https://www.rothenburg.de/en/entdecken/sehenswuerdigkeiten/historische-gebaeude)
show a narrow timber-framed house at Plönlein between two routes, with a
small fountain and gateways at different heights. The market has a broader
civic frontage. Its Renaissance town hall front and later arcade are not defaults.

1. Follow both branches of a cobbled fork past a water point without crossing
   its footprint. One route widens into a market with an accessible inn.
2. Measure unequal frontages. Check a masonry base, braced upper storey and
   gable silhouette from the lane; braces must frame rather than cover windows.
   Reject an uninterrupted row of identical chalet fronts.

The first pass applied the same bright kerb to both branches. In a
uniform timber town [cart lanes](../asset-packs/generation/urban/projection.ts)
now share the road grade. At 6.4 m a 4.4 m cart aisle leaves the first usable
pair of 1 m wide standing strips. The 8 m market has a 5.6 m clear aisle
with 1.2 m standing room per side. Their low lip meets the flags; stalls need a
broad frontage. On mixed drawings the street conserves the general section
across all owner sockets while the protected side retains stone and period
eligibility. [Measured strips and widths](../tests/integration/vector/cartway.test.ts).

[Small gardens](../asset-packs/generation/urban/trade.ts) use the rear of
an existing, verified street plot, never a detached square of scenery. A
1.8 m side passage must fit beside the house. The [kitchen garden](../asset-packs/generation/urban/croft.ts)
keeps a 1.12 m cross passage clear of the split rails and raised herb beds.
A native fruit tree (shrub if the crown will not fit) stands on bare soil. Inns retain their own measured yard. Turning
detail down to zero removes optional planting, not the passage or building.

Some backlands are still bare, and in the 4247 overhead an inferred Guild-borough spur
stops short of Cloth-market near (102, 32). It is not the three authored arms
meeting at their shared hub (53, 58). Do not assume every side route connects. The current
checks establish exterior door clearance, not a navigable interior or a
complete street graph.

### Warm masonry hilltown

[Olite](https://www.visitnavarra.es/en/olite/) connects the Chapitel gateway
to Plaza Carlos III. The [Navarre guide, p. 2](https://www.visitnavarra.es/documents/8191683/8519922/20190704%2BOlite%2BENG%2BDEF.pdf/b744aceb-0fc2-8863-0c58-d1869a8c00a3?t=1621584313275#page=2)
shows the hierarchy of courts, terraces and upper galleries. Use this to
organise the slope, not to put a palace tower on each house.

1. Traverse a real opening into the plaza and a shaded stepped lane up to a
   court. Check tread support and level door landings against the terrain.
2. Read one raised gallery or civic anchor above compact stone and plaster
   fronts with tiled eaves. No compulsory second enclosure or repeated keeps.

[Olite’s municipal description](https://www.olite.es/recinto-medieval-cerquo-de-dentro-y-cerco-de-fuera/)
distinguishes an irregular eastern quarter and longer, nearly parallel western
streets. In **Warm Masonry Hilltown** the author supplies the ridge and both
street patterns: one city and sixteen editable lines, **no building pins**.
The seed changes leases, houses and terrain, not the drawing. A straight
through-street can receive a side road at a T even after simplification.
A bounded check suppresses detached one- and two-link inferred fragments,
not authored strokes, connected dead ends or arbitrary larger components.

Choose page 0:1, Near, HD, 3×3 with a three-page horizon. Try Aerial and
Street with seed 342, then 425. The [editor smoke](../tests/browser/masonry-town.spec.ts)
starts both from an ungenerated page, round-trips the second drawing and
checks worker output. The [frontage survey](../asset-packs/generation/urban/hill.ts)
measures a dry run between the two actual kerbs and reserves both the stair
court and the receiving arcade before homes. No suitable rise or no clear
exit means no pair. The two witnesses have only **0.34 / 0.35 m** total
rise over 14.6 m; this is a shallow public stair, not a hillside flight.

The [signed-owner test](../tests/integration/vector/masonry-slice.test.ts)
samples triangle support and at least 1.92 m of clear height along three
tracks from the low lane to the far side of the upper arcade. It checks
both owner orders, cropping, skyline and packet budgets. A **separate test
surface** accepts 1.20 m and rejects 0.07 and 2.12 m; it does not change
the editor terrain. This is exterior geometry evidence, not a player or
pathfinding test. Some backlands remain open brown ground and the shutter
pattern repeats. No palace or church is implied by the street reference.

### Fortified town

[Carcassonne](https://www.tourisme-carcassonne.fr/en/discover/the-medieval-city-of-carcassonne/)
is an inhabited town inside two enclosures; the space between them is the
*lices*. Distinguish the castle from the town. [UNESCO](https://whc.unesco.org/en/list/345/)
records later restoration: do not standardise tower caps from today's skyline.

1. In the double-ring fixture, trace both perimeters over relief. Only planned
   gateways interrupt the wall bases. Keep the space between rings traversable.
2. Walk from outside through both openings to the market and keep. Check a
   separate stair reaches the intended wall walk and its joins are continuous.
   Reject a decorative arch backed by solid collision or a lot across a portal.

The current [Double-wall Borough](../apps/client/generation/enclosure-example.ts)
has an outer and an inner gate, not a simulated castle. In the inspector
select **Upper-borough → Enclosure**. **South-ascent** enters from outside.
The two **Context** polygons, **Low-trace** and **High-trace**, keep their
authored vertices. A bend between their two perpendicular crossings offsets
the views: the second opening is not visible from the first approach.
There are eight roads, no pinned buildings. Seed 829, page 0:0,
Near, HD, 3×3 and a three-page horizon reproduce the working window.
Aerial and Street are the standard cameras. Diagnostic views are not presets.

[Both contours on Auto](../tests/integration/vector/enclosure-map.ts)
uses the same area with a straight approach, a cross street, seed 1024 and
warm masonry. This second drawing is an import fixture rather than a
second named preset. Merely deleting one contour must fail, not move the
other gate. The [browser check](../tests/browser/enclosure.spec.ts)
edits the references, deliberately selects the wrong approach, checks
source selection, exports and imports the corrected map and runs both
drawings through the worker. The [geometry check](../tests/integration/vector/enclosure.test.ts)
covers owner seams, cropped apertures, 16 MiB per-packet limits and
a continuous two-metre lane between both arches in the signed fixture.
Five lateral tracks use a tangent curve at bends; the street and its
original knots are not moved. Short detached inferred fragments are
suppressed when an enclosure has an existing approach. Connected cul-de-sacs
and explicit streets are not removed by this check.

Only the stone margins are supplied by the gate in this composition. The
street bears its own width. This avoids two coplanar floor meshes, tested
at each LOD and through the [raw stock contacts](../tests/unit/buildings/fortification.test.ts).
The lices remain deliberately clear, but broad areas look bare, long walls
repeat their finish and the distant tree silhouette changes noticeably.
No keep placement, occupied interiors, fitted stair to the wall walk,
gameplay pathfinding or character physics is certified here.

### Rural control

[Wharram Percy's surveyed remains](https://www.english-heritage.org.uk/visit/places/wharram-percy-deserted-medieval-village/history/description/)
show rows of home plots (*tofts*) with adjoining strips (*crofts*), ancillary
buildings, a church and a millpond. The standing cottages are later additions.

1. Trace lane → yard gate → work area → cultivated strip. Verify adjacent
   plots vary in width and outbuildings leave the route clear.
2. Keep a church or manor distinct from longhouses. A watermill needs a usable
   water edge and dry approach; remove the water in a paired case and reject
   a required watermill rather than substituting a windpump.

[Medieval Croft Hamlet](../apps/client/generation/rural-examples.ts)
uses a settlement and a lane, not manually planted buildings or troughs.
Seeds 3301 and 7201 exercise the [plot and access tests](../tests/integration/vector/rural-approach.test.ts).
The church, manor and mill remain separate reference targets.

## Original stock audit and outstanding composition work

| Existing evidence | Missing composition or capability to verify before reuse |
| --- | --- |
| [Old market house](../asset-packs/buildings/houses/examples.ts), [facade relief](../asset-packs/buildings/commercial/facade/relief.ts), [building resolver](../asset-packs/generation/resolver/buildings.ts) | `tavern` adapts a house. The [merchant kit](../asset-packs/buildings/merchant/README.md) now has a separate usable yard, shop frontage, independent stall, awning, goods and pictorial signs. A commercial hall or numbered direction blade is not that streetside kit. |
| [Stone, clay and gravel sections](../asset-packs/routes/roadway/section.ts), [pedestrian tracks](../asset-packs/routes/pedestrian/README.md), [fences](../asset-packs/streetscape/fence/README.md) | Join graded lanes, thresholds and sheltered courts. A plot gate does not supply a passable gatehouse, tower joins, parapet stair or continuous walkable wall. Reserve these before houses, not as decorations. |
| [Draw well](../asset-packs/rural-stock/draw-well/README.md), [trough](../asset-packs/rural-stock/stock-trough/README.md), [mill and forge shells](../asset-packs/buildings/industrial/examples.ts) | [Modern farm placement](../asset-packs/generation/urban/homestead.ts) excludes medieval use. Plan row plots, longhouse/byre and workyard access separately. A mill shell alone establishes neither a waterwheel nor a hydraulic site. |
| [Indoor oil lamp](../asset-packs/indoor-props/lighting/oil-lamp/README.md), [exterior gallery registration](../asset-packs/generation/resolver/furnishings.ts) | A catalogue entry does not certify outdoor eligibility. Provide period-safe bracket lamps and hearths, supported and attached to real surfaces. Check night emission without baked light. |

In the original audit, a bench could resolve to waiting seats and a technology
bias could leave electrical emission on period routes. The [era tests](../tests/integration/vector/era.test.ts)
now exercise the exterior restrictions, not the unrestricted object catalogue.
Continue checking the selected provider and resolved style, not just labels,
when extending [infill](../asset-packs/generation/urban/infill.ts).

## Negative tests and proof required

- **Eligibility, not a render filter.** Exercise [road finish](../asset-packs/generation/urban/projection.ts),
  [provider selection](../asset-packs/generation/resolver/registry.ts) and
  [horizon projection](../asset-packs/generation/core/horizon.ts). Try inherited
  medieval with `scifi:1`, missing mappings and a modern-only fallback.
  Inspect actual parts and materials: no asphalt or stripes, electric lights,
  roof collectors, trams, gantries, fuel stations, modern signs or billboards.
  No vehicles or NPCs. Require at least one real permitted example per family.
- **Explicit constraints.** Pin an incompatible `need.providerId`, require a
  forbidden fixture and cross a protected district with a tram. Return a
  sourced conflict or unsupported issue, not a replacement or half-built line.
  Check a permitted neighbour still works; test the footprint, not only its centre.
- **Reproducibility.** Run two distinct seeds per town plus the rural pair through
  editor and worker. Reverse demand across a signed seam; compare owner IDs,
  walkable openings, approaches and exclusions in Near/Mid/Far and the apron.
  Compare a held-out slope and a flat block. Keep modern controls unchanged.
- **Review.** Keep matched Babylon HD frames at the portal, market/court,
  ridge or field edge, aerial network and dusk. Critique repetition and scale.
  Reject baked lighting. Record visible triangles, draws, packet bytes
  (16 MiB limit), memory and P50/P95 travel delays on a matched route, not a device FPS claim.

## Period lighting at existing street addresses

The generation survey can fit a bracket on the stone below a timber
frontage, use an accessible masonry facade or pier, or mount one
beside a gateway pier. It uses the doorway or arch's actual projected
opening. A plate must be wholly supported, outside the doorway interval
and clear of projecting signs, shutters and awnings. No viable station
means no lamp. There is no fallback pole or socket in empty space.

Each signed host owner reserves up to seven street attachments and two
gates before crop. Optional detail controls how many permits are issued;
explicit zero suppresses them. A lamp follows the same owner and
placement at Near/Mid. The factory does not include tiny hardware or
flame anchors in Far/Horizon. An authored ground brazier keeps its own
`lightMode` and `brightness`, including a dark override. An independent
wall-lantern pin is refused with its source identifier: a point alone has
no bearing surface. Cloth stalls, unlinked houses, paths and open fields
do not gain guessed lights.

An automatically mounted flame is dormant in its worker packet. The
viewer adjusts the native flame and its shared local light with the time
of day; the attachment itself retains its geometry. No emissive
facade texture, modern electrical fittings, extra light per building,
burn simulation, NPC or character physics is implied.

See the [mount/owner checks](../tests/integration/vector/period-sites.test.ts)
and [native stock](../asset-packs/indoor-props/README.md).
