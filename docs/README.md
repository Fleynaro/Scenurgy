# Scenurgy design documentation

[Repository root](../README.md) · [Contributor requirements](../AGENTS.md) · [User guide and native captures](../apps/client/generation/README.md)

[Vector World](VECTOR_WORLD_GENERATION_PLAN.md) is the generation foundation.
The director may control any supported characteristic, at any supported scale,
from distributions and district contexts to an exact object transform. The
engine chooses unspecified details. Shapes and scoped parameters are input
data; no named scenario, prescribed object list, or private provider ID is
needed for ordinary generation.

| Area | Document and responsibility |
| --- | --- |
| Generation | [Design and acceptance matrix](VECTOR_WORLD_GENERATION_PLAN.md), [urban world milestones](URBAN_WORLDS_PLAN.md), [six editor checks](URBAN_WORLDS_EDITOR_QA.md), [spatial layout](SPATIAL_LAYOUT_PLAN.md), [adversarial test design](tests/README.md) |
| Engine | [Architecture and roadmap](IMPLEMENTATION_PLAN.md), [World/ECS](WORLD_ENTITY_ECS_PLAN.md), [narrative and authority stress tests](NARRATIVE_DIRECTOR_STRESS_TESTS.md) |
| Assets | [Builder contracts](BUILDER_ARCHITECTURE_PLAN.md), [material contracts](MATERIALS_PLAN.md), [indoor stock](INDOOR_OBJECTS_CATALOG.md), [visual targets](images/README.md) |
| Runtime | [Physics](PHYSICS_PLAN.md), [visual recognition](SEMANTIC_VISION_PLAN.md), [destruction](DESTRUCTION_PLAN.md) |
| Clients and verification | [GUI](GUI_PLAN.md), [test plan](TESTING_PLAN.md), [Models visual review](ASSET_GALLERY_RENDER_REVIEW.md) |
| Decisions and status | [ADRs](adr/README.md), [active issue register](PROJECT_ISSUES.md), [generation design review](VECTOR_WORLD_GENERATION_REVIEW.md) |

The design notes distinguish the shipped editor and observer preview from
proposed gameplay and durable state integration. Check the current source
and recorded tests before claiming a feature works. Record test inputs,
versions, device, and observable outcomes when publishing new evidence.

For object controls and fracture, see [runtime interactions](OBJECT_INTERACTIONS_PLAN.md) and [destruction](DESTRUCTION_PLAN.md). The Vector authoring path is independent of both Models presentation and optional prompt relay.
