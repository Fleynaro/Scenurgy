# Vector World asset pack

This pack hosts the separate geometric generation path described in the
[reviewed plan](../../docs/VECTOR_WORLD_GENERATION_PLAN.md). It never
imports the previous semantic planner or grants authority to write a saved
World. Existing native mesh providers are reused where the plan names them.

The cold `@scenurgy/generation-pack/authoring` API validates a versioned
vector document without loading geometry providers. Coordinates are metres
rounded to the nearest millimetre; area and line topology is checked with
exact integer predicates. Pages are 128 m half-open squares, including
negative coordinates. Unknown kinds, extra fields and irreconcilable
instructions fail with source-attributed issues instead of silently
dropping demands. Density and style axes preserve the difference between
an unset value and zero. The same cold API is used by the visual editor before starting geometry workers.

Run the [focused authoring checks](../../tests/unit/vector-authoring.test.ts)
with `npx vitest run tests/unit/vector-authoring.test.ts`. See the
[editor guide and native Babylon screenshots](../../apps/client/generation/README.md)
for the actual preview path. Desktop Chromium captures are not a mobile benchmark.

The execution entry, `@scenurgy/generation-pack`, can generate actual
terrain, water, fitted native caves, planted cover, native streets and
buildings, furnished interiors, and exact placements. Open a single
`openVectorGeneration(map)` for multiple signed page jobs per revision.
Its `page({ page, lod }, signal)` result is observer-only. Callers that
transfer geometry must snapshot buffers first if a resolver may reuse them.
`./providers` exposes the [native class catalog](resolver/README.md).
The public path also accepts a separate trusted provider catalog for
substitution tests; unknown or pinned impossible stock is diagnosed.
The [urban](urban/README.md), [terrain](terrain/README.md), and [interior](interiors/README.md) notes document their independent gates. Shape or asset combinations outside
the admitted vocabulary report diagnostics instead of invoking the old solver.

A district drawn without a city derives a buildable region from that same
polygon. Districts wholly inside an authored city only refine its context.
A district crossing a different hard zoning boundary reports both sources
instead of building the same space twice.
