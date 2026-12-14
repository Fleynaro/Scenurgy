# star-wars asset pack — builder requirements

Inherits [repository AGENTS.md](../../AGENTS.md) and [asset pack AGENTS.md](../AGENTS.md). These rules apply to this entire pack.

## Composable parameter and builder documentation gate

Follow the [shared variation and screenshot requirements](../AGENTS.md#4-maximum-composable-variation-and-reproducible-examples). Expose independent low-level controls; whole-object styles are editable parameter presets, never opaque style enums. Document each builder's parameters in its own README (or link its canonical reference) and embed genuine generated screenshots. The shared gate applies even where historical recipes must remain unchanged.

## Visual realism gate

Apply the [shared realism and efficient PBR rules](../AGENTS.md#6-visual-realism-and-efficient-pbr) to every Star Wars builder and assembled level. Do not bake scene lighting into textures or vertex colours. Emitters stay separate from the wall and floor materials they light. Reuse parameterized wall, floor, light and window materials across modules; check joins and physically plausible responses in a properly lit production scene. A glazing panel should reveal the real geometry behind it, not a backdrop used to hide a missing room.
- For realistic previews and README frames, apply the [shared context and HD rules](../AGENTS.md#7-reusable-context-scenes-and-material-quality).

## Mandatory builder acceptance rules

These requirements are release gates, not optional suggestions. Apply them to every new builder and every modification of an existing builder, including geometry helpers, composed providers and gallery-only examples. Read the repository-wide instructions and the governing SDK, builder, materials, testing and Semantic Vision plans first. Preserve public contracts and pinned historical recipes.

### 1. Abundant English mathematical documentation

- Write extensive, meaningful English TSDoc and inline comments throughout builder implementation and its mathematical helpers. Document every class, interface, field, function, method, parameter and return contract, including internal helpers. Explain units, ranges, coordinate frames, axes, handedness, origins, ownership and invariants.
- Explain every non-obvious equation, geometric construction, interpolation, projection, transformation, normal/winding calculation, numerical tolerance, branch, boundary case, degeneracy, fallback and optimization at its point of use. Include derivations or references and small worked examples when needed. A reader must understand the algorithm without reverse-engineering it.
- Explain the purpose, origin and expected effect of every nontrivial numeric constant, dimension, ratio, threshold, coefficient, station coordinate and lookup table. Distinguish reference-derived dimensions from artistic choices, physical constraints and numerical safeguards. Group related values under descriptive names; document table columns and coordinate units. Never leave unexplained magic numbers in geometry.
- Explain why decisions are made and what changing them affects, not merely what syntax does. Comment meaningful blocks inside long algorithms; an introductory comment alone is insufficient. Keep comments synchronized with code. Do not pad with useless syntax restatements or measure compliance by comment count.
- Update the builder README with the algorithm, coordinate conventions, parameter meanings, visual references, semantic hierarchy, LOD strategy, budgets and reproduction commands. Documentation must be sufficient for another engineer or agent to maintain the builder confidently.

### 2. Fine-grained construction semantics for Semantic Vision

- Semantic annotation is a first-class output of procedural construction, not a later naming pass or a gallery decoration. Every generated physical surface must have an explicit, valid construction-derived surface-slot binding to a semantic part, substance, appearance and optical properties through the public SDK. No anonymous or silently generic geometry.
- Decompose models into a detailed hierarchy of meaningful recognizable, structural, functional and interactive components, including small features where a viewer or actor could distinguish them. Do not stop at coarse labels such as hull, furniture, building or terrain when distinct subcomponents exist. For example, distinguish individual doors, handles, windows, panes, frames, hinges, seats, legs, drawers, engines, nozzles, emitters, antennas, landing gear, panels, exposed beams and their meaningful subassemblies where present. Annotate generated decorative and repeated features too, at an appropriate granularity.
- Give individually recognizable or independently addressable occurrences stable local IDs, semantic types, parent relations and correct poses; do not collapse distinct instances merely because they share geometry or material. Use deterministic feature addressing rather than mesh order, transient indices or random allocation order. Use the existing extensible semantic vocabulary and register missing types through pack contracts. Avoid inventing duplicate aliases for the same concept.
- Describe material substance separately from appearance, and represent optical behavior (opaque, transmissive or other SDK-supported responses) accurately. Distinguish visually meaningful material boundaries even within one component. Expose applicable attachment, support, interaction and fracture evidence through existing contracts; do not invent unsupported capabilities. Collision proxies are not optical truth.
- Batching, instancing and mesh merging must preserve the mapping from hit geometry or primitive ranges to the correct semantic part and surface slot. Do not create a separate render mesh, ECS entity or draw call for every labeled feature just to provide annotation. Prefer compact range metadata and stable identities; measure metadata overhead.
- Preserve identity across regeneration with the same admitted recipe, and across all LODs for surviving features. Optional, missing, unfinished, opened or destroyed parts must not be falsely reported as present. If a finer feature is geometrically omitted at a coarse LOD, preserve its logical identity where applicable but never invent a visible hit for absent geometry. Respect observer-relative occlusion, resolution and recognition; hidden ground truth must not leak into an NPC's observations.
- Review the actual constructed geometry for coverage and granularity. Test independent optical/picking probes against representative distinct parts, repeated instances, material boundaries, optional components and occluded targets where the available runtime supports them. Verify valid slot/part references and hierarchy at every LOD and representative parameter extremes. If a required SDK capability is missing, record the concrete blocker in PROJECT_ISSUES.md and report incomplete verification rather than replacing detailed annotation with a generic label or claiming vision is implemented.

### 3. Real provider-owned LOD levels

- Every visual builder MUST supply at least three meaningful levels: LOD0 (near/high detail), LOD1 (medium), LOD2 (far). Additional levels are allowed. A nonvisual provider must document why render LOD is not applicable; a visual builder cannot silently opt out.
- Implement distinct, deterministic geometry recipes, not three names pointing to the same buffers. Reduce detail progressively using appropriate algorithmic simplification, tessellation, detail omission, material consolidation and batching while preserving recognizable silhouette, principal structure and relevant semantic/optical boundaries. Near geometry must have sufficient detail for close inspection; avoid both crude low-poly appearance and excessive tessellation.
- Declare each level through the existing SDK construction/LOD contract, including truthful triangle/byte budgets, geometric deviation, semantic coverage and required ports. Keep dimensions, placement, identity, material meaning and required attachment/support interfaces consistent. Do not let a render LOD switch mutate committed World facts, physical contact geometry or gameplay state.
- Build only the requested representation, with bounded worker computation and transferable buffer ownership. Avoid unnecessary full-detail intermediate allocations. Optimize draw calls, vertices, indices, memory and GPU uploads with mobile devices in mind.
- Test actual generated triangle/vertex counts, buffer bytes, geometry validity, semantic mapping, required ports and deterministic rebuilds at every level. Check that complexity meaningfully decreases on representative nondegenerate models. Render and inspect all three levels from comparable cameras with fixed parameters and seed; capture multiple sides and perspective. Check close-up quality, silhouette, optical gaps and parameter extremes. Record measured costs and honest limitations; desktop-only tests do not establish smartphone performance.

### 4. Connectable interiors and reference presets

- A room, hall or other enclosed level module must expose at least one genuine, unobstructed Levels passage mouth: finished floor centre, outward bearing, clear dimensions and profile. Construct the matching void in both optical and collision geometry, and preserve the same attachment at every detail level. Use the [shared Levels connection contract](../levels/plan/connection.ts); a mismatched profile or level needs an explicit adapter, not a hidden offset or stretched mesh.
- Keep every independently reusable prop or architectural component in a separately configurable builder. Assemble via public geometry and placement contracts, not private mesh conventions or World-specific cases. A decorative exterior bay and a human-scale passage are distinct ports.
- Start the default editable preset from the visual reference and confirm canonical names against the Star Wars Databank or official media. Treat the reference as a set of parameter values, not a mode in the implementation. Test substantially different dimensions, topology and finishes outside the supplied screenshots. Document and capture the default and at least one meaningful variation.

### Definition of done

Before committing a builder change, review the three gates above, run the applicable local fixture matrix and semantic/geometry checks, inspect actual rendered images and record evidence in the builder documentation or verification report. Do not waive these requirements merely because an existing model or test passes. Existing noncompliant builders must be brought into compliance when modified; report known remaining gaps explicitly. Do not claim a test, optical query, visual review or performance measurement that was not actually performed.

## Destructible stock and section materials

Apply the mandatory [solid-fracture and object-specific section-material contract](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to every applicable builder here. A new cut through solid stock may not expose an empty shell; the cut material is authored for that object, not copied from another.

## Shared material quality, destruction and interactions

- Follow the [shared Babylon material quality contract](../AGENTS.md#7-reusable-context-scenes-and-material-quality): Eco, Standard, HD and Ultra HD are independently selectable from geometry LOD. Use meaningful, composable material features at each supported tier; document capability fallbacks and verify real close-up quality. Never bake scene light into assets.
- Apply the [shared fracture policy by construction and substance](../AGENTS.md#8-continuous-solid-fracture-and-object-specific-section-materials) to applicable parts: continuous solid stock, intentional interior voids, glass, thin partitions, protected Levels boundaries, and support-aware detachment. Builders declare evidence and section stock; the shared runtime resolves damage. Document unsupported/nonvisual cases rather than advertising unsupported tiers or damage.
- Apply the [shared live interaction standard](../AGENTS.md#9-runtime-interactions-and-simulation-controls) to meaningful mechanisms and effects. Publish independently addressable runtime controls only for actual installed capabilities; do not confuse visual settings, generation parameters or a proxy with a simulation.

## Device budgets and geometry quality

- Apply the [shared geometry-quality standard](../AGENTS.md#10-device-budgets-and-geometry-quality). Account for affordable mobile geometry and optional authored close-up detail independently of distance LOD and material quality.

## Game-facing control checklist

- Follow the [game-facing audit and linked motion standard](../AGENTS.md#91-game-facing-inventory-and-linked-motion). Review doors, lifts, landing gear, boarding ramps, canopies, flight surfaces, steering, hangar fixtures and separately controllable glow. Showcase motion and cosmetic props do not implement targeting, weapons or flight dynamics. Verify installed live behavior and distinguish it from recipe parameters.
