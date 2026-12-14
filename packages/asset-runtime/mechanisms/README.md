# Object mechanism reducer

[Asset runtime](../README.md) · [Manifest contract](../../asset-sdk/mechanisms.ts)

This is a renderer-independent fixed-tick sampler for controls of a single
generated object instance. Think a sliding hangar leaf, a rotating console
cover, or two copies of the same cabinet door. A builder declares what moves
and emits initial geometry. A host creates a separate reducer per instance.
Neither the SDK nor the reducer registers any concrete asset.

**Addresses and ownership.** A control is selected by its child occurrence
path and local ID, not its display label or renderer node. The same child
builder at two locations emits separate paths, e.g. `["port"]` and
`["starboard"]`, even when both expose `"door"`. Assemblers resolve child
coordinates and part names into the model frame. Outputs bind the exact part
owners present at the selected LOD, never inferred prefixes or ancestor batch
labels. A host may partition a merged draw by its semantic ranges. Each exact
part has one control owner; conflicting declarations fail instead of selecting
a winner silently. The manifest admits up to 4096 controls, 32768 outputs and
eight ordered operations per part.

**Motion.** The model is emitted at the declared initial fraction. Absolute
operations run in array order, about points and axes in right-handed model
metres. At fraction `f`, the output evaluates
`T(f) × inverse(T(initial))`, so the generated geometry is not moved twice,
even if the initial position is partially open. Rigid poses provide a
quaternion and translation; scaled poses provide a row-major linear matrix
instead of a quaternion transform, plus translation. Apply inverse transpose
to normals. Arrays are immutable to the recipient. Matrix work is cached per
changed fraction; setup/work is bounded by declared active model parts, not
scene size. Applying an identical full endpoint never rebuilds geometry.

**Clock and snapshot.** Authoritative callers supply monotone integer ticks
at 60 Hz. A partial movement lasts the ceiling of its normalized travel
distance times its full-range duration. A new target or stop samples the
current segment first, preserving continuity. Multiple commands at one tick
are applied in the host's order. Sampling does not advance or create durable
state. The versioned snapshot contains only the latest command tick and sparse
segments; restore it against the same asset binding, not an arbitrary changed
manifest. Historical observations before the latest command need the caller's
event log. Fraction declarations/targets must be finite within [0, 1].

**Limits.** This sampler does not grant World authority, move an actor, change
collision or route clearance, propagate damage, or perform nested moving-frame
resolution. These need explicit authoritative adapters and compatible physics,
optics and event ordering. A gallery inspector is a preview, not physical
gameplay. New assets can use the existing primitives without adding a registry
branch in core. Independent copies, moving-target reversals, a non-origin hinge,
a compound scaled/translating part and contradictory ownership are covered by
the [focused tests](../../../tests/unit/asset-runtime-mechanisms.test.ts).

**Named destinations.** A lift or any other position-controlled object may
declare up to 64 named `stops` with stable IDs, nonblank presentation labels
and strictly ascending values in [0, 1]. Use `isMechanismTarget` for command
admission: choose a declared value exactly instead of rounding a display
percentage. If no stops are declared, the control accepts every normalized
fraction as before. A `stop` command can hold between destinations; another
command restarts travel from that held position. Snapshots preserve both
moving-to-an-exact-stop and stopped-between-destinations states.

An output may declare `phase: [start, end]` in normalized control travel.
The operation samples zero before its start, rises linearly through its
interval and holds at one after its end. This allows a plug door to clear
the seal before sliding and to reverse in the correct order. Unphased
outputs retain full-range behavior. A phase does not own state or a timer;
all operations, including their inverses relative to the built pose, derive
from the same sampled control fraction.

### Identical compound rigid strokes

During setup, adjacent owners within **one** control can share a compound
rigid evaluation if every ordered phase, slide, axis, pivot and signed angle
is numerically identical. This is useful for a rolling assembly with many
independently pickable boards and the same sequence of grounded pivots.
The check is linear in admitted output count. There is no global cache,
tolerance, reordering or change to a recipe. Each owner retains a distinct
frozen pose and semantic part id; only the immutable transform vectors
may be shared. Scaled outputs, different strokes and other controllers are
compiled independently. [Tests](../../../tests/unit/asset-runtime-mechanisms.test.ts)
compare complete sampled results with one independent sampler per part.
