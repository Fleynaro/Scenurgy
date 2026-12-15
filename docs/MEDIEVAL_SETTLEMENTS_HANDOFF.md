# Medieval settlements: reference and test handoff

[Urban Worlds, phase two](URBAN_WORLDS_PLAN.md#phase-two-medieval-settlements-and-era-boundaries) ·
[Vector World](VECTOR_WORLD_GENERATION_PLAN.md)

**Design only.** Start after modern acceptance on the same branch. The stock
audit is at `a6277e48`; the checks below are proposed, not passed. The aim is
three editable town profiles and a rural control, not four replicas. References
show spatial relationships. Later restorations are not a period specification.

## What the author controls

| Input | Reading in the proposed planner |
| --- | --- |
| Existing `era`, Auto / inherit | Resolve each axis by scope and priority; equal-rank disagreements report their sources. An effective `medieval` sets eligibility before layout, provider scoring and fallback. Preserve unrelated modern maps. |
| **Proposed** `tradition`: Auto, `timber-merchant`, `warm-masonry`, `fortified` | Independent of era. Expand to editable biases for plots, routes, fronts and landmarks, not a single builder switch. Auto chooses once per town from seed, stable identity and site, never per page or lot. |
| Existing `city`, `district`, `settlement`, `road`, `field` and water features | Place town, neighbourhood, village, approach and working land separately. Reserve streets, gates, courts and water before parcel infill. A village is a settlement scale, not a fourth tradition. |
| Existing 0–1 axes | `density:0` prevents automatic development. `urbanDetail:0` removes optional dressing, not access. `cost`, `royal` and `gothic` bias eligible details only. `warmth`/`snow` affect cover, `cultivation` field use, `plantCover` growth. Zero is not Auto. |

The [context type](../asset-packs/generation/contracts.ts) is more permissive
than [map validation](../asset-packs/generation/core/admission.ts): the proposed
key is **not** accepted today. Add it together with
[inheritance](../asset-packs/generation/core/prepare.ts),
[Inspector](../apps/client/generation/Inspector.tsx) and
[prompt instructions](../tools/world-prompt/instructions.ts). Round-trip
omission and explicit overrides. Never infer the era from a style slider.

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

### Warm masonry hilltown

[Olite](https://www.visitnavarra.es/en/olite/) connects the Chapitel gateway
to Plaza Carlos III. The [Navarre guide, p. 2](https://www.visitnavarra.es/documents/8191683/8519922/20190704%2BOlite%2BENG%2BDEF.pdf/b744aceb-0fc2-8863-0c58-d1869a8c00a3?t=1621584313275#page=2)
shows the hierarchy of courts, terraces and upper galleries. Use this to
organise the slope, not to put a palace tower on each house.

1. Traverse a real opening into the plaza and a shaded stepped lane up to a
   court. Check tread support and level door landings against the terrain.
2. Read one raised gallery or civic anchor above compact stone and plaster
   fronts with tiled eaves. No compulsory second enclosure or repeated keeps.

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

### Rural control

[Wharram Percy's surveyed remains](https://www.english-heritage.org.uk/visit/places/wharram-percy-deserted-medieval-village/history/description/)
show rows of home plots (*tofts*) with adjoining strips (*crofts*), ancillary
buildings, a church and a millpond. The standing cottages are later additions.

1. Trace lane → yard gate → work area → cultivated strip. Verify adjacent
   plots vary in width and outbuildings leave the route clear.
2. Keep a church or manor distinct from longhouses. A watermill needs a usable
   water edge and dry approach; remove the water in a paired case and reject
   a required watermill rather than substituting a windpump.

## Reuse versus gaps in the exterior pipeline

| Existing evidence | Missing composition or capability to verify before reuse |
| --- | --- |
| [Old market house](../asset-packs/buildings/houses/examples.ts), [facade relief](../asset-packs/buildings/commercial/facade/relief.ts), [building resolver](../asset-packs/generation/resolver/buildings.ts) | `tavern` adapts a house. Add a working inn yard and shop-facing frontage, independent stall/awning with wares and pictorial hanging sign. A commercial hall or numbered direction blade is not that streetside kit. |
| [Stone, clay and gravel sections](../asset-packs/routes/roadway/section.ts), [pedestrian tracks](../asset-packs/routes/pedestrian/README.md), [fences](../asset-packs/streetscape/fence/README.md) | Join graded lanes, thresholds and sheltered courts. A plot gate does not supply a passable gatehouse, tower joins, parapet stair or continuous walkable wall. Reserve these before houses, not as decorations. |
| [Draw well](../asset-packs/rural-stock/draw-well/README.md), [trough](../asset-packs/rural-stock/stock-trough/README.md), [mill and forge shells](../asset-packs/buildings/industrial/examples.ts) | [Modern farm placement](../asset-packs/generation/urban/homestead.ts) excludes medieval use. Plan row plots, longhouse/byre and workyard access separately. A mill shell alone establishes neither a waterwheel nor a hydraulic site. |
| [Indoor oil lamp](../asset-packs/indoor-props/lighting/oil-lamp/README.md), [exterior gallery registration](../asset-packs/generation/resolver/furnishings.ts) | A catalogue entry does not certify outdoor eligibility. Provide period-safe bracket lamps and hearths, supported and attached to real surfaces. Check night emission without baked light. |

Current [infill](../asset-packs/generation/urban/infill.ts) favours houses and
taverns here. That is not a universal eligibility check: the registry ranks by
class and optional pin, `bench` can match `waiting-seats`, and `finish` zeros
medieval stripes but still derives emission from `scifi`. Test the selected
provider **and** its resolved parameters, including inherited defaults.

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
