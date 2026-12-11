# Browser client

[Applications](../README.md) · [Stage 1](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md) · [Runtime and fixture notes](runtime-notes.md)

Vite serves the [cold menu](index.html), the [player world](world.html), the [probe](probe.html), and [Studio](studio.html) at their
public routes. Document entries and workspace metadata stay at the client root. Their
launch, worker and presentation implementations live with their owners:

| Branch                                                    | What to look for                                                                         |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [player](player/README.md)                                | Seeded World launch and cold checkpoint continuation.                                    |
| [ui](ui/README.md)                                        | Cold player menu, settings and DOM styles.                                               |
| [diagnostics](diagnostics/README.md)                      | Browser smoke flows and the telemetry installation.                                      |
| [compute](compute/README.md)                              | Worker owner, transport protocol and logical worker jobs.                                |
| [assets](assets/README.md)                                | Studio preview jobs and committed asset reconstruction.                                  |
| [rendering](rendering/README.md)                          | Shared Babylon presentation, surfaces, and material batching.                            |
| [physics](physics/README.md)                              | Native collider activation and checked contact queries.                                  |
| [perception](perception/README.md) | Stamped static optical surface queries; distinct from physical contact and actor recognition. |
| [world](world/README.md)                                  | Cold checkpoint storage and authoritative asset readout.                                 |
| [semantics](semantics/README.md)                          | Scoped semantic observations and bindings; authored rules live with their content packs. |
| [spatial](spatial/README.md)                              | Pure geometry readback, physical specialists, and witness helpers.                       |
| [composition](composition/README.md)                      | Installed editions, shared role solving, World commit and recovery.                      |
| [terrain](terrain/README.md)                              | Upland terrain generation, rendering and narrow native surface window.                   |
| [hall](hall/README.md) and [crossing](crossing/README.md) | Two-storey hall and bank-to-bank bridge compositions.                                    |

## Which layer owns what?

| Responsibility                                                                                                       | Where it belongs                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Declare **what the requested world must satisfy**: typed vocabulary, units, requirements and rules.                  | Admission and normalized semantic IR are in [contracts](../../packages/contracts/README.md). Reusable authored policy lives in content packs, for example [settlement access](../../asset-packs/settlement/semantics/README.md). Historical pinned recipes retain their original authoring.                                                                                                            |
| Bind semantic roles, evaluate registered predicates and retain unknown evidence.                                     | The reusable [solver](../../packages/solver/README.md). It does not infer that a passage exists from a mesh or an entity name.                                                                                                                                                                                                                                                                         |
| Produce or independently measure **what can physically fit**: footprints, surfaces, openings, support and collision. | Reusable geometry and concrete providers live in the [asset packs](../../asset-packs/README.md) against the [SDK](../../packages/asset-sdk/README.md). [Shared exact triangle surveys](spatial/README.md) serve client joins without knowing semantic roles. The [headless World host](../world-host/README.md) owns saved-edition compatibility; the browser only consumes verified cottage geometry. |
| Bind geometry to an admitted command, verify the exact candidate and publish it once.                                | Feature adapters in the client compose trusted providers with [generation](../../packages/generation/README.md) and the [World journal](../../packages/world/README.md). [The hall module](hall/README.md) is one example; render and physics residency aren't journal writes.                                                                                                                         |
| Schedule browser work, install Babylon/Havok resources, and display input, rendering and diagnostics.                | The browser client owns these platform adapters and leases; [render projections](rendering/README.md) are shared by scenes. Disposable render meshes are distinct from durable World state and physical evidence.                                                                                                                                                                                      |

For example, `settlement:leadsToDoor(road, house)` expresses a required relationship. The
solver decides which offers could satisfy it. Surveyed support and actual doorway geometry
provide evidence, and the World writer rechecks the joined result before adding the relation.
The historical [parcel and cottage editions](../world-host/compatibility/river-site/README.md) live in the headless World host. Only their [preview projection](rendering/previews/README.md) stays in the browser.

The [hall](hall/README.md) and [river crossing](crossing/README.md) execute through the
same [finite composition host](composition/README.md). The installed-entry registry uses the
World's exact catalog pin, not a caller's scenario name, to select the active recipe. Both
fixtures retain independently measured geometry, roles and evidence. This exercises two
different capability combinations; it is not automatic search over arbitrary provider
combinations in an occupied World. The older cottage adapter remains a finite fixture and keeps its original lock and witness.

The [access composition](composition/README.md#demand-led-access) is the first same-catalog
alternative: the semantic context determines which obligations apply, candidate spatial
specialists provide actual support and clearance, and F11 reconstructs the accepted candidate
before publishing. Fixture folders are compatibility entry points, not a model for adding
another case to the rules engine.
