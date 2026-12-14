# Scenurgy — Composable Builder and Asset Architecture

[Documentation](README.md) · [Asset SDK](../packages/asset-sdk/README.md) · [Generation pack](../asset-packs/generation/README.md)

## 1. Goal and governing decisions

An asset builder produces one coherent native asset family. Each family exposes
composable parameters and actual typed output. The generator uses a class,
context, seed and local physical constraints, not a specific implementation's
private call. Independent compatible builders therefore substitute without
teaching the generator new scenario branches.

## 2. Provider responsibilities and granularity

Split by cohesive algorithm and responsibility, never one builder per colour,
style or preset. One provider can expose two related operations if they share
invariants; unrelated geometry, material, behaviour and presentation have
separate owners. A builder API describes units, ranges, declared defaults,
scope, cancellation, failure types, semantic part keys and native bounds.

Domain planners for terrain, roads/urban, and interiors consume reusable
processes with explicit metre-frame inputs. A city layout is not a prefab and
does not delegate policy to a particular house builder. Scene generation and
the Models viewer may both use some native build operations without sharing
an authoritative state or a renderer.

## 3. Semantics, style and context

### 3.1 Style blending

A context can include independent axes such as era, gothic, royal, sci-fi,
density, cost and warmth. Each adapter maps only supported axes to relevant
native details. Finishing, material, trim, frame depth and silhouette should
not reduce to one modifier or whole-object style enum. Presets are editable
inputs to the same contract. Preserve an explicit zero; use seed streams only
where no hard request fixes a value.

### 3.2 Context without global mutable access

Pass bounded effective context as a value, with local geometry constraints
and representation tier. A room or district override applies by precedence,
not by mutation of a global defaults object. Use a stable deterministic seed
without a shared mutable PRNG across tasks. Unrelated providers, floor
selection and document order must not arbitrarily affect a retained object.

## 4. Common SDK and provider lifecycle

The [asset SDK](../packages/asset-sdk/README.md) owns prepared descriptors and
versioned bindings. The [generation resolver](../asset-packs/generation/resolver/README.md)
owns candidate selection and measured adapter output for preview. Callers
declare class, footprint constraints, seed/LOD/context, optional exact provider
and property keys, then accept verified native geometry plus effective inputs
or a typed issue. Candidate rejection for an incompatible class/fit is
distinct from failure or exhausted budgets. Do not hide a builder bug by
substituting a proxy.

### 4.1 Manifest and invocation data

Advertise stable ID and supported classes or operations by trusted registration.
Runtime descriptors crossing to the client are plain validated data. Public
inputs cannot execute scripts or import modules. Representation choices belong
to their dedicated parameters, not an unvalidated arbitrary field.

### 4.2 Prepared descriptors and cross-pack interoperability

Use construction parts with stable IDs; render triangle ranges identify the
actual corresponding pieces. Describe applicable slots, sockets/ports,
rotation and frame, support surfaces, collision, optical attribution,
fracture and LOD behavior explicitly; declare unsupported behavior rather than
inventing it. Retain part identities across batching, resource updates and
view tiers. Test cross-pack port exchanges with measured transforms and real
openings, contact or clearance. No pack is expected to provide the whole
scene or override other packs' authority.

### 4.3 Authored designs and permitted variation

A particular recognizable design is not a fuzzy style match. An exact
provider pin specifies the installed realization; independently defined
stable recipe identity and allowed variations distinguish a model, version,
and named individual. Preserve protected silhouette, colours, markings,
dimensions and semantic part continuity where the contract requires them.
Exact identity and display are independent of any future gameplay or durable
entity identification. See [setting-content ADR](adr/0002-setting-content-and-first-generator.md).

## 5. Generation integration

[Vector World](VECTOR_WORLD_GENERATION_PLAN.md#5-native-provider-boundary)
uses the physical builder in a limited visible placement or module. Native
road and room adapters take explicit graph sections or port frames. Basic
stock adapters use measured local bounds and optional transforms, choose
context-appropriate material/geometry controls, and preserve requested values.
Capability does not imply a plan should place everything or connect
incompatible bodies.

## 9. Streaming and schedule-independent generation

Regions choose a coherent stock and palette while their children may be
constructed on demand. Ownership and transformed asset bounds remain
stable across worker/request order, detail and rebase. Keep geometry
measures local to the frame and single owner. An overlap can demand an
asset without duplicate placement. Native port widths and seam endpoints
must not change when another page loads or LOD changes.

## 10. Performance: batching, caching and resource ownership

### 10.1 Batch without changing semantics

Batch compatible parts and share reusable buffers when semantics, materials,
rig, lifetime and frame contracts permit. Keep independently selectable part
identities. Avoid eager background interiors, unused dense damage meshes and
all-pairs candidate comparisons. Worker outputs own transferable storage;
detach neither a cached source nor arrays referenced by live rendering.

### 10.2 Correct cache keys and invalidation

A cached measured template must include every effective construction input and
applicable footprint check, variant, provider version and LOD. Group identical
stock, not unrelated occurrences. If a context or host input changes, re-admit
or use a demonstrably compatible cache key. Route- or aperture-specific output
cannot be reused based on class alone. Bound worker-local and visible resource
leases and describe what gets recomputed.

## 12. Risk resolution and verification

### 12.1 Builder regression gates

1. Document real inputs and outputs; test defaults plus explicit zero and
   incompatible/missing parameters.
2. Use independent measured vertices for shape, clearances and supports.
   Check compatible transforms, anchors and native contacts.
3. Hold part identity and requested physical meaning across all supported
   LODs, material tiers, cache/eviction and build order.
4. Register an alternative independently implemented native class without
   changing layout. Confirm exact pins do not silently select another
   provider.
5. Inspect representative Babylon renders in proper PBR lighting. Do not
   bake scene lighting or manufacture normals/roughness unrelated to stated
   materials. Record native latency, bytes and draw behaviour for relevant
   inputs; do not infer phone readiness from desktop visuals.

See [Testing](TESTING_PLAN.md), [asset-pack requirements](../asset-packs/AGENTS.md)
and the [issue register](PROJECT_ISSUES.md).
