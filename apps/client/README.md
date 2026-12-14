# Browser client

[Applications](../README.md) · [Stage 1](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Runtime and fixture notes](runtime-notes.md)

The [React application](ui/Application.tsx) handles in-tab player navigation and browser history. The menu, Asset Browser, generation workspace, terrain demo and diagnostic preview share one document. Each route owns its resources until it unmounts. [Free flight](player/README.md#free-flight-and-selection) is a camera change within a route. Studio remains a separate entry.

Vite serves the [cold menu](index.html), the [player world](world.html), the [probe](probe.html), the [Asset Browser](models.html), and [Studio](studio.html) at their
public routes. Document entries and workspace metadata stay at the client root. Their
launch, worker and presentation implementations live with their owners:

| Branch                                                    | What to look for                                                                              |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| [player](player/README.md)                                | Seeded World launch and cold checkpoint continuation.                                         |
| [gallery](gallery/README.md)                              | Pack discovery, card previews and the isolated model viewer.                                  |
| [ui](ui/README.md)                                        | Cold player menu, settings and DOM styles.                                                    |
| [diagnostics](diagnostics/README.md)                      | Browser smoke flows and the telemetry installation.                                           |
| [compute](compute/README.md)                              | Worker owner, transport protocol and logical worker jobs.                                     |
| [assets](assets/README.md)                                | Studio preview jobs and committed asset reconstruction.                                       |
| [rendering](rendering/README.md)                          | Shared Babylon presentation, surfaces, and material batching.                                 |
| [physics](physics/README.md)                              | Native collider activation and checked contact queries.                                       |
| [perception](perception/README.md)                        | Stamped static optical surface queries; distinct from physical contact and actor recognition. |
| [world](world/README.md)                                  | Cold checkpoint storage and authoritative asset readout.                                      |
| [composition](composition/README.md)                      | Access-provider discovery, shared role solving, World commit and recovery.                    |
| [terrain](terrain/README.md)                              | Upland terrain generation, rendering and narrow native surface window.                        |
| [hall](hall/README.md) and [crossing](crossing/README.md) | Exact-lock compatibility examples for the two-storey hall and bank-to-bank bridge.            |

Use the [motion editor](gallery/motion/README.md) for a rigged asset. The gallery samples a selected motion provider, sends short bake jobs to a worker and exposes pose diagnostics. Sensor or semantic part observations come from a host when available. A contact marker is local to the preview.

## Which layer owns what?

| Responsibility                                                                                                       | Where it belongs                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Declare **what the requested world must satisfy**: typed vocabulary, units, requirements and rules.                  | Admission and normalized semantic IR are in [contracts](../../packages/contracts/README.md). Reusable authored policy lives in content packs, for example [settlement access](../../asset-packs/settlement/semantics/README.md). Historical pinned recipes retain their original authoring.                                                                                                                                                                      |
| Bind semantic roles, evaluate registered predicates and retain unknown evidence.                                     | The reusable [solver](../../packages/solver/README.md). It does not infer that a passage exists from a mesh or an entity name.                                                                                                                                                                                                                                                                                                                                   |
| Produce or independently measure **what can physically fit**: footprints, surfaces, openings, support and collision. | Reusable geometry and concrete providers live in the [asset packs](../../asset-packs/README.md) against the [SDK](../../packages/asset-sdk/README.md). [Shared exact triangle surveys](../../packages/generation/spatial/routes/README.md) serve client joins without knowing semantic roles. The [settlement pack](../../asset-packs/settlement/compatibility/README.md) owns saved-edition compatibility; the browser only consumes verified cottage geometry. |
| Bind geometry to an admitted command, verify the exact candidate and publish it once.                                | Feature adapters in the client compose trusted providers with [generation](../../packages/generation/README.md) and the [World journal](../../packages/world/README.md). [The hall module](hall/README.md) is one example; render and physics residency aren't journal writes.                                                                                                                                                                                   |
| Schedule browser work, install Babylon/Havok resources, and display input, rendering and diagnostics.                | The browser client owns these platform adapters and leases; [render projections](rendering/README.md) are shared by scenes. Disposable render meshes are distinct from durable World state and physical evidence.                                                                                                                                                                                                                                                |

For example, `settlement:leadsToDoor(road, house)` expresses a required relationship. The
solver decides which offers could satisfy it. Surveyed support and actual doorway geometry
provide evidence, and the World writer rechecks the joined result before adding the relation.
The historical [parcel and cottage editions](../../asset-packs/settlement/compatibility/river-site/README.md) live in the headless World host. Only their [preview projection](rendering/previews/README.md) stays in the browser.

The [hall](hall/README.md) and [river crossing](crossing/README.md) keep their measured geometry and historical witnesses on the [finite composition host](composition/README.md). The [compatibility regression](../../tests/integration/crossing/crossing-generation.test.ts) explicitly links their two exact catalogs. The default dispatcher returns `Unsupported` for those catalogs. The older cottage adapter likewise retains its original lock and witness.

The [access installation](composition/README.md#demand-led-access) accepts one area and one straight, horizontal passage on the fresh reference survey. Pack rules derive its required capabilities from the observed scope. Registered providers supply alternatives under that catalog, and F11 rebuilds the selected geometry before publication. A compatible subtype or independently installed design can supply the passage. A hard design pin limits eligibility to that design.
