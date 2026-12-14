# Transit drawing and provider boundary

[Transit fixtures](../README.md) · [Public SDK](../../../packages/asset-sdk/README.md) · [Base geometry](../../base/README.md) · [Tests](../../../tests/integration/assets/transit-fixtures.test.ts)

## Data flow

1. [Controls](controls.ts) binds one typed, stepped domain to the SDK and Models. A preset is just a sparse overlay; the label is not an input to construction. Unknown keys, off-step values, non-finite numbers, wrong types and unsupported details fail instead of being silently corrected. A sparse first submission supplies omitted defaults. Restored recipes and editor builds must be complete.
2. [Provider](provider.ts) constructs a short-lived [survey](survey.ts) in the worker. The sealed recipe records the settings, support and surface evidence, three geometry budgets, artifact pin and context hashes. Before drawing, rebuild the survey and compare both its canonical content and the recipe hash. Re-signing forged geometry evidence does not authorize a change.
3. [Profile](profile.ts) builds only the selected representation. The public Base kernel rounds plate edges. Analytic CCW sections handle rods, bored sleeves, half-elliptic vaults and trapezoidal stock. Circular and elliptic sections have explicit caps, inner walls and spring cuts; normals of elliptic sections use inverse radii. Coarse shapes preserve the section openings. Each material gets one final draw and disjoint primitive ranges by part; per-piece staging is released for reuse.
4. The [SDK Gallery adapter](../../../packages/asset-sdk/gallery-provider.ts) checks the real mesh, range coverage, normals, hierarchy, bounds and budgets. The signed survey stays static. A Models-only callback binds exact surveyed pivots, declared leaf groups and [fixed light circuits](practicals.ts) against this same construction and detail level. An omitted lens has no switch. Two light slots per stage bound cost; wired surfaces use one real pilot lens per circuit, never a guessed midpoint. No placement, runtime transaction, per-frame generation or parallel scheduler runs here.

## Survey conventions

Right-handed metres, +Y up, +Z facing the viewer or over the edge. Positive heading rotates about +Y in degrees; all geometry, poses, contacts and markers follow that same transform. Parts are grouped by named subassembly and physical role, then by stable occurrence. Zero-count and disabled details have no emitted surfaces. LOD never creates an extra identity. Glass is a transmissive physical slot with a separate PBR tint and opacity; opaque controls and markings never inherit a pane's optical response. Packed sRGB8, polish, wear and light strength are appearance controls, not age or style classifiers.

A bearing or rear backplate port requests support at 2 mm positional tolerance. Nominal design masses are distributed across these contacts at 9.81 m/s²; they are estimates rather than a load rating. Other datums identify alignment, access, contact or control locations only. An exposed splice does not claim neighbour compatibility, automatic routing or clearance. Static boxes are conservative per declared obstacle, not the picking geometry. A hollow roller therefore has a visual bore, not a traversable collider. Thin trim and controls need not add a solid. The explicit fracture policy is none.

## Limits and verification

Standard Near uses up to two bevel steps, with a single step for radii below 8 mm; radius is bounded to 45% of the thinnest dimension so the centre face survives. Mid uses one step, Far square edges. Curved stock uses 24 / 12 / 8 chords; pins at most 10 mm thick use eight. A shape may omit fine members earlier. Level costs count all retained sections exactly for triangles and reserve 32-bit indices plus one temporary piece for geometry bytes. The level deviation bound is intentionally the whole survey diagonal after any simplification; not a calibrated pixel-error estimate.

**Inspection tooling.** Only Models at Near can request different stock:
a request-local provider seals the exact visible members, their measured
budget and picking owners, then checks the same declaration on replay. World
and native links stay on Standard. Neither materials nor the authored
settings select geometry. Mid and Far skip the close-up survey altogether.

Eco uses 16 chords for full-size turned stock and six for small pins,
and reduces most plate bevels to one step. High / Ultra use three / four
steps on broad bevels, 36 / 48 chords on primary turned stock and 12 / 16 on
short pins. Slim collars and cast marks cap at 28 / 32. Cosmetic hardware
owns distinct optical ranges, not new anchors. The [seated fastener](fastener.ts)
uses the same washer frame on the deck and quay. The fare paddles carry their
own moving saddle groups. Door beads, kick strips and ferrules inherit their
own leaf, while fixed glazing keeps its own seals.

Work is linear in pieces plus emitted vertices and indices, with finite repetition caps. Inputs select no additional task, recursion or scene. Standard Models lease: 50,000 triangles, 8 MiB; an insufficient job returns BudgetExceeded and an unsupported output or LOD returns Unsupported. The provider checks cancellation before and after work and between materialized pieces. Diagnostics use the host's optional operation spans; telemetry errors do not affect replay. The [local matrix](../../../tests/integration/assets/transit-fixtures.test.ts) exercises the public pack, actual draw ranges, transparent slots, ray depth, contact stability, budget failures and restored records. See the [builder index](../README.md) for exact controls, native camera evidence and measured geometry bytes. GPU/physics cost, mobile limits and World activation remain outside these preview checks.
