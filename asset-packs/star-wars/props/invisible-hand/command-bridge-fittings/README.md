# Invisible Hand · command bridge fittings

[Props](../../README.md) · [Star Wars](../../../README.md) · [Public API](index.ts)

Five standalone builders for the forward command bridge. The first recipe of each card follows the supplied bridge references: raked lime-lit consoles, split displays, overhead screen brackets, slatted crew seats and the tall centre seat. The [official film clip](https://www.starwars.com/video/grievous-meets-anakin) supplies location context. Card names describe the generated fittings, not catalog numbers or canonical dimensions. These are authored shapes, not extracted models, stills or textures.

| Builder · examples and controls                | Key               | Controls excluding LOD | Default triangles near / mid / far |
| ---------------------------------------------- | ----------------- | ---------------------: | ---------------------------------: |
| [Bridge console rail](console/README.md)       | `bridge-console`  |                     27 |                   1080 / 792 / 404 |
| [Bridge operator terminal](terminal/README.md) | `bridge-terminal` |                     25 |                   1180 / 760 / 412 |
| [Suspended bridge display](pendant/README.md)  | `bridge-pendant`  |                     25 |                   1332 / 708 / 220 |
| [Bridge operator seat](seat/README.md)         | `bridge-seat`     |                     22 |                    816 / 560 / 384 |
| [Bridge command chair](chair/README.md)        | `command-chair`   |                     26 |                  2020 / 1228 / 572 |

## Composition

Use the same recipes in Models and in a room. These placements illustrate independent edits; there are no special-case switches for the bridge in the general generator.

```ts
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import {
  buildBridgeFitting,
  planBridgeFitting,
  placeBridgeFitting,
} from "@scenurgy/star-wars-pack/props/invisible-hand/command-bridge-fittings";

const reservation = planBridgeFitting("bridge-terminal", { wings: false });
const local = buildBridgeFitting("bridge-seat", 0, { slats: 5 });
const meshes: GalleryMesh[] = [];
const hanging = placeBridgeFitting(
  meshes,
  1,
  "bridge-pendant",
  { id: "overhead.a", at: [0, 5.4, 2], yaw: Math.PI },
  { panels: 3, width: 2.7, drop: 2.4 },
);
```

- The datum is at the support plane. Y is up, X runs across a row; +Z faces the reader on displays and is the direction a sitter looks. Yaw rotates +Z towards +X in radians. Plan first for the actual clearance envelope: protrusions, set-backs and mitres need not be centred on the mount.
- The fitting’s local +Z socket axis points down for a `star-wars:hand.deckMount` or up for a `star-wars:bridgeFit.ceilingMount`. Mate it to the opposing host normal at the origin with 1 mm tolerance. Loads are nominal modelling values scaled by volume, not engineering ratings. The host still checks bearing surfaces, headroom and adjacent clearances.
- Local plans carry construction, part-local ports, material slots and stable static colliders, not optics. A build emits only the requested LOD plus compound contact triangles. Installation prefixes optical owners and slots, transforms the private buffers, and appends only on success. Construction stays local; compose its poses with the returned `deckPose` once. The returned bounds of a placed instance are a conservative rotated envelope. Static boxes can overestimate curved, angled or raked surfaces: do not use these for picking or as proof of exact rail seams.
- Repeated parts are grouped by occurrence. Each surface range resolves to one slot and one part; groups do not themselves claim hits. Logical parts persist between detail levels, but omitted geometry is absent from that level’s exact owners. Switching an optional part off removes it from the recipe. Screen glyphs and glowing inserts are opaque, static, emissive PBR details. They do not install dynamic point lights, gameplay state or animated readouts.

## Joining chords

For adjacent rails of matching depth, scale and cross-section, align the right joint of the first with the left joint of the next. For an orientation change of +50°, set `rightMiter: 25` on the first and `leftMiter: -25` on the second. Installation yaw uses **radians**; the cut controls use **degrees**. The two half-angles make both cut planes coincide with opposite normals. Match the profile controls for a flush seam; the port alone does not fix a mismatched height.

If the first centre is P, its yaw is α and the next yaw is β, use the world-space basis e(θ) = (cos θ, 0, −sin θ). The next centre is **P + (w₁ e(α) + w₂ e(β)) / 2** using the two scaled centreline lengths, not the wider axis-aligned envelopes. Each joint supports a signed turn of up to 84°. Use multiple chords for a longer sweep; leave room for the inside corners, chairs and operators.

## Verification

From the repository root, run `npx vitest run tests/integration/assets/bridge-fittings.test.ts`. The focused suite compares the public SDK workshop provider and direct assembly buffers for all 15 recipes at three LODs, checks real support triangles, opposed end normals and transformed full shoe edges at five turns, and probes visible owners, occluded lights, monitor layers and open slats. It also covers extreme values, topology switches, invalid and incomplete inputs. This is a geometry and SDK check, not an NPC recognition or device-performance certification.

The linked pictures use the actual Models Babylon renderer and workshop cards in headless Chromium with SwiftShader. Source frames: 800 × 640, studio 1.02, no grid, spin or wireframe. The first preset is the default. For the same perspective set camera alpha to 1.046 radians, beta to 1.17 (1.765 for the pendant), then multiply the fitted camera radius by 0.812, 0.88, 0.85, 0.858 or 0.883 in the table order. Front, left, back and right use the standard view commands. The measured byte costs count actual position, normal and index buffers, not driver overhead or mobile frame time.
