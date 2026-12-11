# Requirement evaluation

[Parent module and public entry](../README.md)

Evaluates typed terms and propagates supported intervals without assuming missing observations are false or treating unknown as a witness.

**Start here:** [evaluate.ts](evaluate.ts). The parent guide links the public contracts and the relevant tests; external callers should use the package’s existing exports.

[Typed spatial field predicates](spatial-field.ts) can be registered in an installed
catalog without a separate rules language. `spatial:fieldAtLeast(footprint, field, minimum)`
compares the minimum of the *authored* dimensionless field to a canonical quantity in unit
`1`. The first operand may reference a point, volume or exact four-corner axis-aligned region or a trusted, measured geometry
property on an entity. A point probes its XZ cell; a volume probes its projected XZ
rectangle under the sparse scanner's half-open cell convention. Altitude does not select a
different 2-D field. A path or nonrectangular region is not approximated by its bounding box.

Pass `fieldAtLeastOperation({maxCells, maxScans, signal})` under the registered symbol ID in the
pinned solve's operation map. Create a fresh evaluator for each solve and F11 reconstruction.
The default ceiling is 1,024 cells per scan and 64 scans per evaluator. Hosts can lower
either limit; larger requested limits stop at 4,096 cells and 256 scans. Unsuccessful scans
also consume the attempt allowance. True and false require complete coverage. Missing samples,
a wrong sample dimension, unsupported footprints, cancellation and budget exhaustion remain
unknown. Hard predicates consume this result through the ordinary evaluator; soft predicates
use the same measurement in the normal tiered objective. The adapter cannot turn a field input
into a measured property of generated geometry or a permission to publish.

The shared `directRelation` evaluator reads complete directed relations in a provisional branch. The host resolves candidate or role keys to the same endpoint identities used by its collection matches. Known reversed or missing edges evaluate false. An unknown endpoint stays unknown. Both the floor and site adapters use it for local rule guards.

The [spatial measurement package](../../spatial-solver/geometry/README.md) owns exact XZ
projection and coverage. This adapter retains the registered operation, threshold units,
per-attempt scan allowance and conversion into known or unknown semantic evidence.
