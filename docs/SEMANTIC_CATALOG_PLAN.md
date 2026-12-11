# Scenurgy — Baseline Semantic Vocabulary, Rules and Builder Parameters

> Status: proposed implementation catalog, 2026-12-10. Names, ranges, thresholds and provider signatures are initial registrations, not evidence of implemented features or a closed ontology. The owner requested a detailed seed catalog; freeze individual schemas only after their fixture and provider tests.

## 1. Purpose and authority

**Fundamental director freedom requirement (MANDATORY): The director may specify any characteristics of the future world at any level of abstraction, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context, rules and constraints.**

The catalog must support both global and local intent, including extensible typed metrics, collection cardinality, capacity, density, distributions, scoped context and precise per-entity or per-part assignments. Register reusable meanings and satisfaction contracts, not a fixed taxonomy of every scene combination. Defaults are context-sensitive and overridable; missing input is a free choice, not a universal obligation to populate. Expose the vocabulary and its actual generation/evidence support to the director without requiring concrete builder names or fully enumerated scene contents.

The engine must understand the director's intentions, choose or create compatible entities, and expose enough controls to generate distinct scenes without a new core feature for every sentence. This document supplies a concrete baseline for pack authors: **449 named property/parameter entries**, reusable relation and operation signatures, guarded rule definitions, provider interfaces, and acceptance criteria. Implement the small reusable foundation first; populate the catalog incrementally as providers and mechanics become real.

Read with [Implementation Plan](IMPLEMENTATION_PLAN.md), [Semantic Layer](SEMANTIC_LAYER_PLAN.md), [Builder Architecture](BUILDER_ARCHITECTURE_PLAN.md), [Entity/ECS](WORLD_ENTITY_ECS_PLAN.md), [Spatial Layout](SPATIAL_LAYOUT_PLAN.md), [Semantic Stress Tests](SEMANTIC_LAYER_STRESS_TESTS.md), [Narrative Stress Tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md), [ADR 0001](adr/0001-narrative-execution-and-continuity.md), [E2E-001](tests/E2E_001_RIVER_CITY_COURIER.md), and [Project Issues](PROJECT_ISSUES.md). Their accepted invariants (F03–F06/F10–F11, N01–N08, P09–P10) take precedence. P11 and other OPEN findings remain open. This is a population of Entity/Constraint/Rule, not a replacement semantic engine, RDF, template entity, mandatory global style vector, or new World authority.

**Goal-driven catalog discipline (mandatory).** Read [Goal-driven generation](GOAL_DRIVEN_GENERATION_PLAN.md). The entries below are seed vocabulary, examples and genuine domain knowledge, not a mandate to implement one rule per row or concrete combination. Consolidate overlapping entries into shared typed interfaces and contextual defaults before implementation. Publish discoverable satisfier signatures, applicability predicates, typed prerequisites, scope/capacity and provider evidence contracts using the existing catalog; do not build a parallel registry of templates. Prefer functional requirements (accessible connection, usable support, service station) over a particular implementation unless a hard request or meaningful family definition requires it. A provider with an eligible compatible capability must be substitutable without changing unrelated rules. Preserve concrete types and specialized physical parameters where they have independent meaning; never infer a capability solely from a label or coincidentally named property.

## 2. How the catalog becomes executable

### 2.1 Registration, domains and ownership

All names in tables are shorthand for namespaced, versioned registrations in a trusted baseline pack (e.g. core:width; choose the existing catalog namespace during SDK integration). Do not expose multiple spellings of one logical fact. A new pack can add namespaced vocabulary; aliases map to canonical keys during validated normalization. Avoid requiring every provider to implement every property. A table entry with multiple applicable owners or meanings denotes a schema family: split concrete registrations by metric, type and lifetime (e.g. design:climatePrecipitation vs weather:precipitationRate, design:initialEnergy versus energy:current); never register an ambiguous union of incompatible units or writers.

- **G**: provisional generation/design decision. Once committed it is immutable except via authorized events or explicit supported redesign; an initial runtime value can be supplied only if its component schema and genesis policy permit it.
- **S**: specialist-owned symbolic domain or verified derived geometry. Request constraints may narrow its domain; only the specialist provides a witness, and the coordinator validates the joint plan. Do not independently store conflicting G and S versions of the same value.
- **W**: authoritative World fact/component/event with revision, validity time and appropriate provenance; generator reads existing facts only. New initialization is explicitly checked. No setter in an LLM rule.
- **R**: read-only computed projection or observation; unknown unless appropriate evidence exists. Do not persist a second authoritative copy.
- **A**: action/camera/director argument or temporal objective. Not a persistent generation property by default. Action scheduler, authority, runtime evidence and barriers govern actual outcomes.

Notation: u = normalized real [0,1]; int = integer; ref = typed entity/part/registered symbol reference; sets are finite and explicitly complete when quantified; m, kg, s, rad, K, Pa, N, W, J, lm, lux, dB are units; quantities use canonical units and validated conversions. All numbers are finite, ranges nonempty, enums open through registration, positive dimensions strictly positive except where absence is represented by an optional part or explicit 0 domain. Bounds in tables are domain constraints, not defaults. A range, exact value, set or unknown follows the existing Domain contract. Optional absent, explicit none, unknown, unsupported, provisional and committed are distinct. A zero is never an automatic substitute for unknown.

Every concrete schema must declare stable ID/version, applicable types/traits, domain, unit and metric, storage owner/lifetime, initialization permission, mutability, context inheritance policy, default and provenance policy, validation/evidence adapter, provider bindings, discovery description and migration compatibility. For compound records, register typed child fields and validate them as a unit; don't accept opaque JSON with invented keys. Examples: color is linear RGB triplet in [0,1] with explicit color-space conversion; weighted distributions have nonnegative finite weights and normalize only where declared; a rigid transform is translation in m + normalized quaternion + declared frame; a port has role, transform, profile version, supported modes and tolerances; an orbit model declares epoch, parent frame, size, eccentricity and orientation; a material slot map has stable part role and material ref. Scope, budgets, seeds, revision/job fencing, provider version, runtime handles and renderer quality are existing orchestration metadata, not authorial object traits.

### 2.2 Defaults and context channels

Default policy for an unspecified applicable design parameter: derive from an eligible context channel or ordinary guarded rule; otherwise choose a compatible provider family and provider-advertised range/default. Hard values intersect. Soft goals rank. If no supported value can be obtained, fail or return authorized pending; don't invent a number. No blanket inheritance. A child receives only declared context with provenance.

| Channel | Eligible defaults | Never copied implicitly |
| --- | --- | --- |
| Region/civilization | era, climate, cultural conventions, available materials/technology | intrinsic mass, owner, live weather |
| District/building design | palette, style, construction traditions, furniture preferences | child dimensions, ownership, physics |
| Manufacture/origin | intrinsic design/material defaults at creation | current location, current holder |
| Owner/organization | economic preferences, heraldic motif, access-policy proposal | cost equals wealth, authorization by appearance |
| Live environment | gravity, weather, observed illumination/temperature as bounded inputs | reassignment of committed design |
| Explicit director scope | local overrides of replaceable effects and hard/soft requirements | immutable constraints, facts, actions or unrelated scopes |

Within a declared channel use the semantic plan's scope/source priority then specificity. Equal incompatible defaults diagnose ambiguity; hard conflicts diagnose contradiction. Preserve immutable roots and reversible guarded supports. A style preference can be deliberately anomalous, while explicit hard technology/material rules still apply unless their own permitted scope is replaced. Hard numerical requirements need measurable realization; subjective style may be soft or require an explicit verified trait.

### 2.3 Authoring, discovery and normalization

No second language: trusted TypeScript authors construct the existing AST; director uses validated versioned JSON with the same semantics. Discovery filters relevant type/operation/property/role/capability schemas, units, mutability, local rule/effect IDs, candidate providers and evidence levels from the pinned catalog. Expose semantic names, not arbitrary private mesh controls. Optional direct provider parameter requests must use a discovered, versioned parameter path, with the same constraints and validation; no raw provider code. Studio can generate forms from schemas, support range/unit/enum/ref selectors, show inherited values and provenance, and let authors inspect actual result values. Do not send the entire catalog to the LLM on every scene.

Illustrative schema (not frozen TS API):

```ts
property("core:seatHeight", {
  appliesTo: "core:Seat",
  domain: range(0.1, 2.5, "m"), // example provider domain; not a universal limit
  owner: "generation", lifetime: "intrinsic",
  inherit: "none", default: "provider-or-rule",
  meaning: "seat contact elevation above support plane",
  evidence: "seatContactGeometry"
});
```

A specialist may accept a wider compatible domain in a giant or miniature seat pack; the example range is a provider fixture only, never a type invariant. The registration distinguishes a request domain from the provider's actual accepted range. If a request says "chair twice as tall as this table", compile an arithmetic relation over typed measurements; do not invent a special property for that sentence.

### 2.4 When to add a property

Add a registered key only when a director, rule, solver, mechanic or test needs to distinguish independently variable semantics. Reuse existing properties with the same meaning/units/lifetime; don't create TavernChairHeight and CastleChairHeight. Use a relation for another identity, type for classification, capability for executable behavior, part for contact, derived metric for computable facts, and an action argument for a temporary intention. An independent useful control may be represented in a shared group rather than a new flat field on every object. Builder-private tuning (mesh segments, triangulation, UV packing, noise octaves, tessellation) remains private unless a stable artistic or performance contract requires exposure. No universal requirement to materialize every property.

### 2.5 Discovering setting-specific vocabulary

A setting pack exports namespaced types, guarded rules, design families, exact design editions, optional named subjects and eligible provider operations. Setting/continuity qualifies design context. A design key is a catalog reference, a subject binding is a World reference, and a label or localized alias is discovery text. These use the existing typed values, role bindings and versioned manifest. They add no mandatory fields to the 449-entry baseline.

For example, discovery under a Star Wars pack can return a stormtrooper type with compatible armor designs, a Venator class with several allowed hull markings, and the Millennium Falcon subject with its exact design. A request for a generic patrol in that setting can derive stormtrooper roles through an eligible pack rule. A hard request for two Venators uses two distinct entity bindings. Another setting may export an identically labelled “guard” without entering this search. Discovery returns applicability, era/edition, permitted variability and evidence levels for each candidate. Ambiguous aliases return qualified alternatives. See [selection and subject identity](SEMANTIC_LAYER_PLAN.md#521-resolving-a-setting-design-and-named-subject) and [B15](BUILDER_ARCHITECTURE_PLAN.md#121-builder-regression-gates).

## 3. Cross-domain semantic properties

### 3.1 Identity, classification and authorial context

These are semantic declarations or reference properties, not a universal record allocated on every entity. The first three keys refer to the existing Entity contract rather than duplicate properties.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `id` | ID · W | Stable identity across scenes, saves and residency | Identical-looking twins or props must remain distinguishable |
| `typeDomain` | type set · G/W | Candidate semantic types, selected membership on commit | Allows abstract requirements and inverse discovery without guessing a concrete builder |
| `status` | provisional/committed · W | Whether the binding is published | Prevents branch choices being mistaken for facts |
| `name` | text · G/W | Display or diegetic name | Named locations and people must be found independently of type |
| `roles` | ref set · G/W | Contextual roles such as bartender, witness, passenger | A character can change jobs without changing type or identity |
| `tags` | registered symbol set · G/W | Searchable non-functional descriptors | Story motifs and classifications need not become subclasses; tags do not prove capability |
| `origin` | ref(Location) · G/W | Place of origin or manufacture | A foreign object retains its origin after moving |
| `culture` | ref(Culture) · G/W | Cultural affiliation or design tradition | Architectural style and social conventions are not fixed by coordinates |
| `civilization` | ref(Civilization) · G/W | Civilizational context | Distinct societies may share an era and technology |
| `era` | ref(Era) · G/W | Historical or fictional period | Director can contrast historical periods without forcing one technology |
| `technology` | symbol set · G/W | Available or required technologies | A medieval-looking object can have advanced mechanics; era is not proof |
| `language` | ref set · G/W | Language association where applicable | Signs and speech need independently selectable language |
| `designContext` | ref or immutable snapshot · W | Resolved intrinsic design provenance | Moving an object must not restyle it |
| `contextParent` | ref · G/W | Declared acyclic default source | Physical containment is not necessarily design inheritance |
| `owner` | ref · W | Legal or narrative ownership, projection of owns | Possession and legal ownership can differ |
| `manufacturer` | ref · G/W | Maker or organization | Manufacturing origin matters for clues and coherent product families |
| `creationTime` | world time · W | Authorized time of existence | Mystery evidence cannot appear retroactively without causal permission |
| `validInterval` | world interval · W | When a fact holds | History and current truth must be queried separately |
| `recordedAt` | world revision/time · W | When the fact was recorded | Late discovery is not the same as late creation |
| `provenance` | record · W | Source, authority and derivation/evidence reference | Allows explanations, replay and causal consistency |
| `importance` | u · G | Authorial significance for quality and planning | A hero prop needs detail without making all props equally costly; never changes truth |

### 3.2 Aesthetic and material design

Open style dimensions are independent typed properties, not coordinates of a mandatory vector. The listed names are baseline registrations; style mappings are provider/pack rules. Unless explicitly required, these are inherited defaults or soft targets, not hard physical restrictions.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `gothic` | u · G | Pointed arches, verticality, Gothic decorative vocabulary | Lets a single chair or building mix Gothic with unrelated motifs |
| `futuristic` | u · G | Forward-looking silhouette and visual motifs | Allows modern-looking design without asserting electronics |
| `royal` | u · G | Ceremonial prestige and courtly forms | Distinguishes regal design from actual price or owner |
| `medieval` | u · G | Medieval visual vocabulary | Makes historical appearance independent of historical technology |
| `renaissance` | u · G | Classical proportions and Renaissance ornament | Separately controls a common historical design language |
| `industrial` | u · G | Exposed construction and utilitarian visual motifs | Industrial style may coexist with luxury or futuristic elements |
| `rustic` | u · G | Handcrafted rough natural motifs | Allows rustic objects in otherwise refined settings |
| `modern` | u · G | Modern visual design motifs | Independent of futuristic or contemporary technology |
| `minimalist` | u · G | Reduced visual complexity and clean forms | A futuristic object may instead be heavily ornate |
| `organic` | u · G | Curved or biomorphic form language | Supports natural, alien and sculptural designs |
| `brutalist` | u · G | Massive geometric forms and exposed material | Distinguishes visual mass from actual structural strength |
| `fantasy` | u · G | Fantastic visual motifs | Fantasy appearance does not imply magical ability |
| `artDeco` | u · G | Geometric ornament and period motifs | Provides recognizable combinations without new builders |
| `luxury` | u · G | Perceived visual opulence | A cheap imitation may appear luxurious |
| `ornament` | u · G | Amount of decoration | Supports ornate minimalist contrast and local adjustments |
| `craftsmanship` | u · G | Finish precision and perceived workmanship | Separates expensive material from skill of fabrication |
| `wear` | u · G/W | Visible usage wear at a revision | An old object can be pristine or a new object visibly distressed |
| `dirt` | u · G/W | Visible soiling | Damage and dirt require distinct appearance/actions |
| `damageAppearance` | u · G/W | Visible damage severity | Not equivalent to actual integrity or health |
| `colorPalette` | color set/weighted record · G | Allowed/preferred colors | Director can identify a prop by color without specifying material |
| `pattern` | registered symbol or asset ref · G | Surface motif, stripes, heraldry etc. | Recognizable patterns cannot be expressed by a single color |
| `surfaceFinish` | symbol e.g. matte/polished · G | Visual finishing treatment | Same material can look rough or reflective |
| `material` | ref(Material) or typed slot map · G | Actual substance per semantic part | Physical and visual rules need substance, not style labels |
| `cost` | quantity with currency ref · G/W | Price or economic value in declared context | Affordability is distinct from ornament and wealth |
| `wealth` | quantity with currency or scoped index · G/W | Economic resources of actor/organization | A rich owner can inhabit a poor-looking room |
| `condition` | registered state · G/W | Intact, worn, ruined, under repair etc. | Conditions change applicability of population and operability rules |

### 3.3 Shared physical and geometric inputs

G inputs are solver-controlled only before commitment (or explicitly authorized initialization); S fields are specialist-owned. A size vector is three independent lengths, not a scale transform of an arbitrary mesh. Units and applicability are declared per type.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `width` | m > 0 · G/S | Extent along declared local width axis | Determines fit through openings and parcels |
| `depth` | m > 0 · G/S | Extent along local depth axis | Equal widths do not imply equal footprints |
| `height` | m > 0 · G/S | Vertical/local height extent | Needed for headroom, silhouettes and stacked spaces |
| `shapeFamily` | symbol · G | Coherent structural/topological alternative | Cannot average incompatible support structures or topologies |
| `symmetry` | symbol or axis set · G | Required symmetry constraints | Asymmetric props or buildings are legitimate directed designs |
| `thickness` | m > 0 · G/S | Thickness of structural layer or part | Envelope and interior volume differ; collision and strength depend on it |
| `radius` | m > 0 · G/S | Circular/cylindrical feature size | Circular fit and curvature cannot be inferred from arbitrary box dimensions |
| `curvature` | 1/m or curve profile · G/S | Shape bending along declared curve | Allows arched, straight and winding forms at equal dimensions |
| `edgeRadius` | m >= 0 · G | Edge rounding | Controls contact and visual silhouette independently of size |
| `position` | Point in frame · S/W | Actual placement or hard anchor | Narrative spatial relationships need concrete witnesses |
| `orientation` | rotation in frame · S/W | Actual local orientation | Facing, contact and directional scenes depend on it |
| `frame` | ref(Frame) · S/W | Coordinate reference for geometry and motion | Coordinates of moving ships and planetary surfaces are not comparable directly |
| `footprint` | Region · S | Actual or conservative horizontal extent with evidence level | Avoids using center points for parcel fit or collision |
| `bounds` | Volume · S | Spatial extent with declared bound guarantee | Streaming, clearance and broad-phase tests need safe envelopes |
| `clearance` | m or Volume by role · G/S | Required free space around interfaces or actors | A chair may physically fit but be impossible to approach |
| `mass` | kg >= 0 · G/S | Physical mass | Mobility and support depend on mass, not apparent size |
| `massDistribution` | center of mass and inertia · S | Mass layout in body frame | Balance and rotational physics cannot use total mass alone |
| `density` | kg/m³ > 0 · G | Material mass per volume | Allows light and dense materials with equal shape |
| `loadLimit` | N >= 0 · G/S | Supported force under declared load case | A decorative surface is not necessarily safe to stand on |
| `friction` | coefficient >= 0 · G | Contact sliding resistance | Movement and stability depend on surface contact, not appearance |
| `restitution` | u · G | Collision rebound coefficient | Stone, rubber and cloth behave differently |
| `rigidity` | registered mechanical model or Pa · G | Resistance to deformation | Allows soft or flexible parts independent of weight |
| `collisionMode` | symbol · G | Solid, trigger, noncolliding, compound etc. | Visible and traversable geometry need distinct semantics |
| `mobility` | symbol · G | Fixed, movable, articulated, carried etc. | World actions require explicit physical constraints |
| `integrityMax` | positive quantity · G | Maximum structural integrity if modeled | Damage needs an independent capacity |
| `integrity` | same quantity · W | Actual remaining structural integrity | Visible damage does not establish ability to carry load |
| `temperature` | K >= 0 · G/W | Physical temperature at time of observation | A hot prop can be unsafe to grasp even if it looks normal |
| `flammability` | typed material response · G | Whether and how material can burn | Appearance alone cannot authorize combustion |
| `waterResistance` | registered rating/model · G | Resistance to water or pressure | Flooded scenes require actual protection contracts |
| `opacity` | u · G | Visible-light opacity | Glass and opaque material may share dimensions |
| `roughness` | u · G | PBR microfacet roughness | Reflectivity detail differs from surface color |
| `metalness` | u · G | PBR metalness of rendered surface | A metallic look alone is not proof of bulk metal |
| `emissiveColor` | linear RGB · G | Color of luminous surface | Needed for directed neon, screens and magical visual effects |
| `emissiveIntensity` | nonnegative renderer-calibrated scalar · G | Visual emission strength | Glow is not an actual lighting capability without an emitter |

**Material and appearance domain extension.** [Materials Plan §3](MATERIALS_PLAN.md#3-public-semantics-and-material-parameter-vocabulary) specifies the registered slot-scoped substance/construction, surface treatment, intrinsic baseColor/tint, pattern, finish, physical/optical and optional PBR inputs. Reuse existing material/colorPalette/roughness fields with explicit scopes and aliases; do not introduce duplicate authoritative values. Add shared design-set role bindings, match/copy-except predicates and typed exceptions using the existing semantic IR and context authority (see [§4](MATERIALS_PLAN.md#4-design-cohesion-inheritance-and-deliberate-contrast)).

### 3.4 Functionality, condition, parts and runtime

These properties are reusable components or projections, only present when the entity supports the corresponding schema. A capability requirement is a typed contract and evidence level, not a scalar in a functionality vector.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `capacity` | integer or typed quantity · G | Maximum occupancy, payload or storage of declared kind | Count and mass are independent constraints; capacity is not occupancy |
| `occupants` | complete scoped ref collection · W | Actual occupants of an entity/part | Free seats cannot be inferred from design capacity |
| `openFraction` | u · W | Actual articulated opening fraction | Partially open and fully closed require distinct actions |
| `locked` | bool · W | Actual access lock state | Closed is not locked |
| `lockKind` | symbol · G | Mechanism family and compatible credentials | A key, code and biometric reader have different contracts |
| `credentialPolicy` | typed access relation · G/W | Which credentials/actors are authorized | A lock may be operable yet inaccessible to a particular actor |
| `sealed` | bool · W | Whether container seal is intact | Openability and tamper evidence are different |
| `powered` | bool/unknown · W | Actual power availability or switch condition as declared | An installed capability may not currently work |
| `powerDemand` | W >= 0 · G | Operating electrical power requirement | A powered device may exceed supply capacity |
| `powerSupply` | W >= 0 · G/S | Maximum compatible power output | Supply is independent of stored energy |
| `energyCapacity` | J >= 0 · G | Maximum stored energy | Needed for endurance independent of power |
| `energy` | J >= 0 · W | Actual stored energy | A battery may be installed but empty |
| `fuelType` | symbol · G | Compatible fuel substance | Fuel quantity alone does not establish compatibility |
| `fuelCapacity` | L or kg · G | Tank capacity for declared fuel | Determines endurance and fit |
| `fuelAmount` | matching quantity · W | Actual remaining fuel | Travel must check current resources |
| `efficiency` | u or typed performance curve · G | Conversion efficiency for declared process | Equal fuel capacities yield different ranges |
| `state` | versioned component-specific enum · W | Current state of a machine/interaction | Open fraction, lock and operating modes cannot all be one boolean |
| `interactionRange` | m >= 0 · G/S | Required distance from declared contact part | Actor reach differs from object-center proximity |
| `operatingLimits` | typed ranges · G | Allowed loads, temperature, speed etc. | A capability must expose the domain where it works |
| `partKey` | symbol · S/W | Stable local semantic part identifier | Mesh indices change across LOD and restore |
| `partRole` | symbol · G/S | Function of the part: grip, seat, connector etc. | Discover compatible contact and attachment targets |
| `partTransform` | rigid transform · S/W | Part-local pose in owning frame | Animation and placement need actual coordinates |
| `contactShape` | Point/Region/Volume · S | Support, grip or occupancy geometry | An anchor point is insufficient to prove usable contact |
| `portProfile` | versioned record · S | Typed interface dimensions, directions, tolerances and modes | Independent builders must join without private assumptions |
| `capabilityBinding` | typed contract and evidence ref · W | Actual implementation, required parts/components and versions | Prevents fabricated support flags |
| `availability` | status + reason · R | Present resource/implementation readiness | Supported but unloaded is not executable |

## 4. World, geography and architecture parameter groups

### 4.1 Universe, star system, planet and space environment

Providers: SpaceRegionLayout, Star, Planet, OrbitalLayout, Atmosphere, PlanetSurface/Terrain. Space scenes may have no planet. Numeric ranges are physical/fictional domain choices, not fixed Earth assumptions.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `physicalLawSet` | ref/version · G | Registered mechanics and constants for this setting | Allows alternate physics only through implemented contracts, not rule bypass |
| `worldScale` | m or named spatial scale · G | Scale of planned astronomical frame | Prevents mixing local centimeters and astronomical extents |
| `stellarCount` | bounded int · G | Number of stars in the requested system | Supports binaries and lone stars |
| `stellarMass` | kg > 0 · G | Star mass if orbit/gravity modeled | Luminosity does not determine all orbital constraints |
| `stellarLuminosity` | W >= 0 · G | Radiant output | Controls illumination independently of mass |
| `stellarSpectrum` | temperature K or registered spectrum · G | Spectral color/energy distribution | Supports red stars and other illumination |
| `planetCount` | bounded int · G | Requested orbital bodies | No need to instantiate all possible bodies |
| `planetRadius` | m > 0 · G | Reference radius | Defines surface scale and curvature |
| `planetShape` | symbol · G | Sphere, oblate, artificial etc. | Non-spherical settings require compatible spatial providers |
| `surfaceGravity` | m/s² >= 0 · G/S | Local gravity magnitude/profile | A planet's radius alone does not determine walking/falling |
| `gravityDirection` | field or unit vector · S | Local down direction | Rotating/artificial habitats and irregular bodies need explicit direction |
| `orbitalElements` | typed orbit record · G/S | Orbit geometry and epoch if simulated | Supports time-varying positions and rendezvous |
| `rotationPeriod` | s > 0 or no rotation · G | Sidereal rotation | Controls day/night independently of orbit |
| `axialTilt` | rad · G | Axis relative to orbital frame | Controls seasonal light pattern |
| `atmosphereComposition` | normalized fractions · G | Gas species and fractions | Breathability cannot be inferred from pressure alone |
| `surfacePressure` | Pa >= 0 · G | Atmospheric pressure at reference surface | Vacuum and thin air require different mechanics |
| `atmosphereHeight` | m >= 0 · G | Atmosphere extent/profile | Determines aerial/space transition |
| `seaLevel` | m in datum · G/S | Reference water elevation | Shared terrain and water providers need a common datum |
| `oceanCoverage` | u · G | Target fraction of surface water in bounded plan | Allows desert/ocean planets without explicitly drawing all oceans |
| `landmassScale` | m > 0 · G | Characteristic continent/island size | Equal ocean coverage may have different land distribution |
| `biomeWeights` | normalized weighted symbols · G | Distribution of biome families for planning scope | Allows alien or mixed biomes without a fixed global vector |
| `radiation` | Gy/s or typed hazard · G/W | Exposure field if modeled | Vacuum and radiation are separate hazards |

### 4.2 Region, terrain, climate, water and vegetation

Providers: RegionLayout, TerrainSurface, River, Lake, ForestDistribution, Tree, Rock, GroundCover. Fields and regional plans own shared continuity; chunk jobs only materialize declared slices.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `regionShape` | Region/Volume · G/S | Required spatial envelope | Allows bounded or irregular terrain requests |
| `elevationRange` | m range · G | Minimum/maximum planned elevations | Controls plains vs high mountains |
| `relief` | m >= 0 · G | Characteristic local elevation variation | Equal altitude ranges may yield very different landscapes |
| `terrainRoughness` | u · G | Small-scale height variation | Controls walkability and look independently of relief |
| `terrainFeatureScale` | m > 0 · G | Characteristic wavelength of terrain forms | Separates broad hills from small bumps |
| `slopeLimit` | rad range · G/S | Allowed slope for designated use | Buildings and roads need feasible grade |
| `soilType` | ref(Material) · G | Surface/ground composition | Supports biome compatibility and structural foundation |
| `soilMoisture` | u or volumetric fraction · G/W | Water in soil | Vegetation depends on soil, not merely rainfall |
| `temperatureRange` | K range · G | Climate envelope | Hot deserts and cold deserts have different conditions |
| `precipitationRate` | m/s or mm/year · G/W | Precipitation climate or observation, separate registered keys | Controls water/vegetation; current rain not annual average |
| `humidity` | u · G/W | Relative humidity for declared environment | Fog/comfort and moisture differ from rainfall |
| `windVelocity` | m/s vector · G/W | Air movement field | Trees, smoke, flight and sound need direction and speed |
| `snowCoverage` | u · G/W | Fraction of scoped ground covered by snow | Snow may be patchy independent of temperature |
| `vegetationDensity` | count/m² · G | Plant population target in region | Allows dense forest or sparse woodland without explicit objects |
| `canopyCoverage` | u · G/S | Target/actual crown-covered area | Many saplings and few old trees give different cover |
| `speciesWeights` | weighted type set · G | Plant/animal mix for bounded population | Diverse forests require more than density |
| `vegetationAgeRange` | time range · G | Age distribution for plants | Affects mature appearance independently of species |
| `treeTrunkRadius` | m > 0 · G | Trunk size | Needed for obstacles and contact; independent of crown |
| `treeCrownWidth` | m > 0 · G | Canopy span | Controls shade, collision and spacing |
| `branchDensity` | count/m or normalized · G | Branch distribution | Defines silhouette and potential climb contacts |
| `foliageDensity` | u · G | Leaf fullness | Season and tree condition vary independently of branch count |
| `rootExtent` | m > 0 · G/S | Root influence area if modeled | Path and foundation constraints depend on roots |
| `rockShape` | symbol · G | Boulder, slab, spire etc. | Affects support and silhouette beyond bounds |
| `rockFracture` | u · G | Crack/fragment complexity | Supports weathered or pristine rocks |
| `groundCoverMix` | weighted type set · G | Grass, moss, gravel, litter etc. | Same biome supports different ground surfaces |
| `riverCenterline` | Path · S | Canonical channel route | Must continue across chunks and define crossings |
| `riverWidth` | m profile > 0 · G/S | Water/channel width along route | Bridge span and shoreline depend on local width |
| `riverDepth` | m profile >= 0 · G/S | Channel depth | Boat clearance and ford feasibility need depth |
| `riverDischarge` | m³/s >= 0 · G/S | Flow rate if hydraulics modeled | Width alone does not determine current |
| `flowVelocity` | m/s vector field · S/W | Actual or certified water current | Swimming and navigation require speed/direction |
| `bankSlope` | rad range · G/S | Shore inclination | Embankments, access and scenery need bank geometry |
| `waterLevel` | m in datum · S/W | Actual surface height | Flooding and crossings depend on shared datum |
| `lakeShape` | Region · G/S | Lake outline | Allows islands, shoreline and irregular reservoirs |
| `lakeDepth` | m profile · G/S | Bathymetric depth | Shallow vs deep lake supports different traversal |
| `waterClarity` | m visibility distance · G/W | Underwater visibility | Water color alone does not predict perception |
| `waveHeight` | m >= 0 · G/W | Wave amplitude/statistic | Boats and camera need roughness of water motion |
| `wavePeriod` | s > 0 · G/W | Typical wave cycle | Same height can give different motion |
| `tideRange` | m >= 0 · G | Water level variation if modeled | Ports and low land can be time-dependent |

### 4.3 Settlement, district, infrastructure and transport network

Providers: SettlementLayout, DistrictLayout, TransportNetworkLayout, RoadSegment, Junction, BridgeStructure, RailSegment, Port, AirRoute, utility-network specialists. Regions are not forced into grids; use shape, graph and field primitives.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `settlementKind` | symbol · G | Village, town, city, outpost etc. | Different morphology and service defaults without hardcoding genres |
| `populationTarget` | bounded int or scoped density · G | Population planning target, not actual loaded NPC count | Supports large cities without spawning every resident |
| `buildingDensity` | count/m² or coverage ratio · G | Target built density with explicit metric | Separates compact and spread settlements |
| `districtMix` | weighted land-use symbols · G | Desired residential, industrial, commercial etc. | Controls functional zoning without specifying every building |
| `landUse` | symbol · G | Use of particular parcel/district | Prevents incongruous default placements while allowing overrides |
| `plotArea` | m² > 0 · G/S | Parcel area | Floor area does not establish site fit |
| `plotSetback` | m >= 0 · G/S | Separation from road/boundary | Provides sidewalks, firebreaks and access |
| `heightLimit` | m >= 0 · G | Allowed building height in scoped zone | Enables skyline constraints independent of density |
| `streetPattern` | symbol · G | Organic, radial, grid, hierarchical etc. | Road topology is a coherent alternative, not a random style scalar |
| `streetConnectivity` | u or graph target · G | Desired route redundancy/connectivity | Density alone cannot prevent isolated districts |
| `roadClass` | symbol · G | Trail, street, highway, service lane etc. | Width, modes and grade defaults depend on function |
| `routeModes` | registered set · G | Pedestrian, wheel, rail, boat, flight etc. | Geometric connection does not prove every travel mode |
| `roadWidth` | m > 0 · G/S | Usable cross-section width | Vehicles, paths and bridge ports need consistent dimensions |
| `laneCount` | positive int · G | Traffic or directional lanes | Same width may support different traffic layout |
| `laneWidth` | m > 0 · G | Individual lane width | Road class does not guarantee fit for specific vehicle |
| `gradeLimit` | rad or ratio · G | Maximum longitudinal grade | Terrain fitting must respect travel capability |
| `turnRadiusMin` | m > 0 · G/S | Minimum allowed curve radius | Trains and vehicles cannot use arbitrary bends |
| `sidewalkWidth` | m >= 0 · G | Walkable adjacent space | A road may not provide pedestrian access |
| `crossSection` | versioned port/profile · G/S | Surface, lanes, shoulder, clearance and elevations | Required for interoperable independent segment/bridge packs |
| `junctionKind` | symbol · G | Intersection, merge, roundabout, transfer etc. | Projected crossings need not connect |
| `trafficDirection` | symbol/graph arc set · G/W | Permitted direction of traversal | One-way travel cannot follow an undirected graph |
| `speedLimit` | m/s >= 0 · G/W | Permitted operational speed | Safety and travel-time requests differ from vehicle maximum speed |
| `verticalLevel` | frame and elevation interval · S | Actual deck/track level | Stacked roads may cross in XZ without collision or connection |
| `bridgeSpan` | m > 0 · G/S | Distance to bridge supports/ends, by family | River width does not alone determine span |
| `bridgeDeckWidth` | m > 0 · G/S | Usable deck width | Required route modes and port compatibility need width |
| `bridgeClearance` | m >= 0 · G/S | Free height/width below or above deck, by mode | Boat, pedestrian and overhead constraints differ |
| `bridgeSupportType` | symbol · G | Arch, beam, suspension, floating etc. | Structural alternatives require different supports and envelopes |
| `railGauge` | m > 0 · G | Track gauge | Train compatibility cannot be inferred from rail label |
| `platformHeight` | m >= 0 · G/S | Boarding surface elevation | Vehicle entry must align with platform |
| `platformLength` | m > 0 · G/S | Usable train/boarding length | A stop may not fit a full vehicle |
| `dockDepth` | m >= 0 · S | Navigable depth near berth | A visible dock does not guarantee docking |
| `utilityKind` | symbol · G | Water, power, sewer, communications etc. | Infrastructure connection types must not be mixed |
| `utilityCapacity` | typed flow/power quantity · G/S | Transfer limit of network edge | Connectivity alone does not guarantee service |

### 4.4 Building shells and structures

Providers: BuildingShell, Roof, Wall, Floor, Foundation, BuildingLayout. Building functions such as tavern, hospital, castle or station are semantic types/rules selecting the same compatible providers, not mandatory one-per-use monoliths.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `buildingUse` | symbol/type set · G | Residential, hospitality, defense, commercial etc. | Layout must support intended function rather than facade alone |
| `floorCount` | positive int · G | Above-ground levels | Controls vertical topology independently of facade style |
| `basementCount` | int >= 0 · G | Below-ground levels | Underground space needs separate depth and access constraints |
| `floorHeight` | m range/profile · G | Floor-to-floor spacing | Overall height alone does not establish usable headroom |
| `floorArea` | m² · S | Gross/usable area with metric declared | Capacity and room packing need actual area |
| `buildingFootprint` | Region · G/S | Actual plan envelope | Nonrectangular and L-shaped buildings cannot be represented by width only |
| `structuralSystem` | symbol · G | Frame, masonry, shell, timber etc. | Determines compatible spans and openings |
| `foundationKind` | symbol · G | Slab, piles, stepped, floating etc. | Terrain slope and substrate require different supports |
| `foundationDepth` | m >= 0 · G/S | Support penetration/underbuilding extent | Conflicts with caves, utilities or water |
| `roofKind` | symbol · G | Flat, gable, hip, dome, vaulted etc. | Roof topology and interior headroom differ |
| `roofPitch` | rad · G | Sloped roof angle | Same roof family may have varying silhouette and clearance |
| `roofOverhang` | m >= 0 · G | Projection beyond wall | Prevents overlaps and enables weather protection |
| `wallThickness` | m > 0 · G | Shell/partition thickness by wall role | Rooms and openings depend on remaining interior area |
| `wallMaterial` | ref(Material) · G | Structural wall material | Visual finish is not structural substance |
| `facadeMaterial` | ref(Material) · G | Exterior finish/cladding | A building may look stone while structurally steel |
| `facadeModuleWidth` | m > 0 · G | Repeated bay width | Windows and facade geometry must align with floor layout |
| `windowRatio` | u · G | Target glazed wall fraction | Lighting/privacy differs with same number of floors |
| `entranceCount` | bounded int · G | Number of usable entrances | Needed for access, escape and directed choreography |
| `accessibilityModes` | registered set · G | Modes supported by entrances and circulation | A staircase is not a wheelchair route |
| `balconyCount` | bounded int · G | Required balconies | Provides exterior staging and distinct anchors |
| `ceilingKind` | symbol · G | Flat, vault, beam, suspended etc. | Sets headroom, visible structure and mounting anchors |
| `fireResistance` | typed rating/time · G | Resistance under declared fire model | Only actual supported mechanics justify survival claims |
| `pressureRating` | Pa >= 0 · G/S | Rated differential pressure for sealed structure | Submerged/space structures require more than walls |

### 4.5 Rooms, interiors, dungeons, caves and portals

Providers: InteriorLayout, RoomPartition, Corridor, Stair, CaveVolume, DungeonLayout, Tunnel, Shaft, TerrainOpening. Same semantic constraints for spaceship rooms, offices, caves and bunkers; different geometry specialists.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `roomUse` | symbol/type set · G | Kitchen, bedroom, hall, cell, cockpit etc. | Drives functional child obligations without a bespoke core branch |
| `roomCount` | bounded int by type · G | Required room multiplicities in closed scope | A building envelope is not a guarantee of required rooms |
| `roomArea` | m² range · G/S | Usable room area | Furniture layout and occupancy need space |
| `roomAspect` | positive ratio range · G | Allowed proportions | Equal areas may have unusable narrow shapes |
| `ceilingHeight` | m > 0 · G/S | Free headroom | Floor height includes structure and services |
| `corridorWidth` | m > 0 · G/S | Clear path width | Supports actor/vehicle passing, furniture and evacuation |
| `adjacencyGraph` | Graph · G/S | Desired/verified room relationships | Requires adjacency without fixed coordinates |
| `accessGraph` | Graph with transition refs · S | Actual usable circulation | Adjacency does not prove access through walls |
| `privacyLevel` | u or access policy · G/W | Desired seclusion or actual access policy as separate keys | Bedroom and public hall can require different access |
| `daylightTarget` | lux or normalized preference · G | Desired natural illumination | Placement of windows and openings can be constrained |
| `acousticIsolation` | dB under declared metric · G/S | Sound attenuation between spaces | A locked room may not be acoustically private |
| `stairWidth` | m > 0 · G/S | Usable stair width | Determines passage and contact |
| `stepRise` | m > 0 · G/S | Vertical step increment | Actor locomotion limits matter |
| `stepRun` | m > 0 · G/S | Horizontal tread depth | Stair slope and usable foot contact matter |
| `landingSize` | m² or Region · G/S | Free transition platform | Stairs may otherwise terminate into obstruction |
| `shaftDepth` | m > 0 · G/S | Vertical shaft extent | Needed for elevators, wells and caves |
| `caveVolume` | Volume · G/S | Underground occupancy envelope | XZ-only planning cannot distinguish layered caves |
| `chamberCount` | bounded int · G | Number of rooms/caverns | Supports multi-stage exploration |
| `tunnelWidth` | m > 0 · G/S | Minimum clear horizontal tunnel extent | Route modes and formations must fit |
| `tunnelHeight` | m > 0 · G/S | Minimum clear vertical tunnel extent | Crawling and walking are distinct |
| `tunnelGradient` | rad range · G/S | Allowed tunnel slope | Connected chambers may still be inaccessible |
| `branching` | target degree/distribution · G | Maze branching preference | Linear and labyrinthine layouts differ at equal room count |
| `loopCount` | bounded int · G | Desired graph cycles | Controls alternate paths versus dead ends |
| `deadEndCount` | bounded int · G | Terminal passage count | Useful for exploration and directed traps |
| `coverThickness` | m >= 0 · G/S | Required rock/soil above cave | Avoids unintended surface breaks |
| `openingShape` | Region/Volume · G/S | Terrain/wall penetration geometry | Surface and interior providers must agree on a hole |
| `floodLevel` | m in frame · W | Actual water elevation inside area | Flooded passage may invalidate route witness |
| `portalKind` | symbol · G | Doorway, hatch, boarding interface, magical portal etc. | Different mechanics share typed transition contracts |
| `transitionModes` | symbol set · G | Permitted crossing modes | Graph link may support only certain actors/vehicles |
| `transitionDuration` | s range · G/S | Travel/setup duration contract | Time-sensitive choreography needs a duration, not teleport assumption |
| `transitionTransform` | versioned mapping · S | Source-to-destination frame mapping | Moving and nonlocal locations need executable transitions |

## 5. Object and character builder parameter groups

### 5.1 Doors, windows, barriers and fittings

Object providers: Door, Window, Gate, Hatch, Fence, Railing, Ladder. Reuse width, height, thickness, material, openFraction, locked and portProfile. Frame aperture and actual moving leaf must be measured separately.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `apertureWidth` | m > 0 · G/S | Clear structural opening width | A door leaf's nominal width is not usable passage |
| `apertureHeight` | m > 0 · G/S | Clear opening height | Checks actor/vehicle clearance |
| `openingMechanism` | symbol · G | Hinged, sliding, folding, rolling etc. | Different swept volume and mechanic |
| `hingeSide` | symbol · G | Side and swing orientation | Door may collide with furniture on one side only |
| `openingAngleMax` | rad >= 0 · G/S | Hinge travel limit | A slightly open door might not permit crossing |
| `slideTravel` | m >= 0 · G/S | Sliding movement extent | Wall pocket and passage depend on it |
| `actuationKind` | symbol · G | Manual, electric, hydraulic etc. | Interaction and power dependencies differ |
| `handleHeight` | m >= 0 · G/S | Height of grip point | Child or robot may not reach an otherwise usable door |
| `openingForce` | N >= 0 · G/S | Required actuation force | Supports actor ability or tool requirements |
| `glazingKind` | symbol · G | Transparent, frosted, opaque, layered etc. | Visibility and privacy differ from operability |
| `sillHeight` | m >= 0 · G | Window bottom above reference floor | Needed for views, climbing and furniture |
| `barSpacing` | m >= 0 · G/S | Spacing of fence/railing bars | A small creature may pass a barrier that blocks a human |
| `barrierHeight` | m > 0 · G/S | Effective blocking height | Controls visibility and traversability |
| `rungSpacing` | m > 0 · G | Ladder rung separation | Climbing capability must match contacts |

### 5.2 Furniture and household objects

Object providers: Chair (including appropriate chair families), Bench, Sofa, Bed, Table, Counter, Shelf, Cabinet, Container, Lamp, Mirror, Rug, Curtain, sanitary fixtures. Do not require one provider per style. The same parameter keys are shared wherever their contract is identical.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `seatHeight` | m > 0 · G/S | Seat contact above support plane | Sit pose depends on it, not overall height |
| `seatWidth` | m > 0 · G/S | Usable seat contact width | Actor hip clearance and occupancy |
| `seatDepth` | m > 0 · G/S | Usable seat contact depth | Character thigh support and sit animation |
| `seatCount` | bounded int · G | Independent seating positions | A bench supports multiple people; overall width alone not enough |
| `seatTilt` | rad · G/S | Seat surface angle | Affects support and animation contact |
| `backrestHeight` | m >= 0 · G | Backrest above seat | Controls posture and silhouette |
| `backrestAngle` | rad · G | Backrest tilt relative to seat | Sitting posture independent of height |
| `armrestCount` | int >= 0 · G | Arm support count | Allows asymmetric and armless chairs |
| `armrestHeight` | m >= 0 · G | Arm support above seat | Contact and lateral clearance |
| `baseKind` | symbol · G | Legs, pedestal, sled, cantilever etc. | Defines coherent stability/support topology |
| `legCount` | bounded int · G | Number of actual support legs where applicable | Not meaningful for pedestal or hanging designs |
| `upholsteryMaterial` | ref(Material) · G | Covering material where present | Visual and contact response differs from frame |
| `cushionThickness` | m >= 0 · G | Soft layer thickness | Changes effective seat contact and shape |
| `surfaceHeight` | m > 0 · G/S | Usable table/counter/shelf surface height | Grasp/reach and staging need actual top position |
| `surfaceShape` | Region or family · G/S | Usable top shape | Circular and rectangular packing differ |
| `surfaceUsableArea` | m² · S | Unobstructed support surface area | Nominal width cannot guarantee requested props fit |
| `kneeClearance` | Volume · S | Free volume under table | Seated actor fit must be checked separately |
| `shelfCount` | bounded int · G | Number of shelf levels | Storage configuration beyond cabinet size |
| `shelfSpacing` | m profile · G/S | Free height between shelves | Tall objects may not fit |
| `drawerCount` | bounded int · G | Number of drawers | A clue may be in a particular independently openable drawer |
| `internalVolume` | m³ or Volume · S | Actual storage envelope | Outer dimensions do not establish internal capacity |
| `openingCount` | bounded int · G | Accessible container openings | Different storage access paths require explicit parts |
| `compartmentCount` | bounded int · G | Distinct storage cells | Supports hidden compartments and segregation |
| `sleepingCapacity` | positive int · G | Number of supported lying positions | A bed is not merely a large chair |
| `mattressFirmness` | u or typed force curve · G | Support response for mattress | Distinguishes visual padding from pose support |
| `fabricDrape` | typed material response · G | Cloth hanging/folding characteristics | Curtains and covers may obstruct or reveal |
| `patternScale` | m > 0 · G | Size of repeated surface motif | Same pattern can look different at different scale |
| `mirrorReflectance` | u · G | Reflectance of mirror surface | A reflective visual object may be needed for sight-line scenes |
| `lightOutput` | lm >= 0 · G | Actual emitted visible flux if lighting modeled | Glow texture does not illuminate actors |
| `lightColor` | linear RGB or K · G | Light color or correlated temperature | Sets actual lighting independent of shade color |
| `beamAngle` | rad · G | Emitter spread | Spotlight and ambient lamp differ at equal flux |
| `dimmingRange` | u range · G | Supported controllable brightness | Director may dim light dynamically |

### 5.3 Handheld items, containers, tools, food, devices and plot props

Providers: generic document/Book, Key, Bag, Bottle, Cup, Chest, Tool (coherent families only if algorithms and parts genuinely shared), individual implement providers, Food, Instrument, display and electronic device. Gameplay weapon capabilities are fictional engine contracts; no real construction detail is required.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `itemForm` | symbol · G | Coherent geometry family | A tool's topology differs from a decorative prop |
| `gripCount` | bounded int · G | Number of simultaneous grip sites | Two-handed and one-handed actions differ |
| `gripSize` | m range · G/S | Compatible hand/contact envelope | A handle may exist but not fit an actor |
| `carryMode` | symbol set · G | Hand, pocket, back, container etc. | Inventory capacity does not prove wearable attachment |
| `stackLimit` | positive int · G | Maximum compatible stack | Inventory packing differs from physical volume |
| `contentType` | registered type or ref · G/W | Actual or allowed contents, separate keys | A bottle may contain water or a narrative clue |
| `contentAmount` | typed quantity · W | Remaining contents | Container size does not establish fill |
| `contentCapacity` | typed quantity · G/S | Maximum contents | Prevents impossible initial fill |
| `fillFraction` | u · R | Derived amount/capacity where well-defined | Provides visual state without a second writable fact |
| `documentText` | text or approved content ref · G/W | Diegetic written information | A letter's mesh does not establish its information |
| `documentLanguage` | ref(Language) · G | Language of text | Reading ability depends on language |
| `documentFormat` | symbol · G | Scroll, book, folded letter, screen etc. | Different pages/handling and clues |
| `pageCount` | bounded int · G | Number of pages or logical sheets | Specific pages can matter in story and interaction |
| `legibility` | u or typed condition · G/W | Readability of text under declared conditions | Damage and language are separate from text content |
| `sealKind` | symbol · G | Wax, tape, lock, digital etc. | Different tamper/open mechanics |
| `toolFunction` | registered capability ref set · G | Intended task interface | Find a tool by function, not arbitrary feature similarity |
| `workingPart` | part ref · S | Actual functional contact/end | Must realize cutting, digging, repair or other fictional task |
| `taskEfficiency` | typed rate · G | Supported task throughput | A slow tool may satisfy function but miss duration goal |
| `durability` | typed maximum · G | Wear budget if mechanic exists | Visual quality not task lifetime |
| `remainingDurability` | matching quantity · W | Current task wear budget | A broken tool may be unavailable |
| `effectKind` | registered fictional effect · G | Mechanic's abstract consequence class | Separates visual form from functional effects |
| `effectMagnitude` | typed gameplay quantity · G | Abstract supported strength of effect | Director can constrain fictional outcomes without assuming actual success |
| `effectRange` | m range · G | Supported fictional effect distance | Close and ranged interactions differ |
| `useInterval` | s >= 0 · G | Minimum use cadence if modeled | Action scheduling cannot assume unlimited repetition |
| `consumableKind` | symbol · G | Food, drink, medicine-like fictional item, reagent etc. | Determines registered consume contract |
| `servingSize` | kg/L/count · G | Typical consumed unit | A single prop may serve several actors |
| `nutrition` | typed in-world quantity · G | Food effect if nutrition is modeled | Visual food type alone does not establish effects |
| `freshness` | u · W | Time-scoped food condition | Stored food may become stale without changing identity |
| `devicePorts` | typed port collection · S | Electrical/data/mechanical interfaces | Connected devices require matching protocol and geometry |
| `displaySize` | m dimensions · G | Visible screen area | Readability and staging depend on screen size |
| `displayContent` | approved asset/text ref · W | Actual displayed information | The current message is independent of hardware |
| `signalProtocol` | registered symbol · G | Compatible fictional communication interface | Power does not imply communication compatibility |

### 5.4 Characters, creatures, rigs, clothing and equipment

Providers: CharacterBody, CreatureBody, Hair, Clothing, Equipment, compatible rig/pose providers. Character archetypes and abilities are semantic composition, not an inheritance explosion. Do not infer personality, morality, occupation or ability from body appearance.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `species` | registered type · G | Anatomical/species family | Humans, robots and dragons need distinct rigs and physiology |
| `bodyPlan` | symbol · G | Biped, quadruped, winged, segmented etc. | Topological rig alternatives cannot be linearly blended |
| `age` | time >= 0 · G/W | Age in declared lifetime convention | Appearance and elapsed age need not coincide |
| `apparentAge` | time/category · G | Desired visual age | Disguise and nonhuman aging differ from chronological age |
| `stature` | m > 0 · G | Standing or declared body height | Fit, eye line and motion retargeting |
| `bodyProportions` | typed limb/torso ratios · G | Anatomical proportions | Same stature can need different clothes and animations |
| `bodyMass` | kg > 0 · G | Actor physical mass | Seat and vehicle loads depend on actual weight |
| `build` | u or typed shape dimensions · G | Visual body shape independent of mass | Allows varied silhouettes without inferring ability |
| `skinAppearance` | material/color record · G | Surface appearance of body | Distinct visual identity |
| `faceShape` | typed supported morph controls · G | Facial geometry controls | Recognizable characters require stable facial identity |
| `eyeColor` | color · G | Iris visual appearance | Director can specify recognizable details |
| `hairStyle` | family symbol · G | Hair topology/silhouette | Length and color do not determine hairstyle |
| `hairColor` | color · G | Hair surface color | Separate from hairstyle |
| `hairLength` | m >= 0 · G | Hair extent | Supports independent visual and clothing constraints |
| `voiceProfile` | approved voice/parameter ref · G | Speech timbre and supported voice model | Appearance does not specify how actor sounds |
| `speechLanguages` | ref set · G/W | Languages actor can use | Language ability is not simply cultural association |
| `rigProfile` | versioned contract · S | Skeleton/contact/retargeting capabilities | A visible body may not support requested animations |
| `jointLimits` | rad ranges · G/S | Allowed articulation per joint | Pose and reachable contact must respect anatomy |
| `reach` | m or envelope · S | Reachable interaction space by limb | Stature alone cannot prove hand contact |
| `gaitModes` | registered modes · G | Walking, running, crawling etc. | Locomotion requires actual compatible mechanic |
| `walkSpeed` | max/preferred m/s · G | Walking rate domain | Choreography and route timing require speed |
| `runSpeed` | max/preferred m/s · G | Running rate domain | Not equivalent to walking |
| `stepHeightMax` | m >= 0 · G/S | Maximum supported step rise | Checks stairs and terrain |
| `slopeMax` | rad · G/S | Traversable slope for actor mode | Same path may be inaccessible to some actors |
| `swimSpeed` | m/s · G | Supported swimming rate | Land movement does not imply swimming |
| `flightSpeed` | m/s · G | Supported flight rate | Wings in geometry do not prove flight |
| `flightCeiling` | m or pressure domain · G | Supported flight environment | Altitude and gravity limit actual travel |
| `carryLoad` | N or kg · G | Supported actor payload | Inventory slots alone cannot prove carrying |
| `healthMax` | positive abstract quantity · G | Health capacity if mechanic exists | Initial state and damage outcomes need reference |
| `health` | matching quantity · W | Actual health at time | Narrative injury must be represented as state, not mere visual effect |
| `staminaMax` | typed positive quantity · G | Energy budget for activity | Endurance differs from instantaneous speed |
| `stamina` | matching quantity · W | Current stamina | Tired actor may be unable to execute otherwise supported action |
| `breathingEnvironment` | gas/pressure constraints · G | Supported atmospheric conditions | Space and underwater scenes need life-support compatibility |
| `visionRange` | m range · G/S | Supported perception range under conditions | Distance and visibility need actual observer model |
| `fieldOfView` | rad horizontal/vertical · G | Visual angular range | An actor can miss something behind them |
| `hearingRange` | m or threshold dB · G/S | Hearing sensitivity under declared model | Sound perception is independent of vision |
| `expressionSet` | registered rig/pose set · S | Supported facial/body expressions | A requested smile needs actual pose support |
| `pose` | typed actual pose/state · W | Current body configuration | A generated seat does not make actor sit automatically |
| `emotion` | typed authorial/actor state · W | Current attributed emotion if modeled | Facial expression can portray a different feeling |
| `occupation` | registered role/ref · G/W | Profession or narrative role | A doctor and soldier can share body rig |
| `skillSet` | typed capability proficiency map · G/W | Registered learned abilities | Occupation and visual equipment do not prove ability |
| `inventoryCapacity` | typed slots/mass/volume · G | Carrying and storage limits | Equipment count alone is insufficient |
| `garmentKind` | symbol · G | Coherent garment family | Coat, dress, helmet etc. use different fit rules |
| `garmentSize` | typed measurements · G/S | Compatible body dimensions | A clothing mesh may not fit a selected actor |
| `garmentLayer` | int or symbol · G | Layer ordering | Underwear, armor and coats need nonconflicting layers |
| `coverage` | anatomical region set · G/S | Covered body areas | Protection and costume requirements need explicit coverage |
| `fabricMaterial` | ref(Material) · G | Garment substance | A metallic appearance is not proof of armor |
| `fitEase` | m or ratio by body region · G | Extra garment clearance | Tight and loose clothing animate differently |
| `insulation` | m²K/W or typed rating · G | Thermal protection | Cold scenes require more than garment labels |
| `protection` | typed fictional resistance map · G | Supported hazard/damage protection | Coverage does not establish protection strength |
| `attachmentSlot` | registered part/slot ref · G/S | Equipment mount role | Allows independently authored garments and gear to interoperate |

### 5.5 Vehicles, vessels, aircraft, spaceships and machinery

Providers: CarShell, TrainCar, BoatHull, AircraftShell, SpaceshipShell, VehicleInterior, wheel/bogie/engine/door providers, propulsion and control mechanics. Each vehicle is also a potential moving spatial frame/location.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `vehicleMode` | registered mode set · G | Road, rail, water, air, space or compatible hybrid | Different networks and transitions are required |
| `vehicleLayoutFamily` | symbol · G | Sedan, wagon, truck, carriage, ship layout etc. | Interior and chassis topology cannot be blindly blended |
| `wheelCount` | bounded int · G | Wheels for applicable family | Different contact/support topology |
| `wheelRadius` | m > 0 · G | Wheel rolling radius | Ground clearance and movement geometry |
| `wheelbase` | m > 0 · G | Axle separation | Turning and stability independent of overall length |
| `trackWidth` | m > 0 · G | Lateral wheel separation | Fit and stability |
| `groundClearance` | m >= 0 · S | Actual underside clearance | Terrain and obstacles constrain travel |
| `steeringLimit` | rad · G | Maximum steering articulation | Route curvature feasibility |
| `turnRadius` | m > 0 · S | Certified turning radius | Derived from actual steering geometry; needed by routes |
| `maxSpeed` | m/s >= 0 · G/S | Supported upper speed by mode | Travel planning and chase constraints |
| `accelerationMax` | m/s² >= 0 · G/S | Supported acceleration | Timing and safe movement differ at same top speed |
| `decelerationMax` | m/s² >= 0 · G/S | Supported braking | Stopping distances and action safety |
| `propulsionKind` | symbol · G | Animal, electric, combustion, sail, fictional drive etc. | Determines registered mechanics/resources |
| `propulsionOutput` | W or N by contract · G | Power/thrust envelope | Mass and speed alone do not establish ability |
| `tractionModel` | typed contract · G | Compatible surface/contact model | Road, rail and offroad vehicles differ |
| `cargoCapacity` | kg and/or m³ · G/S | Actual payload/storage capacity | Passenger seats cannot substitute cargo room |
| `passengerCapacity` | bounded int · G/S | Usable supported passenger positions | Seat count must be realized, not decorative |
| `crewRoles` | bounded role declarations · G | Required operators | A vehicle may need driver, pilot or multiple crew |
| `doorCount` | bounded int · G | Usable boarding openings | Entry/exit and multiple choreography routes |
| `interiorClearance` | Volume · S | Usable interior movement envelope | Roof fight, cabin walk and entry need independent tests |
| `couplerProfile` | versioned port · S | Rail/trailer/docking attachment compatibility | Visual alignment is not functional coupling |
| `draft` | m >= 0 · G/S | Submerged hull depth under load | Boat navigation requires local water depth |
| `buoyancyEnvelope` | typed displacement/load domain · S | Supported floating conditions | Hull appearance alone not floatability |
| `wingSpan` | m > 0 · G | Wing extent if applicable | Hangar, docking and flight constraints |
| `flightEnvelope` | typed speed/altitude/gravity limits · G/S | Supported aerial/space movement domain | Aircraft and spaceships require different mechanics |
| `pressureHull` | typed pressure/volume contract · G/S | Sealed habitable envelope | Space shell need not actually hold atmosphere |
| `lifeSupportCapacity` | typed persons/time or flow · G/S | Supported breathable environment service | Cabin seat count does not guarantee survival |
| `dockingPortCount` | bounded int · G | Number of compatible docking ports | Space/ship transfers require actual interfaces |
| `dockProfile` | versioned port · S | Docking dimensions, orientation and transfer modes | Independent spacecraft must interoperate |
| `velocity` | m/s vector · W | Actual translational motion in frame | Scene cuts cannot assume stopped vehicle |
| `angularVelocity` | rad/s vector · W | Actual rotation | Moving-frame interactions depend on spin |
| `navigationMode` | registered state · W | Current operation mode | A hybrid may change mode via authorized action only |
| `machineFunction` | capability set · G | Intended process or service | Allows generators, lifts, robots, pumps by function |
| `inputRequirements` | typed resource/port map · G | Required inputs | A machine can fail despite being visually complete |
| `outputCapacity` | typed rate/quantity · G/S | Supported outputs | Resource planning needs throughput not a boolean |
| `cycleDuration` | s range · G | Process time | Action dependency and timing |
| `jointTravel` | typed angle/length range · G/S | Articulated movement extent | Mechanic cannot animate arbitrary joint poses |

## 6. Runtime, story and cinematic parameter groups

### 6.1 Social, narrative, environment and presentation vocabulary

These are semantic facts/constraints, action arguments or presentation controls (A), not builder geometry. They are useful to directors but never permit arbitrary static changes to runtime or history.

| Property / parameter | Domain · owner | Meaning | Why it is independently needed |
| --- | --- | --- | --- |
| `faction` | ref(Organization) · G/W | Actor affiliation | Social membership differs from clothing and type |
| `relationshipKind` | registered predicate · W | Family, ally, enemy, employer etc. | Plot relationships require independent facts and validity time |
| `socialStatus` | symbol or scoped rank · G/W | Position in society or group | Wealth and authority may differ |
| `authorityRole` | ref or policy · W | In-world permission role | A uniform cannot grant access automatically |
| `knowledge` | typed attributed proposition ref · W | What an actor knows, with provenance/time | Narrative secrecy requires distinction from objective truth |
| `belief` | typed attributed proposition ref · W | What an actor believes, possibly false | A lie cannot overwrite World truth |
| `disclosure` | audience/knowledge projection · W | What player/director view reveals | Hidden evidence must not leak through query projection |
| `weatherKind` | symbol · G/W | Initial or actual weather state | Rain is a temporal observation, not a solver choice after commit |
| `visibilityDistance` | m range · R/S | Actual sight distance under declared model | Fog, light and obstruction affect perception |
| `ambientLight` | lux or calibrated environment value · G/W | Environmental light level | Day/night and indoor scenes need independent illumination |
| `timeOfDay` | world time/phase · W | Current temporal phase | A director needs sunrise/time continuity; cannot resample after commitment |
| `season` | symbol/time-derived · R/W | Season of locale | Controls default foliage/climate but not instant weather |
| `ambientSound` | typed soundscape ref · G/W | Environmental audio layers | Mood and audible evidence separate from visual appearance |
| `cameraSubject` | entity/part ref · A | Target of shot | Tracks identity rather than mesh |
| `cameraFrame` | frame ref · A | World, vehicle or local camera reference | Moving-car shot requires frame stability |
| `shotSize` | symbol or target screen fraction · A | Close-up, medium, wide etc. | Narrative emphasis not equivalent to focal length |
| `cameraFocalLength` | mm > 0 · A | Optical focal length if camera model supports it | Perspective and composition constraints |
| `cameraFieldOfView` | rad · R/A | FOV derived or authoritative per camera model | Avoid independent inconsistent focal-length/FOV writes |
| `cameraOffset` | frame-relative vector · A | Camera placement offset | Supports over-shoulder and cockpit views |
| `cameraPath` | Path in frame · A | Requested tracking movement | Static camera position cannot represent moving shot |
| `cameraDuration` | s >= 0 · A | Shot timing | Cut timing independent of world action duration |
| `focusDistance` | m > 0 · A | Depth-of-field focus target distance | Separates framing from focus |
| `exposure` | EV or calibrated scalar · A | Presentation exposure | Visual mood may change without changing World light |
| `cameraOcclusionPolicy` | symbol · A | Avoid, tolerate, cut or report obstruction | Director may intentionally hide a subject |
| `actionDuration` | s range · A | Requested duration/timeout, not forced outcome | Choreography requires temporal constraints |
| `dialogueText` | text/content ref · A | Requested utterance | Speech action requires content and actor, not new property assignment |
| `dialogueLanguage` | ref(Language) · A | Requested speech language | Actor must have compatible speech ability |
| `animationIntent` | registered pose/action intent · A | Desired gesture or movement presentation | Mechanic must realize contacts/effects, not just play a clip |
| `syncBarrier` | action/event refs · A | Actual conditions for proceeding | Prevents camera/scene activating before actions succeed |

## 7. Relations and reusable predicates

The following are registrations over the existing AST and relation indexes. They are not another graph or an independently mutable table. Cardinalities and direction belong to schemas; inverse projections and computed predicates never become duplicate truth. Arguments include typed refs, explicit scope, frame and metric where applicable. Static assertions on existing World facts are queries; changing them requires actions/events.

| Predicate / relation | Signature and meaning | Necessity / verification |
| --- | --- | --- |
| isA | entity, type | Abstract search and multiple compatible classification; type graph |
| sameEntity / distinct | ref, ref or bounded ref set | Identity equality, not equality of property values; F03 |
| locatedIn / contains | entity, location (inverse projection) | Actual location hierarchy, not geometric fit or ownership; scoped World |
| partOf | entity or part, owner | Structural membership and lifecycle, not location |
| owns / possessedBy | owner/item, item/holder, respectively | Legal/narrative ownership versus current possession; event provenance |
| equippedWith / attachedTo | actor or object, item, slot/part | Actual attachment, compatible interfaces and occupancy |
| manufacturedBy / originatesIn | object, maker/location | Cultural context and origin independent of current residence |
| memberOf / roleIn | actor, group/role binding | Contextual social roles |
| supports | physical part/entity, supported entity | Contact, load and stability; not just nearby |
| occupies | actor, seat/space/slot | Exclusive capacity; actual runtime event |
| onSurface | object/part, support surface | Position, contact normals and footprint fit |
| inside | footprint/volume or entity, region/volume/entity | Full declared bounds inside, not center; spatial witness |
| near / distance | refs or shapes, metric and range in common frame | Precise bounded proximity; metric explicitly chosen |
| facing / behind / inFrontOf | oriented refs, angle/range | Relative orientation and choreography |
| eastOf / westOf / northOf / southOf / above / below | refs, frame and separation | Explicit direction, frame conversion |
| noOverlap | volumes/footprints, tolerance and collision policy | Physical fit; intentional contact/exempt overlap explicitly scoped |
| intersects / crosses | path/region/volume references | River crossings, openings, layered infrastructure; no implicit junction |
| adjacent | regions or parts, contact/tolerance | Neighboring rooms/parcels; not equivalent to traversal |
| connects | typed interface ports | Compatible topology/profile and validated matching geometry |
| connectedPath / connectedPathVia | endpoints, optional required waypoints, mode, constraints | Geometric route plus declared transition contract at requested evidence level |
| accessible / reachable | actor or mode, target/part, origin and clearance | Actual approach, access and route conditions |
| visibleFrom | observer/camera, target, evidence conditions | Actual frustum, occlusion, lighting model and revision |
| audibleFrom | emitter, listener, environment | Attenuation and applicable hearing model |
| fits | object/actor, container/seat/garment/portal | Dimensions, clearance, supported geometry and compatibility |
| matchesPort | source/target typed port profiles | Interoperable independent builders; actual geometry separately checked |
| supportsCapability | entity/role, contract, evidence level | Realized support, not decorative labels |
| availableCapability | binding, revision, resources | Actual current readiness; may be unknown |
| executable | action invocation with arguments, revision/authority | Valid preconditions now; revalidate at effect time |
| knows / believes | actor, proposition, valid time | Epistemic distinction; no promotion to objective truth |
| happenedBefore | event or bounded time, event or time | Causal ordering; not permission to fabricate history |
| sameFrame / transformableTo | frame refs, time | Prevents unrelated coordinates being compared |
| reservedFor | role/resource/footprint, obligation | Protects deferred feasible witnesses; runtime invalidation still P11 |
| hasStyle / styleBlend | entity, typed style properties and targets | Syntactic sugar for property constraints/preferences, not a new style system |

Core operations: typed equality/inequality, set membership, range, conjunction, disjunction, negation with completeness, implication, conditional, addition/subtraction/multiplication/division on supported finite domains, min/max/clamp, unit conversion, count/exists/forall/distinct/sum/filter/group over bounded scopes, weighted preferences and explicit priority. Register new predicate only if existing compositions are insufficient; provide evaluator and propagation/solver adapter when supported, or bounded check-only validation with honest proof limits. Do not call unsupported nonlinear search complete. Quantifier count uses a declared closed generation collection or explicit completeness; a cold region is not empty.

## 8. Baseline guarded rule catalog

The names below are **proposed stable rule/effect IDs**, not a second rule language. Each row is shorthand for an ordinary typed rule with scoped match, guards, named effects and provenance. I = invariant (non-overridable within applicable contract); H = hard under active explicit requirement or selected coherent family; D = replaceable default; P = soft preference. For H effects make replacement policy explicit at registration; do not silently weaken director hard requirements. Rules derive constraints/roles/obligations, never spawn/mutate objects or launch actions directly. The finite role scope, cardinality and create/reuse policy come from the request or pack declaration. Every effect has a stable ID, and multiple supports can refer to the same role key. All conditional effects must roll back on branch changes. A chosen family is a variable; inactive families derive nothing.

### 8.1 Generic, physical and context rules

| Rule / effect | Guard and derived requirement | Strength | Why / evidence |
| --- | --- | --- | --- |
| base:identity.distinct | Explicit distinct roles → distinct IDs; shared role key unifies | I | F03, no duplicate identities or accidental merging |
| base:context.design | Applicable opted-in design property and unknown local default → eligible design channel default | D | F02, preserve local override and committed provenance |
| base:context.technology | Local technology available → prefer compatible family/material | P | Coherent defaults without prohibiting anomalies |
| base:context.economy | Resource/wealth context → prefer affordable choices if requested scope includes budget | P | Cost is separate from status and style |
| base:style.gothic | Gothic intensity and provider supports traits → pointed silhouette, vertical proportion, ornament preference | P | Actual measurable traits, not copy label |
| base:style.futuristic | Futuristic intensity → geometric/organic profile, smooth finish, metal/lighting options when supported | P | No automatic electronics or power |
| base:style.royal | Royal intensity → ornament, ceremonial profile, rich upholstery/palette preferences | P | Prestige independent of price |
| base:style.medieval | Medieval intensity → historical material/form motifs | P | Appearance distinct from tech restrictions |
| base:style.rustic | Rustic intensity → natural finish and handcrafted features | P | No forced poor quality |
| base:style.industrial | Industrial intensity → exposed joinery/metal forms where supported | P | Reusable feature mapping across object types |
| base:style.minimalist | Minimalism → reduce ornament and profile complexity | P | Blend with competing traits through priorities |
| base:style.organic | Organic intensity → curved profiles/biomorphic features | P | Does not force material or biology |
| base:style.other | Registered renaissance, modern, brutalist, fantasy, artDeco intensity → provider-declared features with evidence | P | Each registered mapping must be tested; no arbitrary fallback |
| base:physical.fit | Placed solid → footprint/bounds inside allowed envelope; forbidden overlaps excluded | I | Actual geometry, not point distance |
| base:physical.support | Supported item → compatible contact, sufficient load and stability | I | Can stand/sit only with support evidence |
| base:physical.mass | Known material volumes/densities → consistent mass under chosen model; validate explicit mass | H | Prevent incompatible geometry/material assumptions |
| base:physical.resources | Stored amount within capacity; supply/output within limits | I | Reject negative or over-capacity state |
| base:part.contract | Required part role → stable key, frame, contact geometry and compatible port | H | Interaction and interoperability |
| base:capability.realize | Required capability → compatible implementation, roles/components/parts, evidence level | H | F01; return NoProvider or pending, not invented true |
| base:capability.ready | Actual invocation → check availability, preconditions, authority and reservations | I (runtime) | F10/N04; action scheduler, not static rule assignment |
| base:scope.closed | forall/count over closed scope → check after expansion and before commit | I | Unknown/unloaded is not absence |
| base:history.causal | Existing or historical requirement → authorized genesis/refinement or actual event, preserve time/provenance | I | N03; do not fabricate a witness |
| base:reservation.protect | Existing deferred witness/reservation → no invalidating new plan without authorized repair | I | F06; P11 runtime invalidation unresolved |
| base:transition.contract | Requested traversable link → matching modes/ports, frames, clearance and mechanic/evidence | H | N06, P09; graph adjacency insufficient |

### 8.2 Exterior and settlement rules

| Rule / effect | Guard and derived requirement | Strength | Why / evidence |
| --- | --- | --- | --- |
| base:planet.surface | Planet surface required → bind frame, datum and supported gravity model | H | Avoid global flat coordinates; planet not needed for space |
| base:planet.biomes | Surface plan with climate and biome weights → eligible bounded biome field | D/P | Climate and geography coherence |
| base:terrain.slope | Road/building parcel → specialist enforces requested grade and support | H | Terrain may need authorized bounded modification |
| base:terrain.boundary | Cross-chunk feature → stable owner, versioned shared boundary and deterministic slice | I | Seamless parallel streaming |
| base:river.continuity | River → connected centerline, width/depth and boundary contracts; downhill if gravity-flow family selected | H | No per-chunk discontinuity; fictional reverse flow needs another mechanic |
| base:river.crossing | Route must cross river → compatible bridge, ford, ferry or alternative if allowed; bind crossing role | H | Joint search, not always bridge |
| base:lake.shore | Lake → coherent outline, datum and bed; surrounding terrain matches boundary | H | No independent mismatched water plane |
| base:forest.populate | Forest distribution → bounded local tree/ground-cover roles, density/spacing targets | D/P | Lazy forest, no global entity enumeration |
| base:tree.support | Grounded tree → support/root extent and compatible substrate | H | Prevent floating trees; hanging family differs |
| base:settlement.zones | Settlement use/district mix → district/parcel roles and finite target coverage | D/P | Supports irregular settlements |
| base:settlement.access | Required plot-critical building → reachable entrance from requested network/modes | H | Plot path is not just city membership |
| base:street.network | Road graph edges → matching segments and junction ports; no implicit planar intersections | H | Multilevel networks |
| base:street.sidewalk | Urban street and pedestrian context → sidewalk/footpath preference | D | Can explicitly override for car-only road |
| base:street.furniture | Public pedestrian zone → bounded eligible benches/lights/bins/wayfinding roles | D | Placement through support, context and clearance |
| base:district.services | Declared residential/commercial needs → local service location roles with finite demand | D | No fixed city service list or unconditional world expansion |
| base:bridge.structure | Bridge family → valid span/supports, deck and approach ports; preserve navigation below if required | H | Terrain, river, route jointly solved |
| base:rail.compatibility | Rail travel request → compatible gauge, grade/turn radius and boarding interfaces | H | Visible track isn't operational |
| base:port.berth | Docking goal → compatible berth, clearance/depth, transition and resource readiness | H | Ships must actually enter or board |
| base:utilities.connect | Requested utility service → compatible source/sink/network throughput | H | No false power/water guarantee |

### 8.3 Building and interior rules

| Rule / effect | Guard and derived requirement | Strength | Why / evidence |
| --- | --- | --- | --- |
| base:building.envelope | Selected grounded shell family → foundation/support, shell, specified floors and valid openings | H | Ruins and airborne structures use the support obligations of their selected family |
| base:building.layout | Usable interior requested → jointly solve envelope, walls, rooms, access, structural clearances | H | Facade does not prove interior |
| base:building.floorHeight | Floor count and floor-height profile → compatible total height including structure/roof | H | No simplistic equality across every family |
| base:building.entrance | Accessible building → named entrance role(s), compatible transition and clear approach | H | Action-ready access |
| base:building.windows | Required windows → compatible wall openings, glazing and local part profiles | H | Independent shell/window packs |
| base:room.circulation | Required access graph → route through actual openings with requested modes | H | Adjacent rooms can be separated by walls |
| base:room.furnish | Room use/design context → bounded furniture roles and layout preferences | D | Rule-based population, not a giant room builder |
| base:house.rooms | Habitable house → default sleeping, living and sanitation roles appropriate to context | D | Not every house requires modern amenities |
| base:tavern.hall | Functioning tavern family → bind public hall and service counter or compatible service alternative | H | Functional semantics, not unconditional NPC spawning |
| base:tavern.tables | Operating tavern → tables/seat roles within hall, count compatible with space and occupancy | D | Locally overrideable furniture arrangement |
| base:tavern.staff | Staffed operating tavern → bind bartender/service role, location and capability | D | Abandoned taverns do not create staff |
| base:tavern.orientation | Seats associated with table → prefer near and facing table, separate named effects | D | Override facing only; keep proximity if requested |
| base:shop.display | Functioning shop → stock/display and service roles appropriate to type | D | Store can be closed, empty or ruined |
| base:kitchen.preparation | Functional kitchen goal → prep surface, storage, compatible cooking/cleaning capability as required | H/D per effect | Medieval and high-tech implementations differ |
| base:bedroom.sleep | Functional sleeping space → sufficient supported lying positions | H | Bedroll and bed can both satisfy |
| base:medical.care | Requested treatment facility → relevant registered equipment/actor capabilities, access and resources | H | No inferred healing from red-cross decoration |
| base:castle.defense | Defensive castle goal → appropriate perimeter/access/guard routes and structures | D/H per requirement | Castle visual style alone not defense |
| base:ruin.population | Abandoned/ruined family → suppress ordinary occupied/staffed defaults | D overlay | Preserve any explicitly required actor or functioning part |
| base:secret.room | Hidden room goal → bind actual room, concealed access, required evidence/disclosure and feasible envelope | H | No fake door or retroactive clue |
| base:dungeon.graph | Dungeon/cave scope → chamber/corridor count and graph constraints | H | Explicit branches, loops, reachability |
| base:cave.cover | Underground volume → compatible cover and no unintended intersections/openings | H | 3D volumes rather than 2D overlap |
| base:opening.seam | Terrain/wall opening → canonical shared interface, actual void and traversal witness | H | Prevent door opening into solid rock |
| base:stairs.contact | Stair connection → compatible floor elevations, risers, treads, landings and actor clearance | H | Route usable by requested actor/mode |

### 8.4 Object, equipment and vehicle rules

| Rule / effect | Guard and derived requirement | Strength | Why / evidence |
| --- | --- | --- | --- |
| base:seat.contact | Usable seat → seat-contact surface, approach, occupancy slots and actual support | H | Decorative chair cannot satisfy Sit |
| base:chair.family | Chair → choose compatible legged/pedestal/cantilever/folding/etc. family, constrain correlated parts | H | Do not average impossible geometry |
| base:chair.legged | Chosen legged family → sufficient valid leg contacts; pedestal fields inapplicable | H | Family-guarded coherent alternatives |
| base:chair.style | Seat/chair design → style-to-feature mappings advertised by chosen provider | P | One builder can blend independent styles |
| base:table.surface | Usable table → actual support surface and declared loads/clearance | H | Supports items and seated staging |
| base:table.seats | Shared dining requirement → seats with adequate capacities and feasible simultaneous contact/clearance | H | Distinct people can share bench if slots allow |
| base:storage.fit | Required contents → actual internal envelope, opening and capacity fit | H | Outer volume not sufficient |
| base:storage.lock | Lockable storage goal → realized lock mechanism and credential policy | H | Closed not locked; initial locked state only authorized |
| base:door.mechanism | Openable door/window → selected moving geometry, grip/actuation, state and sweep clearance | H | Door labels do not establish Open |
| base:lamp.output | Illumination requirement → actual supported emitter and resource/placement contract | H | Emissive texture alone insufficient |
| base:tool.function | Required task → bind compatible tool/actor/working part and implementation | H | Inverse planning without nearest-vector guess |
| base:item.grasp | Portable object and actor interaction requested → grip, mass/reach and carry compatibility | H | Can hold object realistically |
| base:document.info | Required readable clue → actual document content, language and read access/evidence | H | World facts separate from disclosure and belief |
| base:garment.fit | Worn item → compatible anatomy/size/layers/attachment and pose clearance | H | No invisible clipping solution to a hard fit |
| base:equipment.effect | Equip capability grant → installed compatible mechanic, dependencies and source binding | H | P08; removing gear invalidates dependent actions |
| base:actor.rig | Requested movement/expression → compatible rig contacts, motion and capability contract | H | No assumed human rig for arbitrary creature |
| base:actor.role | Required bartender/doctor/driver role → compatible actor with required actual ability | H | Appearance or occupation not proof |
| base:actor.survival | Actor environment goal → compatible atmosphere/temperature or realized protection/life-support | H | Underwater/space needs actual supported capability |
| base:vehicle.interior | Vehicle interior scene → moving frame, usable cabin and route/entry interfaces | H | Shell cannot satisfy interior choreography |
| base:vehicle.seats | Passenger goal → actual supported seats and reachable boarding; joint occupant assignment | H | Vehicle capacity not painted chairs |
| base:vehicle.route | Movement goal → compatible network, mode, resource limits and transition evidence | H | No static assignment of arrival |
| base:vehicle.power | Operating vehicle/machine → compatible power/fuel source and operating conditions | H | May remain supported but unavailable |
| base:vehicle.docking | Docking/boarding → actual interface matching, relative frame motion and action contract | H | No magical cross-frame teleport |
| base:machine.process | Task request → inputs, output capacity, compatible ports, actual mechanic | H | Functional selection independent of appearance |

### 8.5 Narrative and execution rules (derive obligations, not events)

| Rule / effect | Guard and obligation | Strength | Why / evidence |
| --- | --- | --- | --- |
| base:scene.bootstrap | Scene request → bounded relevant frame ancestry, required entities, prerequisites and activation plan | H | N01; no planet required |
| base:scene.entryBarrier | Scene activation → committed world plus actual resource/readiness and setup action success | I (runtime) | Static generation is not runtime activation |
| base:scene.camera | Requested shot → compatible frame, subject, actual sight-line/occlusion and camera intent | H/P per request | Cinematic composition without altering facts |
| base:scene.actionOrder | Before/after action goals → scheduler dependencies on actual lifecycle/outcomes | H | F10; not equalities on future facts |
| base:scene.weather | Conditional close-window-when-rain goal → ensure window/actor prerequisites; runtime trigger only if authorized | H | Unknown rain cannot be sampled as fact |
| base:scene.epistemic | Plot information requirement → separate objective fact, actor knowledge/belief, audience disclosure | I | N03, mystery and deception |
| base:scene.offscreen | Authorized abstract action goal → registered abstract mechanic with real effects/preconditions | H | N03/N07; no autonomous plot generator |
| base:scene.authority | Action acceptance/effect → channel lease/choice epoch and resource checks | I (runtime) | N04; no competing writers |
| base:scene.continuation | Decision/command → durable identity, outcome reconciliation and matched checkpoint | I (runtime) | N05; no duplicate generation |
| base:scene.frontier | Required traversal → bounded priority demand, safe frontier and authorized fallback policy | I (runtime) | N02; no unconditional liveness claim |
| base:scene.residency | Active focus/action/camera → bounded resource leases independent of semantic truth | I (runtime) | N07; unloaded is not absent |
| base:scene.repair | Unsupported/conflicting/budget-limited result → classified diagnostic and bounded director negotiation | I (protocol) | N08; no silent hard relaxation |

Rules labelled runtime/protocol are acceptance obligations on the already-approved subsystems; implement them as scheduler, World or protocol invariants, not generation callbacks. Do not register an identical second invariant in semantic data when it is already enforced by the owning subsystem. The catalog lists them to prevent an apparently expressible director requirement from being mistaken for executable functionality.

## 9. Provider contracts and concrete parameter assignment

Each provider advertises output types/families, applicable semantic properties, actual parameter schema, parameter-to-semantic mapping (including units), required and optional inputs, accepted ranges, guaranteed output predicates, supported parts/port profiles, dependency scopes, ownership of shared variables, cost estimates, versions, prepare/materialize evidence and capability bindings. Use the existing BuilderJobInput/GenerationProps and descriptor contracts. No provider reads arbitrary World state. Direct builder input is the resolved projection, never the entire semantic graph. Inputs that are derived by a specialist are marked S and cannot be randomly assigned twice.

| Provider or provider family | Primary resolved controls (shared tables apply) | Required prepare/verification outputs |
| --- | --- | --- |
| RegionLayout / TerrainSurface | regionShape, elevationRange, relief, feature scale, climate fields, reserved envelopes | frame/datum, sampled height/support, boundary contract, declared modification ownership |
| River / Lake | centerline or shape, width/depth, level, flow, bank slope | channel/basin envelopes, shore interfaces, crossing-compatible profiles, slice continuity |
| ForestDistribution / Tree / Rock / GroundCover | density, species, age, size, trunk/crown, material, spacing | bounded instances, stable IDs, support/collision bounds, batch equivalence |
| SettlementLayout / District / TransportNetwork | plot/district mix, density, graph, routes, required buildings and zones | parcels, stable graph edges, public routes, obligations, protected reservations |
| Road / Rail / Junction / Bridge / Dock | crossSection, widths, grades, radii, span, mode, gauge, clearances | matched typed ports, actual surface and traversal geometry, topology and support |
| BuildingShell / Roof / Foundation / Wall | floor envelope, floorCount, structuralSystem, wall/roof dimensions, openings | actual shell and usable volume, floor/roof/support parts, opening ports and structural witness |
| InteriorLayout / RoomPartition / CaveVolume / Tunnel | roomCount, roomArea, adjacency/access, corridor/tunnel shape, portals | rooms/volumes, support surfaces, usable routes/clearance, actual void, stable interfaces |
| Door / Window / Gate / Stair / Ladder | aperture, mechanism, hinge/travel, step/rung geometry, materials | frame/leaf contacts, sweep, grip, usable opening, transitions and compatible mechanics |
| Chair / Bench / Sofa | seatWidth/Depth/Height, seatCount, baseKind, backrest, armrest, upholstery, styles | stable support and seat/contact slots, approach and load witness, actual advertised style features |
| Table / Counter | surfaceHeight/Shape, width/depth, support family, materials, knee clearance | usable support surface, load and actual underside clearance |
| Bed / Shelf / Cabinet / Chest | sleepingCapacity or compartments/shelves/drawers, envelope, opening/lock | actual lying contacts or storage volume, access parts, realized capacity |
| Lamp / Mirror / Curtain / Rug | material/finish, output/beam, reflectance, fabric/pattern/size | emitter or reflectance/render evidence, mounting/support parts, occlusion/collision if required |
| Document / Tool / Item / Food / Device | content, grip, function, mass, effect, resource, device ports | actual part/contents bindings, supported mechanic, evidence for requested functionality |
| CharacterBody / CreatureBody / Rig | bodyPlan, proportions, appearance, anatomy, motion limits and desired rig | stable anatomy keys, compatible rig/contact poses, actual capability evidence |
| Clothing / Equipment | garment kind, fit measurements, layers, coverage, slot, material | fitted geometry, attachment binding, source of granted capabilities |
| VehicleShell / VehicleInterior / Propulsion / RailCar / Hull | layout family, size, capacity, modes, interfaces, power and envelope | moving frame, seats/doors, ports, movement and resource capability evidence |
| Planet / Star / SpaceRegion / Station | astronomical frame and bodies, atmosphere/gravity, orbit, station layout | declared frames, transforms, environment contract and spatial planning scope |

Provider granularity follows cohesive algorithms (builder architecture §2): a chair can have Gothic and futuristic families without separate providers; a terrain planner and door generator solve different problems. A counter may reuse a shared tabletop algorithm rather than become a subtype of a huge FurnitureBuilder. Interior furnishing is a placement/layout provider producing scoped obligations and consuming prepared children, not a mesh builder that secretly creates unrelated objects.

### 9.1 Detailed chair contract (illustrative numeric fixture)

ChairProvider advertises Legged, Pedestal, Cantilever and Folding families when actually implemented. Input: width 0.52 m, depth 0.55 m, height 1.0 m, seatHeight 0.46 m, seatWidth 0.44 m, seatDepth 0.43 m, seatCount 1, loadLimit >= 1200 N, baseKind legged, legCount 4, backrestHeight 0.54 m, upholsteryMaterial leather, wood/metal part materials, Gothic 0.8, futuristic 0.6, royal 0.4. These are one sample candidate, not global defaults. Family-dependent constraints: contact surface within envelope, seat position plus cushion thickness consistent with measured contact, leg support and actual load evidence, backrest bound within height, adequate actor fit/approach. Do not force a formula such as total height = seatHeight + backrestHeight for every design; measure the actual geometry in its frame. Optional armrests, pedestal or folding joints are applicable only in compatible families.

A style mapper can propose pointed back profile, visible metallic frame, geometric illuminated trim and decorated upholstery, independently weighted. The provider may realize only some traits; return per-trait evidence and unmet preferences. If hard Gothic plus futuristic labels lack a measurable definition, request clarification or return UnsupportedOperation rather than fabricate a style score. A light strip does not grant Illuminate without a registered emitter. Prepared descriptor exposes seat.contact.0, approach.front, back.contact (if applicable), support.0..3 and optional grip roles with stable part keys, measured contact dimensions, load envelope and actual Sit-target affordance. When a 1.9 m actor cannot approach a chair under the table, coordinator jointly adjusts placement or another eligible family; it never removes the director's required seat.

### 9.2 Detailed building/interior contract

A tavern request: two above-ground floors, 3 m floor height, public hall >= 50 m², storage room, one secret cellar accessible from storage, accessible entry from trail, no staff unless specifically requested, medieval visual style and one anomalous futuristic chair. Shell provider prepares footprint, foundation, floor envelopes, roof, wall thickness and opening interfaces. Interior provider binds named hall/storage/cellar roles, solves adjacency and actual passage, validates required room areas and headroom; cellar/tunnel specialist negotiates underground envelope and opening with terrain. Furnishing layout requests table and seat roles with scoped defaults, consumes actual prepared dimensions, solves support and clearance and propagates cuts/rejected assignments. If the cellar cannot fit due to committed utilities, try an allowed shape/position; a proven conflict is not fixed by fake rooms. A feasible witness and reservation is needed before promising unseen rooms; geometry may be deferred only within F06. Actual bartender and hero actions occur only after scene activation, not rule expansion.

### 9.3 Rules are composable; local overrides are precise

Illustrative TypeScript facade emitting existing AST; effect IDs and helpers are conceptual:

```ts
rule("base:tavern.orientation", Tavern, t => [
  effect("nearTable", forAll(t.seats, s => defaultTo(near(s, s.table)))),
  effect("faceTable", forAll(t.seats, s => defaultTo(facing(s, s.table))))
]);
rule("base:chair.legged", Chair, c => [
  implies(eq(c.baseKind, "base:legged"),
    and(gte(c.legCount, 3), requiresSupportContacts(c)))
]);
// Authorized scoped replacement: only the facing effect is changed.
overrideEffect("base:tavern.orientation", "faceTable", hall,
  forAll(hall.seats, s => defaultTo(facingAwayFrom(s, s.table))));
```

The leg-count constraint is a selected fixture family's conservative contract, not a universal definition of chairs. A different validated legged family may use another support model. facingAwayFrom is a composition of angle constraints or a registered supported operation; it is not magic syntax. The overlay preserves nearTable and all nonreplaceable invariants. Effects must be guarded and reversible, and newly introduced seats must be included in the bounded quantifier before commit.

## 10. Director examples, feedback and hard cases

### 10.1 A mixed-style, usable object in a historical room

Director: "A medieval tavern; the only chair at this table should look Gothic and futuristic, rich but affordable, turned toward the window, with enough support for the hero."

Illustrative normalized JSON fragment in the existing versioned IR convention, not frozen protocol:

```json
{
  "version": 1,
  "scope": "opening-hall",
  "entities": [
    {"id":"hall","type":"core:Tavern"},
    {"id":"table","type":"core:Table"},
    {"id":"chair","type":"core:Chair"},
    {"id":"window","type":"core:Window"}
  ],
  "constraints": [
    {"op":"inside","args":[{"ref":"table"},{"ref":"hall"}]},
    {"op":"inside","args":[{"ref":"chair"},{"ref":"hall"}]},
    {"op":"near","args":[{"ref":"chair"},{"ref":"table"}]},
    {"op":"facing","args":[{"ref":"chair"},{"ref":"window"}]},
    {"op":"gte","args":[{"ref":"chair","path":["core:loadLimit"]},{"value":1200,"unit":"N"}]},
    {"op":"supportsCapability","args":[{"ref":"chair"},"core:SupportSitting","supported"]}
  ],
  "preferences": [
    {"op":"eq","args":[{"ref":"hall","path":["core:medieval"]},0.9],"weight":1},
    {"op":"eq","args":[{"ref":"chair","path":["core:gothic"]},0.8],"weight":1},
    {"op":"eq","args":[{"ref":"chair","path":["core:futuristic"]},0.6],"weight":1},
    {"op":"eq","args":[{"ref":"chair","path":["core:luxury"]},0.7],"weight":1}
  ]
}
```

Complete request also binds the window part and the hero, a bounded seat collection associated with the table of exactly one, a currency-specific cost limit or affordability preference, and the actor fit requirement. It explicitly replaces the eligible faceTable default in the relevant scope if necessary. The fragment deliberately illustrates that the text cannot supply an unknown currency or hero weight: query actual values, ask for bounded negotiation, or treat them as authorized preferences, not invented facts. Return the chosen family/provider, actual measured properties and parts, suppressed default provenance, actor-fit/support evidence, unmet preferences and readiness. Only then schedule Sit with actual target, actor and entry barrier. No runtime seat occupancy is generated as a fact unless authorized initial-state mechanics explicitly establish it.

### 10.2 Inverse discovery: an unusual capability

Director wants an actor who can repair a damaged fictional reactor underwater, using a tool never named in the request. Bind actor/tool roles by capability contracts, not vectors. Query existing identities and current resources; enumerate compatible mechanics, anatomy/equipment, environment protection, grip/contact and reactor port; use contextual tool defaults only among feasible options. A robot, suited human or another registered creature could satisfy. If the pack supports visual diving gear but no underwater repair mechanic, report missing capability. Adding a new pack requires no core branch. If a high-tech tool is forbidden by a hard technology constraint, report the conflict with both IDs, not a generic substitute.

### 10.3 Vertical city and moving vehicles

Director requests a medieval lower district, futuristic elevated rail, a river, two plot-critical buildings on opposite banks, a tenth-floor boarding platform and a chase through a moving train. Use district context channels and explicit exceptions, path/graph/volume with frame/elevation, rail gauge/turn radius/platform height, bridge clearance, actual room/door/seat/roof contacts. Graph projected intersections are not connections. Specialist prepare must validate actual ports, modes and moving transitions. A roof-fight action needs locomotion, support/contact, moving frame and safe authority; camera uses train-local frame. Do not set vehicle.velocity or actor.pose in a generation solve after commitment. Use action scheduler and actual events. If bridge becomes blocked, N08 reports route failure; P11 witness invalidation remains an explicit unresolved implementation gate.

### 10.4 Expected diagnostic structure

Return status from existing result categories, requested vs realized domains, exact property/rule/effect/provider IDs and versions, relevant source/revision/scope, evidence level, unsupported keys/capabilities, conflicts, rejected assignments or proof cuts, pending obligations/reservations, unmet soft goals and bounded alternatives. Example: `NoProvider: core:SupportSitting at supported level; candidate decorationPack:ChairMesh has no seat-contact binding`. Example: `Unsatisfiable` only when sound proof shows required 1.1 m clear door and committed 0.8 m aperture incompatible; otherwise use `BudgetExceeded`/unknown. Never replace a hard capability with a decorative approximation or treat a runtime timeout as geometric proof.

## 11. Extension, persistence and quality policy

1. Register missing type/trait/property/relation if genuinely new; prefer reusable typed operators.
2. Add ordinary guarded defaults/families and precise named effects, not a template engine.
3. Register provider and parameter mapping, compatible parts/ports, versioned evidence validator; optionally mechanic with declared roles, resource/authority/lifecycle contracts.
4. Add discovery descriptions, units, applicability, version/migration policy and a focused fixture. Verify the director can express the requirement by schema discovery alone.
5. Persist committed semantic facts, generation recipe, pinned provider/catalog versions, stable part keys, dependency fingerprint, actual evidence and obligations; restore never re-samples committed style or runtime state. Change a parameter's meaning/unit only through explicit migration or new ID/version.
6. Verify independently authored providers interoperate; measure costs and maintain bounded expansion, cache keys and schedule independence. Group compatible instances for rendering without losing identity or capability. Do not persist private Babylon/physics handles as semantic facts.

Example future extension: a living house that walks. Register LivingHouse subtype of Building and Actor if compatible, body/locomotion provider, moving interior frame, port/door transition, support and motion mechanics; reuse building envelope, room/door, actor move, mass, support, capacity, camera and narrative contracts. A magical painting that opens to a pocket dimension can reuse document/image appearance, portal part, frame/transition, access and action contract plus a new trusted mechanic. No special core logic for either. The open-ended catalog is the extension surface, not a promise every conceivable effect is currently executable.

## 12. Implementation priorities and acceptance gates

M1 supplies typed registration/discovery, provenance, bounded rules and reference roles. M2 supplies the first object providers, setting-scoped design selection, material mappings and part evidence. M3 completes the [Stage 1 coverage and fixtures](STAGE_1_WORLD_GENERATOR_PLAN.md#2-components-and-dependencies), including relief, water, cities, buildings, interiors, dungeons, caves and streamed boundaries. Register the catalog entries exercised by each fixture. M4 adds executable actions and runtime conditions, M5 cinematic direction, and M6 onward expands validated content families.

| Gate | Fixture / assertion |
| --- | --- |
| V01 schema | Every implemented property has type/unit/owner/lifetime/applicability/meaning/evidence mapping; reject unknown key, invalid unit, NaN, incompatible ranges and undeclared private inputs. |
| V02 no closed vector | Add independent pack style and hybrid object without touching core, discover metadata, constrain through common AST. |
| V03 no duplicate truth | Attempt to write current locked/occupied/energy as generation assignment on existing entity; reject. Query authoritative projection after actual event, compare replay. |
| V04 context | Medieval tavern + futuristic Gothic chair; move chair into another region; design unchanged; equal-priority conflicting defaults diagnosed. |
| V05 family coherence | Contradictory pedestal + four required leg contacts; backtrack or sound conflict; no invalid hybrid. |
| V06 realized function | Decorative seat, fake door, empty power source, unusable garment; distinguish supported/available/executable and fail exact requirement. |
| V07 joint geometry | Hero + table/chair + doorway + hidden cellar: actual fit/contact/clearance and coupled feedback, no center-point cheat. |
| V08 reverse search | Tool by fictional repair capability with actor and environment; unsupported variant fails with correct reason. |
| V09 completeness | Count seven distinct visitors with shared bench, closed scope vs unloaded district; rule expansion cannot invent absence. |
| V10 chunk/order | River and bridge, city/cave/rail boundary ports across opposite worker schedules; compare semantic IDs, recipes, interface geometry, evidence and reservations. |
| V11 history | Sealed dispatch clue, owner/holder, character false belief and current weather; preserve committed facts and valid-time provenance. |
| V12 action/activation | Moving train and rain-window sequence: only actual action events change state, entry barrier waits, cancellation does not leave stale support. |
| V13 migration | Old part keys and pinned material/recipe schema survive unload and restore; incompatible pack upgrade requires verified migration or historical dependency. |
| V14 failure | Unsupported operation, package missing, budget exceeded and proven contradiction have different diagnostics; no implicit relaxation. |
| V15 coverage | Run the relevant semantic/narrative stress cases, B01–B15, spatial gates and E2E-001. Trace each hard requirement to its validator or explicit unsupported status. |
| V16 scalability | Catalog discovery is scoped; quantify bounded collections, deterministic sampling, dependency cache invalidation; measure time/memory, no whole-world enumeration. |
| V17 visual | Fixed-seed screenshots, contact poses, silhouettes, materials, style features and actual physical checks; subjective style reviewed separately. |
| V18 extensibility | Independently authored portal/vehicle or living-house pack registers a new type and mechanic, reuses existing contracts; no new genre-specific core switch. |

Tests are specifications until executed. Existing F01/F02/F07/F08/F09/F12/F13 and P02/P04/P06/P07/P08/P11 are not closed by listing fields or rules. In particular, support evidence, physical model fidelity, subjective style, mathematical expressibility, runtime witness invalidation and complex motion require implementations and empirical tests. No claim of arbitrary physical simulation, exhaustive solver completeness or fully automatic realization of any prompt. A missing registration or provider is an explicit extension task, not permission to invent semantics.

## 13. Definition of a populated semantic catalog

A property is usable when registered with complete metadata, discoverable, validated, bound to an applicable rule/provider/consumer, and tested for its actual meaning. A rule is usable when scoped, bounded, reversible, versioned, has documented strengths/effects and validators, and passes positive/negative/override fixtures. A provider is usable when its supported properties have actual measured or otherwise validated realization evidence and its unsupported ones are not advertised. A capability is usable when the registered mechanic, participants, state, parts, readiness and effects can be validated. A filled Markdown catalog alone is a design baseline, not an implementation. This distinction is essential to giving the director broad creative control without lying about what the engine can do.
