# Scenurgy — Materials, Surface Appearance and Design Cohesion

> Status: implementation design, not implemented or verified. Shared PBR/material policies apply to supported paths. Listed advanced providers are extensible designs, not a promise of implementation.
>
> Parent: [Engine §7](IMPLEMENTATION_PLAN.md#7-asset-sdk-packages-and-delivery). Integrates [builders](BUILDER_ARCHITECTURE_PLAN.md), [native resolver](../asset-packs/generation/resolver/README.md), [generation](VECTOR_WORLD_GENERATION_PLAN.md), [testing](TESTING_PLAN.md), [vision](SEMANTIC_VISION_PLAN.md) and [destruction](DESTRUCTION_PLAN.md). Risk: [P16](PROJECT_ISSUES.md#p16).

## 1. Goals and boundaries

**Fundamental director freedom requirement (MANDATORY): The director may specify any supported characteristics of the future world at any supported scale, from global distributions to precise details of individual objects. Everything left unspecified is chosen autonomously by the engine within the given context and constraints.**

A director can specify an overall palette/material distribution, a scoped design preference, one contrasting object, or the exact material of a single semantic part; any omitted slots are selected by context and reusable material mechanisms. Do not require the director to assign every material or collapse distinct part overrides into a global palette. Hard substance/finish constraints and permitted exceptions retain their scope; unsupported physical or visual requirements are reported explicitly.

A director can describe any supported object's substance, exposed surfaces, colors, patterns, finish, design relationships and intentional exceptions, at any relevant scope: planet, district, room, furniture set, object, component, individual surface or registered region. Examples: oak seats with blackened steel legs; matching brass fittings across a palace; an alien translucent ceramic; the same chair as another except for one blue leg; a ship with original manufacturer markings plus a later repaint.

Materials and textures are independently discoverable asset providers, not hardcoded branches in every geometry builder. Use typed native asset/material schemas, the registered provider and ordinary scoped context. Do not create a separate generic solver, fixed universal style vector, custom shader language or per-genre inheritance mechanism. Unknown substances, nodes or unsupported parameters are discoverable capability gaps, not silently substituted labels. The director may ask for an extension; a trusted package author can implement it without modifying core. Arbitrary director-generated executable shader/JS code is not a supported input.

Distinguish four concepts:
- **Substance/construction**: what the part actually consists of (steel, oak, stone, composite, fictional substance), including registered physical properties and layer thickness where mechanically significant.
- **Surface appearance**: exposed treatment, coating, tint, pattern, local wear and PBR representation; e.g. red paint over steel is a dielectric outer surface, not red bare metal.
- **Design context**: shared defaults and constraints for selection of substance/appearance, including coordinated palettes, material families, design sets and variation policy.
- **Runtime realization**: Babylon material/texture/mesh bindings, GPU variants and quality decisions. Neither a shader nor an observed color establishes physical substance or a new World fact.

## 2. Assets and data contract

Use versioned references from the existing package/catalog lock. A material provider may consume a texture provider via a declared dependency, not a synchronous nested worker wait. A texture may be authored/pinned, procedurally baked, or supplied by an approved GPU graph. Reusable material definitions are immutable, parameterized and independently testable.

| Contract | Responsibility |
| --- | --- |
| SubstanceDefinition | Namespaced ID, family/tags, applicable domains and units, optional density, contact, structural/thermal/optical response model refs and evidence. Unknown physical properties stay unknown. See the [Physics Plan](PHYSICS_PLAN.md) for contact profiles (friction/restitution), mass from physical construction volume and density, and authorized override provenance; PBR roughness is not friction. Fictional substances register their actual supported models. |
| MaterialProvider | Namespaced ID/version, applicable substance/surface families, typed public inputs, compatible geometry/mapping requirements, feature/cost estimates, output descriptor and declared fallback variants. |
| TextureProvider/resource | Pinned content or deterministic recipe, color space, channels, dimensions, mip/compression policy, mapping requirements, resource size, license. |
| SurfaceSlot | Stable semantic part key + stable local slot key/role, coverage, allowed construction and surface inputs, mapping frame, accepted binding and optional named regions/mask. |
| SurfaceBinding | Resolved substance/layer references, appearance recipe, canonical inputs and provenance; versioned mapping to actual geometry ranges and optical/construction profiles. |
| DesignSet/context | Scoped reusable role-to-preference/constraint bindings, palette and compatibility relations, seed policy, membership, version. Not a GPU material. |

Illustrative TypeScript shapes (extend existing descriptors rather than duplicating storage):
```ts
interface SurfaceSlot {
  part: PartKey;
  key: SlotKey;                 // stable within part across seeds/LOD where applicable
  role: RegisteredRole;         // seat.top, leg.exterior, hull.panel, wall.interior...
  domain: SurfaceDomainRef;     // eligible substance/treatment/mapping
  mapping: MappingContractRef;
}
interface SurfaceBinding {
  slot: SlotRef;
  construction: ConstructionRef;  // authoritative substrate or typed assembly
  appearance: MaterialRecipeRef;  // provider + version + resolved typed params
  coverage: SurfaceCoverageRef;   // geometry ranges or validated registered mask
  optical: OpticalProfileRef;     // compatible with semantic vision
}
```
Geometry providers declare slots during prepare, including conditional existence and supported granularity. Providers declare and verify the slot binding against actual geometry and construction requirements. Build emits actual primitive/submesh/index-range mappings or supported masks, including fracture caps and LOD remapping. A whole-object material is a scoped default over eligible slots, not an instruction to recolor glass, bulbs, exposed screws and upholstery indiscriminately. Multiple slots per part and a single material shared by many parts are both valid. Repeated roles may be selected as a complete set or addressed by individual stable keys; do not rely on mesh names, array order or triangle index persistence. Regions needing distinct physical/optical behavior require a verified coverage mapping; arbitrary cosmetic masks do not manufacture semantic parts. If a requested single leg or surface is not addressable, refine through a supported builder contract or report unsupported granularity. Require complete, nonoverlapping coverage unless a provider explicitly declares layered/blended coverage. LOD may simplify visual detail but not erase committed defining color/pattern, part identity or physical/optical fact.

For a chair: construction may be four steel legs, oak seat, upholstered back. Slots may be legs.exterior, seat.top, seat.edge, back.fabric, fittings and optional underside. A steel leg painted blue remains steel; replacing it with wood is a different construction choice and may require new dimensions/support verification. A compatible coat is not a structural replacement. A part without an actual supported slot cannot claim a requested material has been realized.

## 3. Public semantics and material parameter vocabulary

Use the owning provider schema and discovered native controls. Register slot-scoped versions of existing material, colorPalette, surfaceFinish, pattern, roughness, metalness and emissive fields; do not maintain duplicate authoritative properties. The existing material alias denotes actual substance/slot map, not a renderer object. Color is canonical linear RGB [0,1]; explicitly tagged sRGB/hex input converts once. HDR emissive energy is separate from normalized chromaticity. A palette is a collection of named roles/allowed domains/weights, not the actual color of every surface. An observable perceived color under illumination is a projection, not the material's intrinsic color.

| Public property/recipe input | Meaning / why independent |
| --- | --- |
| substance / construction | Actual material or assembly; supports mass/contact/fracture and meaningful material queries. |
| treatment / coating | Paint, stain, lacquer, plating, oxidation, varnish, fabric dye, etc.; changes outer surface without replacing substrate. Registered compatible recipes with physical layer significance declared. |
| baseColor / tint / color role | Intrinsic albedo factor, permitted tint, or palette-role binding; separates color from substance and from scene lighting. Exact baseColor is not exact screen pixel color. Provider declares tint domain and whether tint modifies texture or coating. |
| palette / designSet | Shared role assignments and eligible material combinations; coordinates unrelated builders. |
| finish / roughness / metalness | Finishing family and PBR controls; polished stone versus rough stone, painted versus bare metal. Physically coherent defaults and masks; no arbitrary intermediate metalness to claim a new bulk alloy. |
| pattern / patternColors / scale / orientation / placement | Wood grain, stripes, marbling, embroidery, logos, custom markings, masks or decals. Separate from base color; in meters or declared UV/frame convention. |
| normalStrength / textureScale / mapping | Surface detail and real-world repeat scale; normal mapping is not real geometry or collision. Tangent/UV or triplanar/world mapping requirements declared. |
| opacity mode / transmission / IOR / thickness / attenuation | Distinguish opaque, alpha cutout, alpha blend and refractive/transmissive material; connect to independently validated optical proxy, not opacity alone. |
| emissiveColor / emissiveIntensity | Surface glow; actual illumination requires a registered light/emitter capability and budget. |
| wear / dirt / patina / wetness / damageAppearance | Initial or authorized dynamic appearance inputs; do not infer actual structural damage, fluid or historical events. |
| clearcoat / sheen / anisotropy / iridescence / subsurface | Optional registered PBR features for lacquer, velvet, brushed metal, thin films, skin/wax etc. Not required on all devices; capability/fallback and semantic significance must be declared. |

Provider-specific inputs (grain species, weave, rust coverage, marble vein scale, holographic modulation, alien crystal response) are typed extensions with ranges, units, semantics, defaults, compatibility and actual output bindings. Keep low-level controls accessible in schema discovery/Studio, but expose high-level requests first: 'warm dark oak, satin varnish', 'brushed bronze', 'chipped white paint', 'blue velvet with gold embroidery'. Normalize to registered symbols, color/finish/pattern constraints and preferences, not hardwired prose parsers in builders. If a required motif/text has no supported asset or generator, return a missing capability; do not invent an image. Initial implementations may use simple masks, generated stripes and pinned assets; arbitrary logos/procedural artwork, rich surface blending and live layered edits can be added as providers.

## 4. Design cohesion, inheritance and deliberate contrast

A design scope is an ordinary semantic context relationship, not necessarily containment: a manufacturer, fleet, collection, room, building or district may define a named design set. Use declared context scope, per-axis specificity, and override precedence. Scope membership and eligible role bindings are explicit. Resolve reusable role choices once per stable scope/design-set key, not separately at random in each object. Multiple design sets can coexist within one room. New objects can opt into matching an existing set; existing objects do not spontaneously change upon moving or changing a room's defaults.

Example dining room set:
- primary wood: walnut, warm dark-brown palette role, satin finish;
- frame/accent: darkened steel, compatible with brass accents;
- upholstery: muted green fabric, optional restrained variations;
- preserve diversity in grain seed, subtle tint and pattern offsets within admitted domains.

A table's top and chair seat can bind the same wood role, while a cabinet may bind it on its door panels. Different builders declare mappings for their applicable roles. Do not assign walnut to a window pane because it shares a room. A 'match' can mean identical material recipe, same substance family, same color role, same finish, bounded color distance, shared design family, or explicit named fields; these are different typed constraints. Distinguish exact copies from coordinated variation. A hard room-wide requirement intersects hard local requirements unless the room requirement is explicitly declared a replaceable default or the quantified set excludes the exceptional entity. Ordinary room defaults can be overridden locally without suppressing unrelated support/technology constraints. Equal contradictory hard requirements fail with provenance; incompatible soft preferences rank feasible alternatives. An exception can target only one slot while other slots stay bound to the design set.

Algorithm:
1. Resolve context and stable design-set membership, scope defaults, hard requirements and named exceptions from authored scoped values. Generic defaults can never stand in for proof of complete addressed coverage.
2. Select compatible construction family/slots and map only supported shared palette roles into builders, and check material availability and actual physical constraints. Preserve pinned designs and validate any change that affects geometry, support, load or required coverage.
3. Choose compatible provider and finish/palette candidates in bounded domains; rank by ordinary priorities and seeded variation. Categorical substances are not averaged. Color mixing only where an explicit recipe supports it. Optional palette generator can use perceptual OKLab/OKLCH or another pinned metric to build harmonious in-gamut candidates, e.g. neutral base plus restrained accents; convert to linear RGB deterministically, with declared gamut policy. Exact hard colors must not be silently gamut-clipped. Subjective 'beautiful' or 'matching' alone is a preference, not proof.
4. Assign each eligible slot its resolved recipe and independent keyed variation. Hard equality, distinctness and copy-except predicates use canonical fields and registered tolerances, not final shaded pixels. Use role-level equality/buckets rather than quadratic all-pairs matching for large scopes. Unsupported values or exhausted search return the existing typed outcomes.
5. Independently validate actual bindings and publish only verified slot mappings for the presentation; authoritative changes require their own checked event boundary. For lazy content, pin shared design-set choices and any promised membership/domain evidence before materializing later chunks; chunk order must not change the palette. Changing an uncommitted default invalidates only dependent jobs. Existing committed designs change only by an authorized event.

For example, a room may inherit warm timber and muted detail while one
explicit child uses a cooler finish. An exception to appearance preserves
the substrate and layout when the provider's native schema allows this.
Changing an object to a different construction material may instead require
different structural dimensions and measured support. Do not conflate an
aesthetic adjustment with a physically identical representation.

## 5. Babylon rendering and extensibility

Implement a compact discriminated descriptor with ordinary PBR metallic-roughness as the default fast path, a pinned Babylon NodeMaterial recipe with typed exposed inputs as the advanced path, and approved special surface providers where justified (water, atmosphere, unlit display, etc.). Keep common semantic/optical/mapping requirements across paths. Prefer Babylon's PBRMaterial or suitable glTF-style material class; preserve glTF import material slots, factors, textures, UV sets and extensions supported by the pinned backend. glTF packed occlusion/roughness/metalness channels and normal convention must be handled explicitly. sRGB color/emissive textures and linear data maps, sampler/mip/scale and tangent conventions must be declared and tested. Constant factors are legitimate; no texture file per channel by default.

**First adapter and independent swatch.** Resolve each declared slot to a pinned surface binding and texture coordinate set before forming draw batches. Treat base-color and emissive RGB as sRGB for glTF textures, base-color alpha as linear coverage, and normal/occlusion/roughness/metallic samples as linear data. Read roughness from G and metallic from B of a glTF metallic-roughness texture. Read occlusion from R only when an occlusion texture is actually bound; it may be a separate texture or a shared packed resource. Apply linear factors once. With unit factors and neutral vertex color, a base-color byte 128 decodes to about 0.21586 linear, alpha 128 to 128/255. With occlusion strength 1 and a shared data texel `(51,153,204)`, expect occlusion 0.2, roughness 0.6 and metallic 0.8. Test material inputs before tone mapping, plus a reference-lit asymmetric swatch to catch a normal-axis flip. On a missing UV set/tangent, generate a validated basis for the declared mapping or return the specific unsupported binding. Respect mirrored UV handedness. [Khronos glTF 2.0 material specification](https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html#materials) · [Babylon PBR controls](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/masterPBR/)

Anchor object-space patterns in the recipe frame and continuous landscape patterns in the shared feature frame, with stated metre scale, orientation and repeat. Obtain large-world tile phase from its canonical origin before conversion to render-local floats. Eviction, LOD and render-origin shifts reproduce the same phase at an edge. On fracture retain original exterior mapping on each moving piece and bind each newly exposed face to its declared substrate cap slot. An authorized coating change rebinds only affected instances/slots. In MAT04/MAT06 compare corresponding read-back positions/UVs, pre-shading values and optical coverage across a two-tile seam, a detached piece and an untouched instance. [Destruction and retention fixture requirements](DESTRUCTION_PLAN.md#10-implementation-sequence-and-verification-gates)

Babylon Node Material Editor and NodeMaterial support PBR blocks and features including sheen, clear coat, anisotropy, iridescence and subsurface. Do not create a competing graph editor/compiler/BRDF. Allow trusted pack authors to export a serialized Babylon graph with version, resource pins, input schema, supported block/feature manifest, target backend requirements and predeclared fallback. Studio can preview/edit a local draft via the native editor or a development integration; validate and publish through normal package tooling. Runtime consumes a validated immutable graph; no arbitrary snippet URL, shader injection, dynamic code, uncontrolled loops or external network by default. A trusted render-thread extension may add approved Babylon-specific features after review. Bound graph size, texture samplers, feature combinations, render passes, compile time/resource budgets and shader variants; reject unsupported blocks/inputs before activation. Graph feature support differs by Babylon version, backend and device; verify the actual pinned WebGL/WebGPU paths used by the project. Never claim arbitrary effects work simply because a node graph is expressible.

Sources: [Babylon PBR](https://doc.babylonjs.com/features/featuresDeepDive/materials/using/introToPBR), [NodeMaterial](https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material/nodeMaterial/), [PBR node blocks](https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material/NMEPBR/), [available blocks](https://doc.babylonjs.com/features/featuresDeepDive/materials/node_material/availableNodeBlocks/), [instancing](https://doc.babylonjs.com/features/featuresDeepDive/mesh/copies/instances), [color space](https://doc.babylonjs.com/preparingArtForBabylon/controllingColorSpace/).

## 6. Runtime changes, continuity and other subsystems

Do not implement repainting by mutating a shared Babylon material. A registered action/event (paint, stain, polish, clean, damage, apply/remove compatible covering or replace part) resolves authorized target slot(s), preconditions, duration and effects with ordinary action/event rules. Where supported, an explicit authorized material appearance update fixture may apply at a barrier through the existing event pipeline without a full animated painting mechanic. Update only the affected binding/state revision; cache copy-on-write/rebind; fence stale upload and preview jobs. Persist recipe/params, target key, relevant masks or deterministic seed and authorized changes, not live GPU objects or every generated texture byte. Restore must reproduce the accepted appearance, including unique graffiti/plot markings when supported, without replaying the action. Repainting normally does not change density/fracture; replacing construction revalidates mass, support, colliders, optics and existing obligations and commits atomically through the relevant mechanic. If shader activation fails, retain committed facts and report readiness/failure; never erase history or claim the appearance rendered.

Vision derives optical profiles and observable cues from actual assigned surface recipes, including cutout/transmission and approximate color/finish; hidden substrate, exact texture hash and director labels are not automatically known to an actor. Destruction supplies cap/interior slots with substrate-appropriate material (wood grain cross-section, exposed metal under paint, concrete core) and retains paint/pattern on exterior fragments. Terrain/roads/water use shared material field/feature coordinates, continuous masks and canonical sampling across chunk/LOD boundaries, not a separate random texture origin per chunk. Large authored assets use pinned allowed-variation mappings; named identity constraints can forbid repaint or preserve important markings. GUI skins are separate presentation assets; the no-raster UI rule is not a ban on PBR textures in the world.

## 7. Resource and performance contract

- Use the shared bounded worker pool for semantic role selection, expensive CPU procedural texture/mask generation, resampling/packing and pure descriptor validation; transfer bounded typed buffers, cache and cancel before dispatch. GPU object creation/upload, Babylon graph build/compile activation and disposal belong to the render owner, subject to the existing frame/byte/object budgets and readiness. Do not assume shader compilation or texture upload is nonblocking; measure and prewarm a bounded set when practical; defer noncritical content.
- Separate keys for texture bytes/recipe, compiled feature variant and material parameter/binding; include pinned dependency versions, backend/capabilities, color-space/mapping/sampler and all output-affecting params. Do not include instance identity in shared keys unless its recipe actually depends on it. Use stable keyed draws for each scope/slot/purpose; changing a palette must not change geometry RNG. Keep authoritative exact values separate from permitted presentation quantization; never quantize a hard required color without declared tolerance.
- Share texture and immutable material handles by content/parameters, not one new material per object, per part or per frame. Batch compatible surfaces, use instancing/thin instances where actual shader supports instance tint/attributes; exact per-object appearance that cannot be batched splits only the affected batch. Babylon instances normally share a material: per-instance variation needs validated attribute support or regrouping, not shared uniform mutation. Merge/atlas/array/bake only when semantic picking, texture mapping and variation remain correct. Each distinct material draw group can cost a draw call; a many-slot object does not mandate many separate meshes. Count actual calls, shader variants, texture bytes/mips, compile stalls and upload costs.
- Use lazy texture residency, bounded LRU/reference-counted leases (including preview leases), compressed pinned textures where supported, mipmaps/size tiers, and bounded caches for generated maps. Prefer shared patterns/noise with per-instance seed/tint over thousands of unique 4K maps. Release canceled work and final leases without double disposal; recreate on context loss from pins. Do not put per-frame wear, rain or shimmer through native stock generation; presentation animation uses bounded uniforms or shader time, durable state changes only on actual events. Global weather uniforms/fields may drive compatible surfaces without rewriting all materials.
- Quality tiers may reduce texture resolution, procedural noise, normal detail, reflection/transmission complexity and optional expensive features under explicit capability/semantic preservation policies. If visibility or narrative recognition depends on a feature (transparent glass, a red clue, insignia), do not silently turn it opaque or remove the cue. Report unavailable required realization or negotiate a supported variant. Track requested versus effective features and verify vision/physics contracts separately. Physical mobile evidence is required for device claims. Measure and publish material, texture and variant limits on a representative workload, and bound compilation and GPU memory.

## 8. Studio and verification

Use supported slot mappings, reproducible PBR cues and checked texture
controls in both Models and the authoring preview. Studio can show resolved
substrate/recipe, overrides, type ranges and actual object previews. There is
no permission to change World facts through a swatch. Record visuals, geometry
and resource costs separately. The gates below include prospective runtime
and mobile scope; do not claim an untested row as shipped.

| Gate | Representative evidence |
| --- | --- |
| MAT01 | Independent Vitest and browser checks of per-part/slot material resolution, actual geometry and Babylon bindings including repeated legs, seat edges and imported materials; missing/overlapping/invalid slot, unavailable region and wrong mapping fail. |
| MAT02 | Wood/stone/steel/painted steel/fabric/glass/terrain swatches and representative room; validate linear/sRGB, factors, ORM packing, UV scale, normal/tangent, texture digests, optical distinctions and actual PBR; inspect reference captures. |
| MAT03 | Two independently authored furniture providers share a room design set; deterministic coordinated variation, one hard red painted leg/exception, one incompatible hard room requirement, copied chair except color, and a moved committed chair. Check exact fields and provenance, geometry unchanged where promised, no unintended scope effects. |
| MAT04 | Change one committed binding via authorized event and verify no other instance recolors; stale jobs rejected, replay/save/unload/LOD preserve appearance and keys, cap exposes substrate and optical profiles agree. |
| MAT05 | Load a pinned allowed Babylon PBR node graph and vary exposed typed input in real browser; unsupported feature/block, missing digest, invalid graph/parameter and exceeded budget fail or follow declared allowed fallback. No arbitrary code/network. |
| MAT06 | Terrain/river/road and room design scope across chunks; different scheduling, one/multiple workers, reload and LOD preserve canonical recipes/mapping and do not create visible seams. |
| MAT07 | Stream a dense repeated furniture/building/forest fixture, vary tint, switch one material, churn chunk/preview leases and quality; inspect actual draw calls, texture/variant counts, uploads/compile stalls, memory and frame intervals on desktop and chosen physical mobile profile. Counts plateau under bounded churn; no shared state contamination or leaks. |
| MAT08 | Provider manifest includes supported slot/material/mapping domains and boundary/negative cases; fixed lighting/camera swatches, four sides + close-up and whole room shots; actual agent inspection and explicit baseline review. Inject wrong material binding, channel/color-space bug, mismatch and stale shared mutation to prove independent oracles fail. Studio shows resolved bindings and provenance, no authority bypass. |

Report exact seeds, pins, scopes/slot keys, requested/resolved/effective values, reasons, resource counts and reference captures. Keep per-frame telemetry bounded. Do not accept a visually plausible shader as proof of a material's actual physical properties, or a correct JSON descriptor as proof that the pixels and semantic slots were realized.
