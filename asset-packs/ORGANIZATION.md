# Asset pack organization

[Asset packs](README.md) · [Acceptance rules](AGENTS.md) · [Asset SDK](../packages/asset-sdk/README.md)

Use the same public entry points and documentation layout for new builders. When touching older packs, migrate only the affected internals; preserve package exports and recipe/provider IDs. Moving an existing builder is not a reason to change a pinned scene, receipt, or stock identity.

## One pack, coherent builder families

- A pack root has `README.md`, `AGENTS.md`, and `package.json`. Add a public `index.ts` when packages consume its API, `gallery.ts` for trusted model-library previews and `manifest.ts` only for a capability that is actually installed. Do not import preview examples into the World writer merely to make them discoverable.
- Group related builders by construction and verification rules. An individual builder folder has a README with its parameter contract, generated images, expected geometry costs and reproduction notes. Public entry points and asset IDs are stable; descriptive names, gallery groups and folder moves are not authority to reinterpret an archived recipe.
- Use shared helpers for the same geometry and physical measurements; a pack's private helpers are not cross-pack contracts. Include material, optics, collision and LOD evidence as applicable. Tests should independently exercise an unseen shape or composition as well as examples.
- A style preset is editable data. Prefer independent shape, profile, construction, material, wear and dressing controls. Do not branch on setting or example names such as hospital, medieval, sci-fi, or royal to choose a separate generation algorithm.

## Domain boundaries for the current expansion

- **Levels** owns traversable interior shells, openings, support, stairs and their graph. Exterior terrain, furniture, street fixtures and distant scenery remain independent. A window must distinguish the hole, frame and glazing; a painted sky is not a view through a shell.
- **Nature** owns vegetation, rocks and other natural stock. A richer Gallery builder does not automatically upgrade historical biome stock or a saved world's scatter.
- **Routes** owns path/frame, road and sidewalk profiles, rail and pedestrian alignments, ramps, stairs, bridges and verified joins. A common endpoint contract compares pose and required cross-section evidence. Incompatible boundaries need an explicit transition or must refuse; a two-dimensional crossing is not permission to connect different elevations.
- **Streetscape** owns fixtures and fencing. Their supports, curb and roadside mounts can use declared ports. The pack does not own the road or rail graph, and fittings do not silently install city-generation policy.

These ownership boundaries do not claim that every combination is currently implemented. Record the supported scope, resource limits and observed refusals along with the validation for each addition.
