# Urban Worlds: reference-led generation and acceptance

[Vector World foundation](VECTOR_WORLD_GENERATION_PLAN.md) ·
[World editor](../apps/client/generation/README.md) ·
[Urban planner](../asset-packs/generation/urban/README.md)

This is a delivery plan for `feature/urban-worlds`, based on the city
generator already in main. Unchecked boxes are not shipped features.
The reference is the way places and networks fit together, not a copy of
Los Santos, an exact real city, brand signs or map textures.
This pass does not spawn any cars, trams or people.

## What makes these places different

| Place | Reference observations | Buildable vocabulary and placement |
| --- | --- | --- |
| Hillside private sector | Sloping collectors, large trees, detached homes set back behind walls, driveways feeding gates and garages. [Los Angeles Historic Resources Survey](https://planning.lacity.gov/odocument/f588493f-d7df-43e2-82d9-1c5fb56758a7/NortheastLosAngeles_HistoricDistricts.pdf#page=177); [Seattle design photographs](https://www.seattle.gov/documents/Departments/SDCI/About/SeattleDesignGuidelines2013.pdf#page=1). | Two kinds of lot edge (planted/open or walled), detached and attached garage options, low houses with coherent roof families, individual drives, stairs or retaining walls, utility furniture, occasional pocket parks. |
| Dense transit/commercial corridor | Rails embedded in the street; platforms, crossings, shelters and intersection overhead wiring. Billboard placement is concentrated at commercial nodes, not universal; below, businesses face continuous sidewalks. [Toronto King Street](https://www.toronto.ca/services-payments/streets-parking-transportation/transportation-projects/king-street-pilot/public-realm/). | Double or single rail, catenary and stops, street signs, ground-oriented mixed uses, fascia/rooftop/gantry billboards, pedestrian plazas and bands of amenities. |
| Freeway edge and work sites | Separate local access roads and mainline; ramps form meaningful connections, with longitudinal grades and real landing points. The screenshot’s crane and fuel stop sit on different reachable parcels. [TxDOT Houston interchange render](https://www.txdot.gov/content/dam/project-sites/nhhip/docs/appendix-d-other-media.pdf#page=20). | Mainline/collector/local hierarchies, selected directional ramps, clearance and continuous supports, wayfinding and parapets. Choose an access-friendly fueling forecourt with canopy, pumps and shop; choose a separate fenced work parcel with crane, stock and incomplete structure. |
| Bay islands | Narrow connected land masses, bridgeheads, seawalls, domestic lots with occasional taller waterfront buildings; water remains continuous around each island. [Miami-Dade Venetian Causeway aerial](https://www.miamidade.gov/resources/transportation_publicworks/documents/venetian-cswy-project-public-presentation.pdf#page=14). | Sketchable dry areas inside an authored water body, causeways, waterfront edges, varied land use; distinguish protected promenade/shoreline from bridge rights of way. |
| Open coast | Wide beach strip behind surf, clear parallel walking and cycling space, pier and service access; recreation sits on the dry portion. [Santa Monica State Beach](https://parks.ca.gov/?page_id=624). | Distance-based shallow/deep water, wet/dry sand band, promenade, beach access, lifeguard structures, volleyball courts, service kiosks, shade and rinsing points. Shorefront buildings occupy dry frontage, never the beach travel strip. |
| Parks and courtyards | Sports/quiet seating/shade/lawn behave as distinct, connected rooms. A busy perimeter can coexist with a clear lawn and accessible paths. [Bryant Park site map](https://www.nyc.gov/assets/lpc/downloads/pdf/presentation-materials/20250617/Bryant-Park.pdf#page=43). | Pocket park, planted courtyard, neighbourhood recreation and civic plaza: compose optional play/sport, shade, seating clusters, paths, planting, lighting, signage and amenities by size and public purpose. |

### Composition checks added during review

The reference lanes are intentionally not uniform:

- **Residential slopes.** The supplied Los Santos hillside frames and
  [Rockstar's GTA V travelogue](https://www.rockstargames.com/newswire/article/ak14o88385k1a2/grand-theft-auto-v-official-website-update-visit-los-santos-blai.html)
  reinforce the difference between a dense balanced frontage and an
  irregular green fringe. Preserve lower housing density. Fill otherwise
  bare setbacks with cultivated gardens and hedges where occupied, then
  mixed-length real grass, shrubs and groves towards unmanaged slopes.
  Give terraces, footpaths and driveways a purpose instead of paving
  full parcels. Keep a visible drainage or planted strip where appropriate.
  Model enough real grass geometry to read at eye level; coarsen groups
  across distance without cloning tall individual blades all over Far LOD.
- **Land and thresholds.** Allow locally rolling land, not one flat city slab.
  Bound slope on the street and at its entry, measure the actual support under
  the footprint, extend a closed foundation into the terrain or terrace it,
  make the door and approach meet, and reject sites that need unsupported
  spans. Include both cross-slope and uphill views.
- **Coast and foreground.** In [Rockstar's GTA VI location gallery](https://www.rockstargames.com/VI/media/screenshots)
  compare Vice City 03 (blocks and civic green), 05 (lifeguard anchor),
  09 (under-viaduct street furniture and mixed retail), and Leonida Keys
  02–03 (verandas, shelters and low planting). Compare the physical
  path/park/beach stripes at [Miami Beach's Lummus Park](https://www.miamibeachfl.gov/city-hall/parks-and-recreation/parks-facilities-directory/lummus-park/).
  Interpret these as circulation and clustering, not copies: active
  dry-sand clusters around accesses, quiet gaps with dune grass, sheltered
  seating on the land side, and a continuous unobstructed strip by surf.

## Checkpoints to complete in order

- [x] Compare references and assign domain modules. Keep source links near
  decisions and don't reuse photographs as meshes or textures.
- [ ] **Baseline and profiles.** Record comparable eye-height, overhead and
  flying cameras before changes. Ship editor presets for hillside housing,
  island causeway, beachfront, rail boulevard, interchange/work corridor,
  and dense mixed-use metro. Supply a held-out seed for each key world
  type. All examples are editable vector inputs, not procedural special cases.
- [ ] **Districts and edge.** Create recognizable low-rise streets with
  sidewalks/driveways/front doors and heterogeneous but coherent setbacks,
  styles, roof silhouettes and planting. Let ordinary development extend
  beyond city polygons through bounded soft demand; never override an
  explicit no-development intent. Plan access first, then parcels and
  vegetation. Validate a core, transition and outer undisturbed area.
- [ ] **Transport and signs.** Deliver varied, usable interchanges rather
  than decorations at crossings; local and collector continuity, split
  ramps with explicit endpoints, check slopes and clearance. Deliver
  continuous tram curves through street, dedicated and elevated segments,
  with stops where a pedestrian route actually reaches them. Apply road
  signs/wayfinding to graph decisions; put advertising on suitable
  frontages, not in travel lanes.
  **A loop is a topology, not a silhouette.** Preserve viable authored
  shapes. Infer routes on connected streets and choose corridor, loop,
  or linked services by real destinations and available space; no fixed
  roundabouts stretched to fit a district. Open routes have real terminal
  turnback; attach a selectable service depot by a short spur only where
  there is room and rail access. No depot or route may claim water,
  excluded areas or private parcels just to close a network.
  From overhead the main network must read differently across districts:
  where appropriate join existing squares, extend collectors along coasts
  and contours, change the grid axis at natural and authored boundaries,
  and use deliberate diagonals, bends and junctions. Do not scatter noise
  across minor streets to simulate variety. Compare at least two contrasting
  seeds and settings at a matched map scale, judging continuity, dead ends,
  local access and repetitive blocks before showing street-level crops.
- [ ] **Water and coast.** Support sea/bay and explicit dry city land within
  it. Water must still occupy the gaps; a diffuse urban fringe cannot
  create land out of water. Test island bridge ends and dry foundations at
  multiple signed page seams. Build legible shore bands, beach material and
  selected beach uses, while preserving paths and environmental exclusions.
- [ ] **Landmarks and richer public realm.** Independent fuel station and
  tower-crane assets with measurable variation. Integrate fenced reserved
  work sites with different build stages, not empty yards with one prop.
  Residential `unfinished` is a 0–1 construction control; 0 is complete.
  Park/courtyard program varies with use, size and appearance context.
  `urbanDetail` controls optional asset richness on a 0–1 axis, independent
  of geometry LOD, material quality and density; do not reduce essential
  circulation, stops or safety markings at the low end.
- [ ] **Architecture and active frontages.** Audit existing houses,
  apartments, industrial and commercial builders: chosen recipe, purpose
  and footprint by district/seed versus the range exposed by sliders and
  presets. Extend genuinely missing production choices (e.g. museum and
  civic landmarks, industrial silhouettes), not just thumbnail count.
  The resolver must select suitable stock from the admitted land use and
  actual fit. Measure change in the field on held-out maps. Doors, approaches,
  steps, sheltered portals and accessible ground-floor entrances should
  read distinctly for homes, museums, shops and restaurants. Put readable
  storefront signs at genuine entrances, not on arbitrary facades. Use
  sculptural figures/memorials from public-space as static focal points on
  selected alleys, plazas and forecourts; never Buildings or NPCs.
- [ ] **City river, after current modern lanes.** Add an editable river through
  a city and verify meaningful street connections across it. Test narrow
  and broad channels, a skew span, foothold clearance on each bank and
  valid grade approaches. Select a bridge scheme from measured unsupported
  span, channel width, bank height and road role. A wide channel needs
  proportionate superstructure and approaches, not just a stretched small
  slab. A rail corridor can cross on its own dedicated bridge, with
  continuous gauge and railway grades, walkways/structure independent of
  motor vehicle lanes, and unbroken approach/portal links. Test combined
  road and rail crossings with real spatial separation. Keep foundations
  and lots out of the channel; retain access and
  true topology across signed page cuts. Add a regression for each fault.
- [ ] **Whole-city revision.** Judge at least three materially different
  worlds and unedited viewpoints, not just the new assets. Log flaws and
  rerender after changes. Repeat at new seeds and in more than one climate
  or density. Keep documented limits and blockers open instead of calling
  the visual work done after a close-up.

[Functional verification index](URBAN_WORLDS_VERIFICATION.md) ·
[Modern checkpoints and open limits](URBAN_WORLDS_EVIDENCE.md)

## Release checks

1. Every category above runs through the real editor and worker, not a
   model-only demo. At least six selectable worlds with distinct land use
   and road/water silhouettes; for the relevant test maps, at least three
   recognisable types of neighbourhood per large city and a visibly distinct
   street/parcel profile among housing, commerce and natural edges.
2. Compare the same seed across direct page requests, out-of-order and
   reversed requests, signed seams and LOD. Roads/rails, actual access and
   land/water ownership do not jump as detail changes. Assert true road,
   connection, building and asset placement evidence, not just counts.
3. Exercise explicit no-development areas, water with no city land, low/
   high `urbanDetail`, contrasting climate/density and unsupported
   placements. No dwellings in water, floating ramps, facade decals in
   roadways or unconnected public entrances.
4. Run an adverse scene matrix, not just a list of features: an asymmetric multi-district loop
   crossed near a curve; an open route with terminal turnback and an accessible
   depot as an option; an
   uphill junction and a cross-slope dwelling entry; a driveway meeting a
   pedestrian verge without cutting the whole lawn; a marketed beach inlet
   beside an intentionally empty dune; a sheltered winter yard beside deep
   snow; a narrow river bend and wide rail/road crossing after the modern
   core. Record the issue, fix or rejection, repeat under reversed and
   neighbouring demand, and keep a matched eye-level or aerial diagnostic.
5. Keep budgets measurable: publish scene objects, triangles, batch and
   transfer sizes for near/distant samples; measure a matched whole-city
   flight against main, reporting P50/P95 delays and memory, not hardware
   FPS from software Chromium. Use bounded geometry budgets and no baked
   lighting. Record the baseline and every intentional budget trade-off.
6. For each checkpoint retain real Babylon HD comparisons with stable
   camera/seed: eye-height, block approach, skyline and aerial network
   view, night/lighting where relevant. Include before/after on at least
   one held-out location and an explicit critique of repetition, scale and
   transitions. Share a selected set with the owner as work progresses,
   not only when handing it over. Include an eye-level approach from the
   [seed-99 seam fixture](../tests/integration/vector/street-context.test.ts)
   through the waiting zone and to a real crossing where one is connected.

## Phase two: medieval settlements and era boundaries

[Reference checks, input proposal and stock gaps](MEDIEVAL_SETTLEMENTS_HANDOFF.md)

Start after the [modern functional closeout](URBAN_WORLDS_EVIDENCE.md#modern-functional-closeout).
The matched long-flight performance gate stays open in the streaming work;
it is not implied by the short editor flight checks. Keep this phase on the
same branch and leave the modern scenes unaffected.
Historical photographs can show modern interventions; copy architectural
relationships, not their present-day street lights, signs, cars or bikes.

| Selectable design profile | What should distinguish it |
| --- | --- |
| Timber merchant town | Narrow varied plots; recognisable gable rhythms, timber upper stories over masonry bases, irregular cobbled lanes and an active market/inn front. Water trough or fountain where lanes or squares meet. [Rothenburg historical buildings](https://www.rothenburg.de/en/entdecken/sehenswuerdigkeiten/historische-gebaeude). |
| Warm masonry hilltown | Connected terraces and steps, compact plaster and carved stone fronts, tile eaves, more shade and sheltered approaches, gates as real portals, palace/church skyline anchor where the plan supports it. [Olite old town and palace](https://www.visitnavarra.es/en/olite/). |
| Fortified town | Enclosure follows terrain, with a deliberate gate-to-market route, continuous walkable ramparts where intended, a keep and sparse tall landmarks. Do not make every stone town a fortress. [Carcassonne, UNESCO](https://whc.unesco.org/pg.cfm?cid=31&id_site=345). |

- [ ] **Admit by epoch and setting.** Apply era eligibility when choosing
  the route, village blocks, furnishings and facade details, not as a
  render filter. Treat era and architectural tradition as independent
  axes. Keep defaults safe and explicit if a user imports a newer asset:
  reject or flag the conflict rather than silently substituting it.
- [ ] **Period-aware kit and layout.** Use materials and building forms
  appropriate to the profile, dirt, gravel or stone routes, actual gates
  and approaches, signs with pictorial/painted or wrought forms, wells,
  markets, hearths and non-electric lamps. No asphalt traffic markings,
  electrical street lights, gantries, trams, fuel stations or modern
  billboards in strict medieval contexts, including in omitted mappings,
  inheritance, fallbacks, neighbouring towns and Far LOD. No car or NPC spawns.
- [ ] **Verify architecture as well as props.** Three editable starting
  worlds, at least two materially distinct seeds per tradition. Compare
  street-level portals, courtyard/market, ridge/field transition and aerial
  enclosure/readable road hierarchy in real Babylon. Assert deterministic
  identity and page seams, contextual exclusions and a positive sample for
  each permitted asset family. Log distinctive silhouettes and repeated
  assets, then revise the weak cases. Make eligibility extensible to later
  periods; no demand to implement every era in this phase.
