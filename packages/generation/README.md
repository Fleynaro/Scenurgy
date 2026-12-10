# Generation coordination

[Engine packages](../README.md) · [Stage 1 specialist contract](../../docs/STAGE_1_WORLD_GENERATOR_PLAN.md#coordinate-specialists) · [Builder architecture](../../docs/BUILDER_ARCHITECTURE_PLAN.md#5-coordinator-demand-driven-dependency-execution)

This workspace is the home of engine-side planning between the semantic solver and versioned specialist providers. It currently compiles the bounded dependency projection of one generation attempt. The caller owns registry resolution, shared variable ownership and the original job descriptions. The planner consumes job keys and their resolved reads. It does not need a World snapshot, worker handles, provider instances or geometry buffers.

Use [planSpecialists](specialist-graph.ts) after resolving all required producer keys for the active attempt. For example, a cellar that reads tunnel clearance and a tunnel that reads the cellar portal form one cyclic group. If both read terrain, the terrain group is initially ready. The cellar and tunnel group becomes eligible after external terrain evidence is available. A front entrance that depends on either member waits for the finished group.

[The component pass](components.ts) traverses producer-to-consumer edges, records forward finishing order, and walks the reversed graph in descending finishing order. This collapses cycles into an acyclic dependency graph. Edges preserve their producer direction. A self-read classifies a singleton as cyclic. Repeated reads charge the input budget and contribute one job edge. Cross-group references also deduplicate. Group, job and adjacency lists are sorted by stable key so scheduling can use deterministic tie breaks.

Graph construction and traversal use linear auxiliary memory in the bounded job and edge counts. Traversal is linear before sorting group members and output keys. It uses an explicit stack so a long dependency chain does not consume the JavaScript call stack. Default limits allow up to 2,048 jobs, 8,192 declared reads and 256 UTF-16 code units per key. Trusted hosts may supply a different work envelope. Invalid producer references, duplicate job keys and budget failures yield a classified rejection without a partially ready plan.

An optional observation factory connects the planner to [Telemetry](../telemetry/README.md) with a parent supplied by the coordinator. Planning outcomes and group counts are diagnostic. Request data and job keys stay outside the observation.

The [small-graph property fixture](../../tests/unit/specialist-graph.test.ts) compares independently computed mutual reachability and inter-group edges, varies input order, exercises invalid and oversized projections, and traverses a 12,000-job chain and ring. Run `npm run test:unit`. The execution queue, coupled iteration, continuation and worker ownership, physical verification, and World publication are future callers of this structural plan.
