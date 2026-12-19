# Stalinka · Сталинка

[Russia housing](../README.md) · [Control reference](controls.md) · [Builder gates](../../AGENTS.md) · [Materials](../../../docs/MATERIALS_PLAN.md) · [Vision](../../../docs/SEMANTIC_VISION_PLAN.md) · [Fracture](../../../docs/DESTRUCTION_PLAN.md)

Open **Models → Russia → Residential buildings → Stalinka**. Choose an editable example or use the signed `russia:stalinka` operation. The default exterior and optional apartment plans share the same facade survey. It does not silently opt towns into regional housing.

![Raised ochre corner and return wing](corner.jpg)

![Repetitive attic pavilions and a tall upper order](parade.jpg)

![Rusticated street, window joinery and recessed entrance](portal.jpg)

## Composing an exterior

The seven supplied photographs informed the rhythm of cut-stone plinths, tall shop windows, emphatic entrance bays, alternating rustication, iron versus cast railings, double-height columns, deep projecting crowns and raised corners. They are **not** surface maps. The eight examples in [gallery.ts](gallery.ts) are data, not branches in construction: an ochre street corner, long champagne parade frontage, grey limestone order, arched two-tone entrance, canted oriels, plain walk-up, pale fluted block and green return wing. Each can be taken apart. For example:

```ts
import { decodeStalinka, surveyStalinka } from "@scenurgy/russia-pack";
const request = decodeStalinka({
  corner: "right",
  wingBays: 6,
  extraFloors: 2,
  floors: 4,
  baseFloors: 2,
  rusticated: 1,
  finish: "brick",
  orderSpacing: 2,
  orderInset: 0,
  orderHeight: 2,
  hoodRound: 0.6,
  gableHeight: 1.7,
  roof: "hip",
  grime: 0.75,
  repairs: 0.24,
  stoneRails: 0.3,
});
const { bearings, area } = surveyStalinka(request, 214, 0);
```

[Parameters](parameters.ts) and [the complete pin table](controls.md) list exact defaults, units, increments and choices. There are 109 design fields and three inspection fields (seed, geometry LOD and destructibility). Unknown keys, non-finite numbers and off-grid edits are errors. Surface quality is the common viewer control, **not** another builder pin. Seed variation is a hash of named occurrences, not a mutable stream shared by unrelated features.

1. [Survey](survey.ts): dimensions are metres, +Y up, +Z towards the main street. The origin is on grade under the centre of the main bar. Width is `sections × (2 × flankBays + 1) × bayWidth`. The ground rise is separate from the upper storeys. A left/right pavilion stands next to one end, and its optional wing grows along −Z. Without a corner there is no wing. Three measured rectangular envelopes share edges, not floor area. False shops and balconies are suppressed on party walls.
2. [Elevation](../elevation.ts) turns wall charts to face each exposed side. Ornament intervals are whole bays; the street repeats around each entrance axis. Base facing wins if the upper order overlaps it. Balcony decks require an eligible spacing, floor interval and stack. The independently enabled giant portico spans two landing levels and suppresses intermediate balconies. A projecting oriel uses the remaining free axes. Zero disables interval-based motifs; out-of-range storey bands are empty. A missing upper storey never produces hanging columns.
3. [Openings](openings.ts): cut the close wall into strips around its measured recess. Opening width, height, portal rise and pediments are clipped to their available span; the frame never substitutes for a clear opening. The two door leaves, panels and pulls pivot about opposite jambs under one independent Models control per entrance. The threshold reveals a shallow recess. It is **not** a traversable port into real apartments.
4. [Relief](relief.ts) constructs a continuous family of gable and arch profiles from an angular ramp and a half ellipse. Dividing the angle rather than X concentrates vertices on steep returns. The pilaster order can cover any admitted storey band. Course joints at Near are drawn only on opaque stock. [Crown](crown.ts) computes hips from the shorter span: a square roof terminates in one apex rather than a degenerate ridge. Cornice teeth maintain whole pitches. Dentil spacing under 18 cm is limited to bound the detail cost.
5. [Finishes](finishes.ts) separates optical role, substance, paint and linear pigment scatter. Lime fading, dirt, repairs, corrosion and glass haze are independent. Real exposed panes carry unique aperture keys for the shared [room projection](../../../apps/client/gallery/rendering/window-chart.ts). Fanlights and opaque trim do not. Destructible inspection disables the room illusion. Wall highlights, cast shadows, reflections and occlusion are never painted into stock.

## Runtime and quality

[StalinkaBuilder](index.ts) specializes the [shared signed shell](../provider.ts). Preparation derives a variation key from the host seed, checks cancellation, samples immutable schedules and signs one near contact inventory. A worker builds only the requested level's buffers. Fine surfaces map back to named parts in material batches: for example `street.front.b2.f1.portal.left.handle` and `corner.front.b1.f2.window.pane`. Foundations, occupied cores, balcony decks, steps and roof slabs provide physical evidence. The whole static shell requests level support with nominal load proportional to actual floor area. The default shell offers no through-room navigation. Engineering certification and persisted damage remain outside the builder. The optional [Models damage projection](../architecture.ts) fixes only grade foundations; hidden occupied volumes are closed masonry, glass is breakaway, timber and metal use their own sections.

Near cuts real recesses, flutes shafts, adds relief, mouldings, rails and capping. On closed shells Mid replaces glazing recesses by outward-facing window sheets, reduces arc sampling and removes fine weathering geometry. Far keeps the stepped wing, roof, portals, slabs, principal orders and individual pane identities but omits sub-pixel joinery and most applied stock. A surviving part keeps its appearance and slot address at every level. Combinations beyond signed record, triangle, byte or site budgets are refused, not silently stripped of semantic data. The Models one-level inspection path is not a guarantee that every large configuration fits the 8,192-record SDK limit. At Far, the balcony front retains up to four structural balusters sampled from the unchanged Mid stations. The thicker cast-stone and finer iron stock share no new material or light. Each station still joins the deck slab to the handrail; side trim, collars and shoe remain close-detail stock. See the [fixed-seed native World and three-tier guard checks](../../../tests/integration/vector/russian-stalinka-balustrade.test.ts).

[Shared Models presentation](../../../apps/client/gallery/rendering/README.md) handles **Eco**, **Standard**, **HD** and **Ultra HD** independently from LOD. Eco prioritises inexpensive painted stock. Standard uses economical shared physically based shading. HD and Ultra enable richer metre-scale procedural stock and stronger presentation budgets where supported. Coated joinery, metal, glass and porous stone receive distinct roughness/reflectance controls; the builder creates no private renderer, baked light or per-flat high-resolution textures. The effective tier and camera are recorded by the capture runner; hardware-dependent texture residency, GPU timing and mobile FPS have not been measured.

### Measured rendering cost

Historical captures below predate the retained World balusters (at most 48 extra Far triangles per balcony, no extra finish draw).

Babylon / headless Chromium (software GL), **Ochre corner pavilion** seed 5356, Ultra HD, 1536 × 864. The three geometry tiers use the same camera. The counts below exclude the two shared stage draws; this scene also used a 2048 shadow map and a 32,760-byte reflection probe.

| Geometry | Vertices | Triangles | Model draws | Geometry bytes |
| -------- | -------: | --------: | ----------: | -------------: |
| Near     |  127,494 |    63,744 |          17 |      3,871,632 |
| Mid      |   34,998 |    17,496 |          16 |      1,059,232 |
| Far      |    7,086 |     3,540 |          14 |        241,288 |

With geometry locked to Near, **Ochre ashlar · arched entry** seed 872 yielded 50,878 triangles, 3,077,700 geometry bytes and 16 model draws at each of the four material tiers. The Eco run rendered at 1365 × 768; Standard through Ultra HD at 1536 × 864. Geometry bytes are not total runtime memory: they exclude JS metadata, shaders, shared textures and render targets. These measurements are not frame-time claims.

## Automatic Russian city roof services

The modern Russian city resolver may select a roof-stack schedule for an
automatically fitted urban masonry block. Shorter blocks (up to four storeys)
prefer two service stacks per active roof section; taller blocks prefer three.
The shortest active section can reduce that count so the existing hood and
station spacing fit. This is a building-size decision, not a wealth or
material variant. It leaves an explicitly authored count alone and does not
affect the Models defaults or the existing roof shape, entrances or court.

The native seed-176 Mid comparison shows two adjacent hip-roofed L blocks:
the five-storey block keeps three stacks per roof section, while its
four-storey neighbour uses two instead of three. Near, Mid and Far check actual
roof triangles under the stacks and keep the upper shell and circulation
unchanged. The seed-101 held-out rectangle and winter/authoring controls are
covered by the same targeted fixture:

```sh
npx vitest run tests/integration/vector/russian-stalinka-roof-services.test.ts
```

## Reproduce

```sh
npx vitest run tests/integration/assets/russia-stalinka.test.ts
SCENURGY_NO_GAMEPADS=1 SCENURGY_REVIEW_SCOPED=1 node tools/provider-fixtures/asset-review.mjs .stalinka-review asset-packs/russia/stalinka/views.json
```

[Fixture cameras](views.json) use the shared landscape context. [Focused probes](../../../tests/integration/assets/russia-stalinka.test.ts) exercise preset schedules, signed preparation, hidden party walls, supports, pivots, glass, deterministic held-out mixtures and edge cases. Geometry and metadata work grow with the number of exposed bays × storeys plus emitted ornament, not the volume of occupied space.

## Occupied masonry blocks

`interior: true` (default off, Russia 1.1) replaces each core with [room and
stair stock](interior.ts). Ground-floor shop windows select open sales rooms
on the corresponding side. A fixed shaft fits the taller of the two pitches.
The stair rises to the separate ground datum and then uses the upper pitch.
All tiers retain actual through-openings, glazing, timber or stone wear
layers and independently addressed partitions. A tower receives its own
stair, including the extra floors. Its entry spans the two middle bays when
the count is even. Each return continues the two adjoining flats through
the shared floor levels. Only the raised portion closes over the return.
Very narrow corners have communicating galleries instead of side corridors.

![Main landing](stairs.png)
![Apartment passage](flat.png)

Run `node --experimental-strip-types tools/provider-fixtures/interior-views.mjs russia stalinka 0`
with Vite on port 5186 and repeat with index 1. The occupied ochre corner
uses 98,820 / 62,680 / 33,625 triangles and 5,774,872 / 3,819,280 / 2,243,582
source bytes in 18 / 17 / 17 HD studio draws. The [builder checks](../../../tests/integration/assets/russia-stalinka.test.ts)
include a two-bay tower and signed entry. The [walk replay](../../../tests/integration/vector/building-walk.test.ts)
ascends the 4.2 m ground storey, crosses the return and reaches the extra
floor under both handednesses. Site and packet budgets still apply.
